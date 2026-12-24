-- =====================================================================
-- damda 서버 지키기 (0.9.25): 무료 요금제가 '사용이 적다'고 잠들지 않게 깨우는 전용 작은 표
-- Supabase 대시보드 > SQL Editor 에 통째로 붙여 넣고 Run. 여러 번 실행해도 안전.
--
--   keepalive  줄 하나짜리 표. 깨우기(비공개 저장소의 자동 작업, 6시간마다)가 이 줄만 고침
--              → 회원 기록(spaces, user_data, messages 등)은 열어 보지 않음
--   keepalive() 아무나(로그인 전 공개 키로도) 부를 수 있지만, 하는 일은 이 줄의 시각/횟수를 고치는 것뿐
--              표 자체는 RLS를 켜고 규칙을 두지 않아 직접 읽거나 고칠 수 없음
-- =====================================================================
create table if not exists public.keepalive (
  id    smallint primary key default 1 check (id = 1),
  at    timestamptz not null default now(),
  n     bigint not null default 0
);
insert into public.keepalive (id) values (1) on conflict (id) do nothing;
alter table public.keepalive enable row level security;
revoke all on public.keepalive from anon, authenticated;

create or replace function public.keepalive() returns timestamptz
language sql volatile security definer set search_path = public as $$
  update public.keepalive set at = now(), n = n + 1 where id = 1 returning at;
$$;
revoke execute on function public.keepalive() from public;
grant execute on function public.keepalive() to anon, authenticated;
