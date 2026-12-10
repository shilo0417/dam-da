-- =====================================================================
-- damda 서버 3단계: 함께 보기 (01_모임.sql, 02_내공간.sql 다음에 실행)
-- Supabase 대시보드 > SQL Editor 에 통째로 붙여 넣고 Run. 여러 번 실행해도 안전.
--
--   member_space / group_spaces
--              같은 모임 사람 공간 보기. 공개 범위를 서버가 지킴 (앱이 숨기는 게 아니라 처음부터 안 보냄)
--                전체 공개  마음과 내용까지
--                마음만     마음 모양만 (제목, 내용은 빼고 보냄)
--                병만       병(보드판)과 방만 (마음은 안 보냄)
--                비공개     이름만 (공간은 안 보냄)
--              목록(group_spaces)은 가볍게 내용(body)은 빼고, 놀러 갔을 때(member_space)만 내용까지
--   messages   1:1 메시지. 보낸 사람과 받는 사람만 읽음. 같은 모임 사람에게만, 채팅 금지면 못 보냄
--              새 메시지는 바로 도착 (Supabase Realtime)
--   reports    신고. 고르기(욕설, 스팸, 기타) + 기타는 한 줄. 관리자, 부관리자, 앱 관리자가 봄
-- =====================================================================

-- ---------- 같은 모임 사람 공간 보기 ----------
create or replace function public.member_space(g uuid, target uuid, y int, detail boolean default true) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare m record; d jsonb; at timestamptz; pv text; els jsonb; room jsonb;
begin
  perform public.need_login();
  if public.my_role(g) is null then raise exception 'not_member'; end if;
  select * into m from public.group_members where group_id = g and user_id = target;
  if not found then return null; end if;
  pv := case when target = auth.uid() then 'all' else m.privacy end;
  select data, updated_at into d, at from public.spaces where group_id = g and user_id = target;
  if pv = 'private' or d is null then
    return jsonb_build_object('user_id', target, 'nick', m.nick, 'role', m.role, 'privacy', pv, 'space', null, 'elements', '[]'::jsonb, 'room', null, 'updated_at', at);
  end if;
  if pv = 'jar' then els := '[]'::jsonb;
  else
    select coalesce(jsonb_agg(case when pv = 'shape' then e - 'title' - 'body' when not detail then e - 'body' else e end), '[]'::jsonb)
      into els
      from jsonb_each(coalesce(d->'elements', '{}'::jsonb)) as x(k, e)
     where (e->>'year') = y::text and coalesce((e->>'empty')::boolean, false) = false;
  end if;
  room := case when coalesce((d->'room'->>'unlocked')::boolean, false) then d->'room' else null end;
  return jsonb_build_object('user_id', target, 'nick', m.nick, 'role', m.role, 'privacy', pv,
    'space', d->'years'->(y::text), 'elements', els, 'room', room, 'updated_at', at);
end $$;

-- 모임 사람 모두 (나는 빼고). 전체 목록 화면용
create or replace function public.group_spaces(g uuid, y int) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.need_login();
  if public.my_role(g) is null then raise exception 'not_member'; end if;
  return coalesce((select jsonb_agg(public.member_space(g, gm.user_id, y, false) order by gm.joined_at)
    from public.group_members gm where gm.group_id = g and gm.user_id <> auth.uid()), '[]'::jsonb);
end $$;

revoke execute on function public.member_space(uuid, uuid, int, boolean) from public, anon;
grant execute on function public.member_space(uuid, uuid, int, boolean) to authenticated;
revoke execute on function public.group_spaces(uuid, int) from public, anon;
grant execute on function public.group_spaces(uuid, int) to authenticated;

-- ---------- 1:1 메시지 ----------
create table if not exists public.messages (
  id         bigint generated always as identity primary key,
  group_id   uuid not null references public.groups(id) on delete cascade,
  from_user  uuid not null references auth.users(id) on delete cascade,
  to_user    uuid not null references auth.users(id) on delete cascade,
  body       text not null check (char_length(btrim(body)) between 1 and 200),
  created_at timestamptz not null default now(),
  read_at    timestamptz,
  check (from_user <> to_user)
);
create index if not exists messages_to on public.messages(to_user, group_id, created_at);
create index if not exists messages_from on public.messages(from_user, group_id, created_at);
alter table public.messages enable row level security;

-- 보낼 수 있는지: 둘 다 이 모임 사람이고, 나는 채팅 금지가 아님
create or replace function public.can_chat(g uuid, other uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.group_members where group_id = g and user_id = auth.uid() and not chat_banned)
     and exists (select 1 from public.group_members where group_id = g and user_id = other)
$$;
revoke execute on function public.can_chat(uuid, uuid) from public, anon;
grant execute on function public.can_chat(uuid, uuid) to authenticated;

drop policy if exists messages_read on public.messages;
create policy messages_read on public.messages for select to authenticated
  using (from_user = auth.uid() or to_user = auth.uid());
drop policy if exists messages_insert on public.messages;
create policy messages_insert on public.messages for insert to authenticated
  with check (from_user = auth.uid() and read_at is null and public.can_chat(group_id, to_user));

revoke all on public.messages from anon;
grant select, insert on public.messages to authenticated;

-- 읽음 표시: 받는 사람만, 그 사람이 보낸 것만
create or replace function public.mark_read(g uuid, other uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.need_login();
  update public.messages set read_at = now()
   where group_id = g and to_user = auth.uid() and from_user = other and read_at is null;
end $$;
revoke execute on function public.mark_read(uuid, uuid) from public, anon;
grant execute on function public.mark_read(uuid, uuid) to authenticated;

-- 바로 도착: Realtime으로 새 메시지를 받는 사람에게 보냄 (읽을 권한은 위 규칙 그대로)
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'messages') then
    alter publication supabase_realtime add table public.messages;
  end if;
exception when undefined_object then null; -- Realtime이 없는 곳(시험용)에서는 건너뜀
end $$;

-- ---------- 신고 ----------
create table if not exists public.reports (
  id          bigint generated always as identity primary key,
  group_id    uuid not null references public.groups(id) on delete cascade,
  reporter    uuid references auth.users(id) on delete set null,
  target      uuid references auth.users(id) on delete set null,
  target_nick text,
  reason      text not null check (reason in ('abuse', 'spam', 'etc')),
  detail      text not null default '' check (char_length(detail) <= 100),
  place       text not null default 'space' check (place in ('space', 'chat')),
  created_at  timestamptz not null default now(),
  done_at     timestamptz,
  done_by     uuid,
  check (reason <> 'etc' or char_length(btrim(detail)) > 0)
);
create index if not exists reports_group on public.reports(group_id, created_at desc);
alter table public.reports enable row level security;

drop policy if exists reports_read on public.reports;
create policy reports_read on public.reports for select to authenticated
  using (reporter = auth.uid() or public.can_notice(group_id));
drop policy if exists reports_insert on public.reports;
create policy reports_insert on public.reports for insert to authenticated
  with check (reporter = auth.uid() and done_at is null and target <> auth.uid()
    and public.my_role(group_id) is not null
    and exists (select 1 from public.group_members where group_id = reports.group_id and user_id = reports.target));

revoke all on public.reports from anon;
grant select, insert on public.reports to authenticated;

-- 처리함 표시: 관리자, 부관리자, 앱 관리자
create or replace function public.resolve_report(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
declare g uuid;
begin
  perform public.need_login();
  select group_id into g from public.reports where id = p_id;
  if g is null then raise exception 'not_found'; end if;
  if not public.can_notice(g) then raise exception 'no_permission'; end if;
  update public.reports set done_at = now(), done_by = auth.uid() where id = p_id and done_at is null;
end $$;
revoke execute on function public.resolve_report(bigint) from public, anon;
grant execute on function public.resolve_report(bigint) to authenticated;
