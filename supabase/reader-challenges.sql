-- Run after reader-activity.sql. No leaderboard membership required.
begin;
do $$ begin
  if to_regclass('public.reader_days') is null then
    raise exception 'Run reader-activity.sql first, then rerun reader-challenges.sql';
  end if;
end $$;

create table if not exists public.reader_challenges (
  user_id uuid not null references auth.users(id) on delete cascade,
  week date not null check (extract(isodow from week) = 1),
  target integer not null check (target in (60,120,210)),
  primary key (user_id, week)
);
create index if not exists reader_challenges_week on public.reader_challenges(week, target);
alter table public.reader_challenges enable row level security;
revoke all on public.reader_challenges from public, anon, authenticated;
grant select, insert, update, delete on public.reader_challenges to authenticated;
drop policy if exists "Own challenge history" on public.reader_challenges;
create policy "Own challenge history" on public.reader_challenges
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Manage current challenge" on public.reader_challenges;
create policy "Manage current challenge" on public.reader_challenges
  for all to authenticated using (
    (select auth.uid()) = user_id and week = date_trunc('week', now() at time zone 'Africa/Lagos')::date
  );

-- Return counts for the community, but only the caller's activity and history.
create or replace function public.reader_weekly_challenges()
returns jsonb language sql stable security definer set search_path = '' as $$
  with bounds as (
    select auth.uid() as viewer, (now() at time zone 'Africa/Lagos')::date as today,
      date_trunc('week', now() at time zone 'Africa/Lagos')::date as monday
  ), counts as (
    select target, count(*) as readers from public.reader_challenges, bounds
    where week = monday group by target
  ), previous as (
    select week, target from public.reader_challenges, bounds
    where user_id = viewer and week < monday order by week desc limit 4
  ), results as (
    select p.week, p.target, coalesce(sum(d.reading + d.listening),0) / 60 as minutes
    from previous p cross join bounds b
    left join public.reader_days d on d.user_id = b.viewer and d.day between p.week and p.week + 6
    group by p.week, p.target
  )
  select jsonb_build_object(
    'week', monday,
    'target', (select target from public.reader_challenges where user_id = viewer and week = monday),
    'minutes', (select coalesce(sum(reading + listening),0) / 60 from public.reader_days
                where user_id = viewer and day between monday and today),
    'counts', coalesce((select jsonb_object_agg(target, readers) from counts), '{}'::jsonb),
    'history', coalesce((select jsonb_agg(r order by week desc) from results r), '[]'::jsonb)
  ) from bounds where viewer is not null;
$$;
revoke all on function public.reader_weekly_challenges() from public, anon, authenticated;
grant execute on function public.reader_weekly_challenges() to authenticated;
commit;
