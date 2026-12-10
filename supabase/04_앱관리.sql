-- =====================================================================
-- damda 서버: 앱 관리 (01_모임.sql 다음이면 언제든 실행 가능, 여러 번 실행해도 안전)
-- 앱 관리자(app_admins 표에 있는 사람)만 쓰는 함수. 설정 > '앱 관리' 화면에서 씀
--   app_groups       모든 모임 목록 (내가 안 들어간 모임도): 이름, 관리자, 인원, 만든 날
--   app_set_owner    비상시 모임 관리자 바꾸기 (관리자가 떠났거나 계정을 잃었을 때)
--   app_admin_list   앱 관리자 목록
--   app_admin_set    앱 관리자 넘기기/더하기/빼기 (마지막 한 명은 뺄 수 없음)
--   모임 삭제는 01의 delete_group이 이미 앱 관리자를 허용함
-- =====================================================================

create or replace function public.app_groups() returns table (
  id uuid, name text, invite_code text, created_at timestamptz,
  owner_id uuid, owner_name text, owner_nick text, members int
)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.need_login();
  if not public.is_app_admin() then raise exception 'no_permission'; end if;
  return query
    select g.id, g.name, g.invite_code, g.created_at, g.owner_id, o.name, o.nick,
           (select count(*)::int from public.group_members m where m.group_id = g.id)
      from public.groups g
      left join public.group_members o on o.group_id = g.id and o.user_id = g.owner_id
     order by g.created_at;
end $$;

-- 관리자 바꾸기: 새 관리자는 그 모임 사람이어야 하고, 다른 모임의 관리자가 아니어야 함 (한 사람이 관리자인 모임은 1개)
-- 원래 관리자는 부관리자(3명이 차 있으면 회원)로
create or replace function public.app_set_owner(p_group uuid, p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
declare old uuid; subs int;
begin
  perform public.need_login();
  if not public.is_app_admin() then raise exception 'no_permission'; end if;
  select owner_id into old from public.groups where id = p_group;
  if old is null then raise exception 'not_found'; end if;
  if old = p_user then return; end if;
  if not exists (select 1 from public.group_members where group_id = p_group and user_id = p_user) then raise exception 'not_member'; end if;
  if exists (select 1 from public.groups where owner_id = p_user) then raise exception 'target_already_owner'; end if;
  update public.groups set owner_id = p_user where id = p_group;
  update public.group_members set role = 'owner', chat_banned = false where group_id = p_group and user_id = p_user;
  select count(*) into subs from public.group_members where group_id = p_group and role = 'sub';
  update public.group_members set role = case when subs < 3 then 'sub' else 'member' end
   where group_id = p_group and user_id = old;
end $$;

-- 앱 관리자 목록 (이름은 들어가 있는 모임 중 하나에서)
create or replace function public.app_admin_list() returns table (user_id uuid, name text, nick text)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.need_login();
  if not public.is_app_admin() then raise exception 'no_permission'; end if;
  return query
    select a.user_id,
           (select m.name from public.group_members m where m.user_id = a.user_id order by m.joined_at limit 1),
           (select m.nick from public.group_members m where m.user_id = a.user_id order by m.joined_at limit 1)
      from public.app_admins a;
end $$;

-- 앱 관리자 더하기/빼기. 더할 사람은 어느 모임이든 들어가 있는 사람. 마지막 한 명은 못 뺌
create or replace function public.app_admin_set(p_user uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.need_login();
  if not public.is_app_admin() then raise exception 'no_permission'; end if;
  if p_on then
    if not exists (select 1 from public.group_members where user_id = p_user) then raise exception 'not_member'; end if;
    insert into public.app_admins(user_id) values (p_user) on conflict do nothing;
  else
    if (select count(*) from public.app_admins) <= 1 then raise exception 'last_admin'; end if;
    delete from public.app_admins where user_id = p_user;
  end if;
end $$;

revoke execute on function public.app_groups(), public.app_set_owner(uuid, uuid), public.app_admin_list(), public.app_admin_set(uuid, boolean) from public, anon;
grant execute on function public.app_groups(), public.app_set_owner(uuid, uuid), public.app_admin_list(), public.app_admin_set(uuid, boolean) to authenticated;
