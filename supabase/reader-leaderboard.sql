-- After reader-activity.sql. Membership is separate from private reader settings.
begin;
create table if not exists public.reader_competitors (
  user_id uuid primary key references auth.users(id) on delete cascade,
  alias text not null check (alias collate "C" ~ '^[A-Za-z][A-Za-z0-9_]{2,23}$')
);
create unique index if not exists reader_competitors_alias
  on public.reader_competitors (lower(alias collate "C"));
alter table public.reader_competitors enable row level security;
revoke all on public.reader_competitors from public, anon, authenticated;
grant select, insert, update, delete on public.reader_competitors to authenticated;
drop policy if exists "Manage own participation" on public.reader_competitors;
create policy "Manage own participation" on public.reader_competitors
  for all to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Only this aggregate can read across accounts. No caller-supplied user or time window.
create or replace function public.reader_weekly_board()
returns jsonb language sql stable security definer set search_path = '' as $$
  with bounds as (
    select (now() at time zone 'Africa/Lagos')::date as today,
      date_trunc('week', now() at time zone 'Africa/Lagos')::date as monday,
      auth.uid() as viewer
  ), scores as (
    select c.alias, c.user_id = b.viewer as mine,
      sum(least(3600, d.reading + d.listening)) / 60 as minutes
    from bounds b
    join public.reader_days d on d.day between b.monday and b.today
    join public.reader_competitors c on c.user_id = d.user_id
    group by c.user_id, c.alias, b.viewer
  ), ranked as (
    select alias, mine, minutes,
      rank() over (order by minutes desc) as place,
      row_number() over (order by minutes desc, alias collate "C") as ordinal
    from scores where minutes > 0
  )
  select jsonb_build_object(
    'week', monday,
    'alias', (select c.alias from public.reader_competitors c where c.user_id = viewer),
    'count', (select count(*) from ranked),
    'entries', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinal' order by ordinal)
      from ranked r where ordinal <= 25 or mine), '[]'::jsonb)
  ) from bounds where viewer is not null;
$$;
revoke all on function public.reader_weekly_board() from public, anon, authenticated;
grant execute on function public.reader_weekly_board() to authenticated;
commit;
