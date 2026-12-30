-- =====================================================================
-- damda 모임 삭제 보관 (0.9.26): 05_서버지키기.sql 다음에 실행
-- Supabase 대시보드 > SQL Editor 에 통째로 붙여 넣고 Run. 여러 번 실행해도 안전.
-- 01~05를 다시 실행했다면 이 파일도 꼭 다시 실행 (01의 예전 delete_group/create_group/join_group, 05의 keepalive를 이 파일이 바꿔 씀)
--
-- 모임 삭제를 모임 크기에 따라 다르게 (12-25 동호 님 결정)
--   - 작은 모임(만든 지 7일 안 됨, 또는 담긴 마음이 10개 안 됨): 바로 완전히 지움 (앱에서 한 번 더 물어봄)
--   - 그 밖의 모임: 30일 동안 보관(deleted_at)한 뒤 완전히 지움. 보관 중에는
--       회원 화면에서 사라지고(앱이 숨김), 관리자/앱 관리자가 되살리거나 바로 완전히 지울 수 있음
--   - 30일 지난 모임은 깨우기(keepalive, 6시간마다)가 지움
--   - 보관 중인 모임은 '관리자는 모임 하나' 규칙과 초대 코드에서 빠짐 (새 모임을 만들 수 있고, 코드로 못 들어옴)
-- =====================================================================
alter table public.groups add column if not exists deleted_at timestamptz;
alter table public.groups add column if not exists deleted_by uuid;
drop index if exists public.groups_one_owner;
create unique index groups_one_owner on public.groups(owner_id) where deleted_at is null;

-- 모임 만들기: 보관 중인 모임은 '이미 관리자' 판단에서 뺌
create or replace function public.create_group(p_name text, p_my_name text, p_my_nick text) returns public.groups
language plpgsql security definer set search_path = public as $$
declare me uuid := public.need_login(); g public.groups;
begin
  if exists (select 1 from public.groups where owner_id = me and deleted_at is null) then raise exception 'already_owner'; end if;
  insert into public.groups(name, invite_code, owner_id, created_by)
    values (btrim(p_name), public.new_invite_code(), me, me) returning * into g;
  insert into public.group_members(group_id, user_id, role, name, nick)
    values (g.id, me, 'owner', btrim(p_my_name), btrim(p_my_nick));
  return g;
end $$;

-- 초대 코드로 들어가기: 보관 중인 모임은 없는 코드처럼
create or replace function public.join_group(p_code text, p_my_name text, p_my_nick text) returns public.groups
language plpgsql security definer set search_path = public as $$
declare me uuid := public.need_login(); g public.groups;
begin
  select * into g from public.groups where invite_code = upper(btrim(p_code)) and deleted_at is null;
  if g.id is null then raise exception 'bad_code'; end if;
  if exists (select 1 from public.group_bans where group_id = g.id and user_id = me) then raise exception 'banned'; end if;
  insert into public.group_members(group_id, user_id, role, name, nick)
    values (g.id, me, 'member', btrim(p_my_name), btrim(p_my_nick))
    on conflict (group_id, user_id) do nothing;
  return g;
end $$;

-- 지우기 전에 앱이 물어봄: 바로 지워지는지(now), 보관되는지(hold)
create or replace function public.group_delete_plan(p_group uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare g public.groups; hearts int; members int; age numeric;
begin
  perform public.need_login();
  if public.my_role(p_group) is distinct from 'owner' and not public.is_app_admin() then raise exception 'no_permission'; end if;
  select * into g from public.groups where id = p_group;
  if g.id is null then raise exception 'not_found'; end if;
  select coalesce(sum((select count(*) from jsonb_each(case when jsonb_typeof(s.data->'elements') = 'object' then s.data->'elements' else '{}'::jsonb end) e
                        where coalesce(e.value->>'empty', 'false') <> 'true')), 0)::int
    into hearts from public.spaces s where s.group_id = p_group;
  select count(*)::int into members from public.group_members where group_id = p_group;
  age := extract(epoch from (now() - g.created_at)) / 86400;
  return jsonb_build_object(
    'mode', case when g.deleted_at is not null then 'held' when age < 7 or hearts < 10 then 'now' else 'hold' end,
    'hearts', hearts, 'members', members, 'days', floor(age)::int,
    'purge_at', case when g.deleted_at is not null then g.deleted_at + interval '30 days' end);
end $$;

-- 모임 삭제 (관리자 또는 앱 관리자). 모임 이름을 정확히 입력해야
--   돌려주는 값: 'deleted'(완전히 지움) / 'held'(30일 보관)
--   p_now: 보관 중인 모임을 바로 완전히 지울 때 true
drop function if exists public.delete_group(uuid, text);
create or replace function public.delete_group(p_group uuid, p_confirm_name text, p_now boolean default false) returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := public.need_login(); g public.groups; plan jsonb;
begin
  if public.my_role(p_group) is distinct from 'owner' and not public.is_app_admin() then raise exception 'no_permission'; end if;
  select * into g from public.groups where id = p_group;
  if g.id is null then raise exception 'not_found'; end if;
  if btrim(p_confirm_name) <> g.name then raise exception 'name_mismatch'; end if;
  plan := public.group_delete_plan(p_group);
  if plan->>'mode' = 'now' or (plan->>'mode' = 'held' and p_now) then
    delete from public.groups where id = p_group;  -- 회원, 공간, 메시지, 공지, 차단 목록도 같이 지워짐
    return 'deleted';
  end if;
  if plan->>'mode' = 'held' then return 'held'; end if;
  update public.groups set deleted_at = now(), deleted_by = me where id = p_group;
  return 'held';
end $$;

-- 보관 중인 모임 되살리기 (그 모임 관리자 또는 앱 관리자)
create or replace function public.restore_group(p_group uuid) returns void
language plpgsql security definer set search_path = public as $$
declare g public.groups;
begin
  perform public.need_login();
  if public.my_role(p_group) is distinct from 'owner' and not public.is_app_admin() then raise exception 'no_permission'; end if;
  select * into g from public.groups where id = p_group;
  if g.id is null then raise exception 'not_found'; end if;
  if g.deleted_at is null then return; end if;
  if exists (select 1 from public.groups where owner_id = g.owner_id and deleted_at is null) then raise exception 'owner_has_other'; end if;
  update public.groups set deleted_at = null, deleted_by = null where id = p_group;
end $$;

-- 30일 지난 보관 모임 완전히 지우기 (깨우기가 6시간마다 부름)
create or replace function public.purge_deleted_groups() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  delete from public.groups where deleted_at is not null and deleted_at < now() - interval '30 days';
  get diagnostics n = row_count;
  return n;
end $$;

-- 깨우기: 작은 표 한 줄 고치기 + 기한 지난 보관 모임 정리 (05_서버지키기.sql을 바꿔 씀)
create or replace function public.keepalive() returns timestamptz
language plpgsql volatile security definer set search_path = public as $$
declare t timestamptz;
begin
  update public.keepalive set at = now(), n = n + 1 where id = 1 returning at into t;
  perform public.purge_deleted_groups();
  return t;
end $$;

-- 앱 관리자 모임 목록: 보관 중인지(deleted_at)도 같이 (돌려주는 모양이 바뀌어 지우고 다시 만듦)
drop function if exists public.app_groups();
create or replace function public.app_groups() returns table (
  id uuid, name text, invite_code text, created_at timestamptz,
  owner_id uuid, owner_name text, owner_nick text, members int, deleted_at timestamptz
)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.need_login();
  if not public.is_app_admin() then raise exception 'no_permission'; end if;
  return query
    select g.id, g.name, g.invite_code, g.created_at, g.owner_id, o.name, o.nick,
           (select count(*)::int from public.group_members m where m.group_id = g.id), g.deleted_at
      from public.groups g
      left join public.group_members o on o.group_id = g.id and o.user_id = g.owner_id
     order by g.created_at;
end $$;

revoke execute on function public.group_delete_plan(uuid), public.delete_group(uuid, text, boolean), public.restore_group(uuid), public.app_groups() from public, anon;
grant execute on function public.group_delete_plan(uuid), public.delete_group(uuid, text, boolean), public.restore_group(uuid), public.app_groups() to authenticated;
revoke execute on function public.purge_deleted_groups() from public, anon, authenticated;
revoke execute on function public.keepalive() from public;
grant execute on function public.keepalive() to anon, authenticated;
