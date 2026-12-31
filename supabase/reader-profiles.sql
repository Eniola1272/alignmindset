-- Phase 3. Private settings only; no public profile or ranking.
begin;
create table if not exists public.reader_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '' check (length(display_name) <= 40),
  daily_minutes integer not null default 15 check (daily_minutes between 1 and 240)
);
alter table public.reader_profiles enable row level security;
revoke all on public.reader_profiles from public, anon, authenticated;
grant select, insert, update on public.reader_profiles to authenticated;
drop policy if exists "Private reading profile" on public.reader_profiles;
create policy "Private reading profile" on public.reader_profiles
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
commit;
