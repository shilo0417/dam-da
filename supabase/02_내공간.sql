-- =====================================================================
-- damda 서버 2단계: 내 공간 저장 (01_모임.sql 다음에 실행)
-- Supabase 대시보드 > SQL Editor 에 통째로 붙여 넣고 Run. 여러 번 실행해도 안전.
--
--   spaces     모임마다 내 공간 하나 (해마다의 병/보드판 칸, 마음, 방). 지금은 나만 읽고 씀
--              (3단계에서 같은 모임 사람에게 공개 범위만큼 보여 주는 길을 따로 엶)
--   user_data  계정 하나에 하나 (내 이미지함 목록, 도전과제, 기록 숫자)
--   notices    모임 공지. 모임 사람 누구나 읽고, 관리자/부관리자/앱 관리자만 쓰고 고치고 지움
--   이미지 저장소(Storage) 'images': 내 폴더(내 사용자 번호)에만 올리고 지움.
--              읽기는 나 + 같은 모임 사람(3단계 방문에서 남의 마음 이미지를 보려고)
-- =====================================================================

-- ---------- 내 공간 ----------
create table if not exists public.spaces (
  group_id   uuid not null references public.groups(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create table if not exists public.user_data (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
-- 고친 시각은 서버 시계로 (폰 시계가 틀려도 '나중에 저장한 쪽'을 바르게 가리게)
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at := clock_timestamp(); return new; end $$;
drop trigger if exists spaces_touch on public.spaces;
create trigger spaces_touch before insert or update on public.spaces for each row execute function public.touch_updated_at();
drop trigger if exists user_data_touch on public.user_data;
create trigger user_data_touch before insert or update on public.user_data for each row execute function public.touch_updated_at();

alter table public.spaces    enable row level security;
alter table public.user_data enable row level security;

drop policy if exists spaces_read on public.spaces;
create policy spaces_read on public.spaces for select to authenticated using (user_id = auth.uid());
drop policy if exists spaces_insert on public.spaces;
create policy spaces_insert on public.spaces for insert to authenticated
  with check (user_id = auth.uid() and public.my_role(group_id) is not null);
drop policy if exists spaces_update on public.spaces;
create policy spaces_update on public.spaces for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and public.my_role(group_id) is not null);
drop policy if exists spaces_delete on public.spaces;
create policy spaces_delete on public.spaces for delete to authenticated using (user_id = auth.uid());

drop policy if exists user_data_read on public.user_data;
create policy user_data_read on public.user_data for select to authenticated using (user_id = auth.uid());
drop policy if exists user_data_insert on public.user_data;
create policy user_data_insert on public.user_data for insert to authenticated with check (user_id = auth.uid());
drop policy if exists user_data_update on public.user_data;
create policy user_data_update on public.user_data for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

revoke all on public.spaces, public.user_data from anon;
grant select, insert, update, delete on public.spaces to authenticated;
grant select, insert, update on public.user_data to authenticated;

-- ---------- 모임 공지 ----------
create table if not exists public.notices (
  id         uuid primary key default gen_random_uuid(),
  group_id   uuid not null references public.groups(id) on delete cascade,
  title      text not null check (char_length(btrim(title)) between 1 and 60),
  body       text not null default '' check (char_length(body) <= 2000),
  by_user    uuid references auth.users(id) on delete set null,
  by_name    text,
  created_at timestamptz not null default now(),
  edited_at  timestamptz
);
create index if not exists notices_group on public.notices(group_id, created_at desc);
alter table public.notices enable row level security;

create or replace function public.can_notice(g uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.my_role(g) in ('owner', 'sub') or (public.my_role(g) is not null and public.is_app_admin())
$$;
drop policy if exists notices_read on public.notices;
create policy notices_read on public.notices for select to authenticated using (public.my_role(group_id) is not null);
drop policy if exists notices_insert on public.notices;
create policy notices_insert on public.notices for insert to authenticated
  with check (public.can_notice(group_id) and by_user = auth.uid());
drop policy if exists notices_update on public.notices;
create policy notices_update on public.notices for update to authenticated
  using (public.can_notice(group_id)) with check (public.can_notice(group_id));
drop policy if exists notices_delete on public.notices;
create policy notices_delete on public.notices for delete to authenticated using (public.can_notice(group_id));

revoke all on public.notices from anon;
grant select, insert, update, delete on public.notices to authenticated;
revoke execute on function public.can_notice(uuid) from public, anon;
grant execute on function public.can_notice(uuid) to authenticated;

-- ---------- 이미지 저장소 ----------
-- 같은 모임에 있는 사람인지 (이미지 읽기 권한용). other는 폴더 이름(사용자 번호 글자)
create or replace function public.shares_group(other text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.group_members a join public.group_members b on a.group_id = b.group_id
    where a.user_id = auth.uid() and b.user_id::text = other)
$$;
revoke execute on function public.shares_group(text) from public, anon;
grant execute on function public.shares_group(text) to authenticated;

-- 공개되지 않는 저장소, 파일 하나 2MB까지, 이미지 종류만
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('images', 'images', false, 2097152, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists damda_img_read on storage.objects;
create policy damda_img_read on storage.objects for select to authenticated
  using (bucket_id = 'images' and ((storage.foldername(name))[1] = auth.uid()::text or public.shares_group((storage.foldername(name))[1])));
drop policy if exists damda_img_insert on storage.objects;
create policy damda_img_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'images' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists damda_img_update on storage.objects;
create policy damda_img_update on storage.objects for update to authenticated
  using (bucket_id = 'images' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'images' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists damda_img_delete on storage.objects;
create policy damda_img_delete on storage.objects for delete to authenticated
  using (bucket_id = 'images' and (storage.foldername(name))[1] = auth.uid()::text);
