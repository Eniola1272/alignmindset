-- Phase 2. Apply after reader.sql. Only the authenticated server route can award credit.
begin;

create table if not exists public.reader_days (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  reading integer not null default 0,
  listening integer not null default 0,
  pages integer not null default 0,
  primary key (user_id, day)
);
create table if not exists public.reader_page_time (
  user_id uuid not null references auth.users(id) on delete cascade,
  edition text not null,
  page integer not null check (page >= 0),
  seconds integer not null,
  primary key (user_id, edition, page)
);
-- Only keep a rolling replay window, not a permanent timeline of active seconds.
create table if not exists public.reader_clock (
  user_id uuid primary key references auth.users(id) on delete cascade,
  recent bigint[] not null default '{}'
);

alter table public.reader_days enable row level security;
alter table public.reader_clock enable row level security;
alter table public.reader_page_time enable row level security;
revoke all on public.reader_days, public.reader_clock, public.reader_page_time from public, anon, authenticated;
grant select on public.reader_days to authenticated;
grant select, insert, update on public.reader_days, public.reader_clock, public.reader_page_time to service_role;
drop policy if exists "Read own activity" on public.reader_days;
create policy "Read own activity" on public.reader_days for select to authenticated
  using ((select auth.uid()) = user_id);

create or replace function public.record_reader_activity(
  p_user uuid, p_edition text, p_samples jsonb
) returns void language plpgsql security invoker set search_path = '' as $$
declare
  clock_second bigint := floor(extract(epoch from now()));
  seen bigint[];
  entry record;
  dwell integer;
begin
  if jsonb_array_length(p_samples) not between 1 and 90 then
    raise exception 'Invalid sample count';
  end if;
  insert into public.reader_clock(user_id) values(p_user) on conflict do nothing;
  select recent into seen from public.reader_clock where user_id = p_user for update;
  seen := array(select t from unnest(seen) t where t >= clock_second - 120);

  -- Serializing on the user's clock also deduplicates concurrent devices and retries.
  for entry in select * from jsonb_to_recordset(p_samples) as s("second" bigint, page integer, mode text)
  loop
    if entry."second" not between clock_second - 120 and clock_second + 3 then
      raise exception 'Sample outside activity window';
    end if;
    if entry."second" = any(seen) then continue; end if;
    seen := array_append(seen, entry."second");
    insert into public.reader_page_time as t(user_id, edition, page, seconds)
      values(p_user, p_edition, entry.page, 1)
      on conflict (user_id, edition, page) do update set seconds = t.seconds + 1
      returning seconds into dwell;
    insert into public.reader_days as d(user_id, day, reading, listening, pages)
      values(p_user, (to_timestamp(entry."second") at time zone 'Africa/Lagos')::date,
        (entry.mode = 'reading')::integer, (entry.mode = 'listening')::integer, (dwell = 10)::integer)
      on conflict (user_id, day) do update set
        reading = d.reading + excluded.reading,
        listening = d.listening + excluded.listening,
        pages = d.pages + excluded.pages;
  end loop;
  update public.reader_clock set recent = seen where user_id = p_user;
end;
$$;
revoke all on function public.record_reader_activity(uuid,text,jsonb) from public, anon, authenticated;
grant execute on function public.record_reader_activity(uuid,text,jsonb) to service_role;
commit;
