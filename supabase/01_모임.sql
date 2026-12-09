-- =====================================================================
-- damda 서버 1단계: 모임(서버), 회원, 권한
-- Supabase 대시보드 > SQL Editor 에 이 파일 내용을 통째로 붙여 넣고 Run.
-- 여러 번 실행해도 안전하게(이미 있으면 건너뜀/덮어씀) 만들어 둠.
--
-- 권한 (2026-12-09 결정, 프로젝트 문서 damda_서버_설계_결정.md)
--   관리자(owner, 모임 개설자, 1명): 부관리자 임명/해제(최대 3명), 관리자 넘기기,
--       모임 이름 바꾸기, 모임 삭제 + 부관리자 권한 전부. 넘기기 전에는 모임을 나갈 수 없음
--   부관리자(sub): 강퇴(다시 못 들어옴)/차단 풀기, 채팅 금지/풀기, 초대 코드 새로 받기
--   회원(member)
--   앱 관리자(app_admins 표에 있는 사람): 비상시 어느 모임이든 삭제
--   한 사람이 '관리자'인 모임은 동시에 1개까지 (가입은 몇 개든)
--
-- 모든 '바꾸는' 일은 아래 함수(rpc)로만 함. 표는 RLS로 읽기만 열어 둠.
-- =====================================================================

-- ---------- 표 ----------
create table if not exists public.groups (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(btrim(name)) between 1 and 30),
  invite_code text not null unique,
  owner_id    uuid not null references auth.users(id),
  created_by  uuid not null references auth.users(id),
  created_at  timestamptz not null default now()
);
-- 관리자는 동시에 모임 1개만
create unique index if not exists groups_one_owner on public.groups(owner_id);

create table if not exists public.group_members (
  group_id    uuid not null references public.groups(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  role        text not null default 'member' check (role in ('owner', 'sub', 'member')),
  name        text not null check (char_length(btrim(name)) between 1 and 20),
  nick        text not null check (char_length(btrim(nick)) between 1 and 20),
  privacy     text not null default 'all' check (privacy in ('all', 'shape', 'jar', 'private')),
  chat_banned boolean not null default false,
  joined_at   timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index if not exists group_members_user on public.group_members(user_id);

-- 강퇴된 사람 (같은 초대 코드로 다시 못 들어옴. 풀어 주면 지워짐)
create table if not exists public.group_bans (
  group_id  uuid not null references public.groups(id) on delete cascade,
  user_id   uuid not null references auth.users(id) on delete cascade,
  name      text,
  banned_by uuid,
  banned_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

-- 앱 관리자 (작업자). 처음 로그인한 뒤 안내에 따라 한 줄 넣음
create table if not exists public.app_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

alter table public.groups        enable row level security;
alter table public.group_members enable row level security;
alter table public.group_bans    enable row level security;
alter table public.app_admins    enable row level security;

-- ---------- 도우미 ----------
create or replace function public.my_role(g uuid) returns text
language sql stable security definer set search_path = public as $$
  select role from public.group_members where group_id = g and user_id = auth.uid()
$$;
create or replace function public.is_app_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.app_admins where user_id = auth.uid())
$$;
-- 헷갈리는 글자(0/O, 1/I/L)를 뺀 초대 코드: DAMDA-XXXXX
create or replace function public.new_invite_code() returns text
language plpgsql volatile set search_path = public as $$
declare abc text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; c text;
begin
  loop
    c := 'DAMDA-';
    for i in 1..5 loop c := c || substr(abc, 1 + floor(random() * length(abc))::int, 1); end loop;
    exit when not exists (select 1 from public.groups where invite_code = c);
  end loop;
  return c;
end $$;
create or replace function public.need_login() returns uuid
language plpgsql stable as $$
begin
  if auth.uid() is null then raise exception 'not_logged_in'; end if;
  return auth.uid();
end $$;

-- ---------- 읽기 권한 (RLS) ----------
drop policy if exists groups_read on public.groups;
create policy groups_read on public.groups for select to authenticated
  using (public.my_role(id) is not null or public.is_app_admin());

drop policy if exists members_read on public.group_members;
create policy members_read on public.group_members for select to authenticated
  using (public.my_role(group_id) is not null or public.is_app_admin());

drop policy if exists bans_read on public.group_bans;
create policy bans_read on public.group_bans for select to authenticated
  using (public.my_role(group_id) in ('owner', 'sub'));

drop policy if exists app_admins_read on public.app_admins;
create policy app_admins_read on public.app_admins for select to authenticated
  using (user_id = auth.uid());

-- 표를 직접 고치지 못하게 (모든 변경은 아래 함수로)
revoke insert, update, delete on public.groups, public.group_members, public.group_bans, public.app_admins from anon, authenticated;
grant select on public.groups, public.group_members, public.group_bans, public.app_admins to authenticated;

-- ---------- 함수 (앱에서 supabase.rpc('이름', {...})로 부름) ----------

-- 모임 만들기: 만든 사람이 관리자
create or replace function public.create_group(p_name text, p_my_name text, p_my_nick text) returns public.groups
language plpgsql security definer set search_path = public as $$
declare me uuid := public.need_login(); g public.groups;
begin
  if exists (select 1 from public.groups where owner_id = me) then raise exception 'already_owner'; end if;
  insert into public.groups(name, invite_code, owner_id, created_by)
    values (btrim(p_name), public.new_invite_code(), me, me) returning * into g;
  insert into public.group_members(group_id, user_id, role, name, nick)
    values (g.id, me, 'owner', btrim(p_my_name), btrim(p_my_nick));
  return g;
end $$;

-- 초대 코드로 들어가기 (이미 들어가 있으면 그 모임을 그대로 돌려줌)
create or replace function public.join_group(p_code text, p_my_name text, p_my_nick text) returns public.groups
language plpgsql security definer set search_path = public as $$
declare me uuid := public.need_login(); g public.groups;
begin
  select * into g from public.groups where invite_code = upper(btrim(p_code));
  if g.id is null then raise exception 'bad_code'; end if;
  if exists (select 1 from public.group_bans where group_id = g.id and user_id = me) then raise exception 'banned'; end if;
  insert into public.group_members(group_id, user_id, role, name, nick)
    values (g.id, me, 'member', btrim(p_my_name), btrim(p_my_nick))
    on conflict (group_id, user_id) do nothing;
  return g;
end $$;

-- 내 이름, 표시 이름, 공개 범위 바꾸기 (빈 값은 그대로)
create or replace function public.update_me(p_group uuid, p_name text default null, p_nick text default null, p_privacy text default null) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := public.need_login();
begin
  update public.group_members set
    name = coalesce(nullif(btrim(p_name), ''), name),
    nick = coalesce(nullif(btrim(p_nick), ''), nick),
    privacy = coalesce(p_privacy, privacy)
  where group_id = p_group and user_id = me;
  if not found then raise exception 'not_member'; end if;
end $$;

-- 모임 나가기 (관리자는 넘긴 뒤에)
create or replace function public.leave_group(p_group uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := public.need_login();
begin
  if public.my_role(p_group) = 'owner' then raise exception 'owner_must_transfer'; end if;
  delete from public.group_members where group_id = p_group and user_id = me;
end $$;

-- 부관리자 임명/해제 (관리자만, 최대 3명)
create or replace function public.set_sub(p_group uuid, p_user uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := public.need_login(); r text;
begin
  if public.my_role(p_group) is distinct from 'owner' then raise exception 'no_permission'; end if;
  select role into r from public.group_members where group_id = p_group and user_id = p_user;
  if r is null then raise exception 'not_member'; end if;
  if r = 'owner' then raise exception 'no_permission'; end if;
  if p_on and r <> 'sub' and (select count(*) from public.group_members where group_id = p_group and role = 'sub') >= 3 then
    raise exception 'sub_limit';
  end if;
  update public.group_members set role = case when p_on then 'sub' else 'member' end
    where group_id = p_group and user_id = p_user;
end $$;

-- 관리자 넘기기 (넘긴 사람은 부관리자 자리가 있으면 부관리자, 없으면 회원)
create or replace function public.transfer_owner(p_group uuid, p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := public.need_login(); subs int;
begin
  if public.my_role(p_group) is distinct from 'owner' then raise exception 'no_permission'; end if;
  if p_user = me then return; end if;
  if not exists (select 1 from public.group_members where group_id = p_group and user_id = p_user) then raise exception 'not_member'; end if;
  if exists (select 1 from public.groups where owner_id = p_user) then raise exception 'target_already_owner'; end if;
  update public.groups set owner_id = p_user where id = p_group;
  update public.group_members set role = 'owner' where group_id = p_group and user_id = p_user;
  select count(*) into subs from public.group_members where group_id = p_group and role = 'sub';
  update public.group_members set role = case when subs < 3 then 'sub' else 'member' end
    where group_id = p_group and user_id = me;
end $$;

-- 강퇴: 모임에서 빼고 다시 못 들어오게. 부관리자는 회원만, 관리자는 부관리자도
create or replace function public.kick_member(p_group uuid, p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := public.need_login(); mine text := public.my_role(p_group); r text; nm text;
begin
  if mine is null or mine not in ('owner', 'sub') then raise exception 'no_permission'; end if;
  select role, name into r, nm from public.group_members where group_id = p_group and user_id = p_user;
  if r is null then raise exception 'not_member'; end if;
  if r = 'owner' or (r = 'sub' and mine <> 'owner') or p_user = me then raise exception 'no_permission'; end if;
  delete from public.group_members where group_id = p_group and user_id = p_user;
  insert into public.group_bans(group_id, user_id, name, banned_by) values (p_group, p_user, nm, me)
    on conflict (group_id, user_id) do nothing;
end $$;

-- 차단 풀기 (다시 초대 코드로 들어올 수 있게)
create or replace function public.unban_member(p_group uuid, p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.need_login();
  if public.my_role(p_group) not in ('owner', 'sub') or public.my_role(p_group) is null then raise exception 'no_permission'; end if;
  delete from public.group_bans where group_id = p_group and user_id = p_user;
end $$;

-- 채팅 금지/풀기 (채팅만 막음)
create or replace function public.set_chat_ban(p_group uuid, p_user uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := public.need_login(); mine text := public.my_role(p_group); r text;
begin
  if mine is null or mine not in ('owner', 'sub') then raise exception 'no_permission'; end if;
  select role into r from public.group_members where group_id = p_group and user_id = p_user;
  if r is null then raise exception 'not_member'; end if;
  if r = 'owner' or (r = 'sub' and mine <> 'owner') or p_user = me then raise exception 'no_permission'; end if;
  update public.group_members set chat_banned = p_on where group_id = p_group and user_id = p_user;
end $$;

-- 모임 이름 바꾸기 (관리자)
create or replace function public.rename_group(p_group uuid, p_name text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.need_login();
  if public.my_role(p_group) is distinct from 'owner' then raise exception 'no_permission'; end if;
  update public.groups set name = btrim(p_name) where id = p_group;
end $$;

-- 초대 코드 새로 받기 (관리자, 부관리자). 예전 코드는 바로 못 씀
create or replace function public.renew_code(p_group uuid) returns text
language plpgsql security definer set search_path = public as $$
declare c text;
begin
  perform public.need_login();
  if public.my_role(p_group) is null or public.my_role(p_group) not in ('owner', 'sub') then raise exception 'no_permission'; end if;
  c := public.new_invite_code();
  update public.groups set invite_code = c where id = p_group;
  return c;
end $$;

-- 모임 삭제 (관리자 또는 앱 관리자). 모임 이름을 정확히 입력해야
create or replace function public.delete_group(p_group uuid, p_confirm_name text) returns void
language plpgsql security definer set search_path = public as $$
declare nm text;
begin
  perform public.need_login();
  if public.my_role(p_group) is distinct from 'owner' and not public.is_app_admin() then raise exception 'no_permission'; end if;
  select name into nm from public.groups where id = p_group;
  if nm is null then raise exception 'not_found'; end if;
  if btrim(p_confirm_name) <> nm then raise exception 'name_mismatch'; end if;
  delete from public.groups where id = p_group;  -- 회원, 차단 목록도 같이 지워짐
end $$;

-- 함수는 로그인한 사람만
revoke execute on function public.create_group(text, text, text), public.join_group(text, text, text),
  public.update_me(uuid, text, text, text), public.leave_group(uuid), public.set_sub(uuid, uuid, boolean),
  public.transfer_owner(uuid, uuid), public.kick_member(uuid, uuid), public.unban_member(uuid, uuid),
  public.set_chat_ban(uuid, uuid, boolean), public.rename_group(uuid, text), public.renew_code(uuid),
  public.delete_group(uuid, text), public.new_invite_code(), public.my_role(uuid), public.is_app_admin(), public.need_login()
  from public, anon;
grant execute on function public.create_group(text, text, text), public.join_group(text, text, text),
  public.update_me(uuid, text, text, text), public.leave_group(uuid), public.set_sub(uuid, uuid, boolean),
  public.transfer_owner(uuid, uuid), public.kick_member(uuid, uuid), public.unban_member(uuid, uuid),
  public.set_chat_ban(uuid, uuid, boolean), public.rename_group(uuid, text), public.renew_code(uuid),
  public.delete_group(uuid, text), public.my_role(uuid), public.is_app_admin()
  to authenticated;
