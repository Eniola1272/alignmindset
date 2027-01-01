-- Run after reader-activity.sql. Independent of leaderboard and individual challenges.
begin;
do $$ begin
  if to_regclass('public.reader_days') is null then
    raise exception 'Run reader-activity.sql first, then rerun reader-clubs.sql';
  end if;
end $$;

create table if not exists public.reader_clubs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  -- An unnamed club is a private, two-person friendship.
  name text check (length(btrim(name)) between 3 and 50 and name !~ '[[:cntrl:]]'),
  target integer not null check (target in (60,120,210)),
  invite uuid unique,
  expires timestamptz
);
create table if not exists public.reader_club_members (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.reader_clubs(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  alias text not null check (alias collate "C" ~ '^[A-Za-z][A-Za-z0-9_]{2,23}$'),
  unique (club_id,user_id)
);
create unique index if not exists reader_club_alias
  on public.reader_club_members(club_id,lower(alias collate "C"));
create index if not exists reader_club_user on public.reader_club_members(user_id);
alter table public.reader_clubs enable row level security;
alter table public.reader_club_members enable row level security;
revoke all on public.reader_clubs, public.reader_club_members from public, anon, authenticated;

-- All operations derive identity from the session. Do not expose raw tables or account IDs.
create or replace function public.reader_my_clubs()
returns jsonb language sql stable security definer set search_path = '' as $$
  with bounds as (
    select auth.uid() as viewer, (now() at time zone 'Africa/Lagos')::date as today,
      date_trunc('week', now() at time zone 'Africa/Lagos')::date as monday
  ), mine as (
    select c.*, b.* from bounds b join public.reader_club_members m on m.user_id = b.viewer
    join public.reader_clubs c on c.id = m.club_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id, 'name', c.name, 'target', c.target, 'owner', c.owner_id = c.viewer,
    'invite', case when c.owner_id = c.viewer and c.expires > now() then c.invite end,
    'expires', case when c.owner_id = c.viewer and c.expires > now() then c.expires end,
    'members', (
      select jsonb_agg(jsonb_build_object(
        'id', m.id, 'alias', m.alias, 'mine', m.user_id = c.viewer, 'owner', m.user_id = c.owner_id,
        'minutes', least(c.target, (select coalesce(sum(d.reading+d.listening),0) / 60
          from public.reader_days d where d.user_id = m.user_id and d.day between c.monday and c.today))
      ) order by (m.user_id = c.owner_id) desc, m.alias)
      from public.reader_club_members m where m.club_id = c.id
    )
  ) order by c.name, c.id), '[]'::jsonb) from mine c;
$$;

create or replace function public.reader_create_club(p_name text, p_target integer, p_alias text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  club uuid;
begin
  insert into public.reader_clubs(owner_id,name,target,invite,expires)
    values(auth.uid(),btrim(p_name),p_target,gen_random_uuid(),now()+interval '7 days')
    returning id into club;
  insert into public.reader_club_members(club_id,user_id,alias) values(club,auth.uid(),p_alias);
  return club;
end $$;

-- A preview never consumes an invitation. A join holds the row lock through consumption.
create or replace function public.reader_club_invite(p_invite uuid, p_alias text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  club public.reader_clubs;
  viewer uuid := auth.uid();
  host text;
begin
  if viewer is null then return null; end if;
  select * into club from public.reader_clubs where invite = p_invite and expires > now() for update;
  if not found then return null; end if;
  if exists(select from public.reader_club_members where club_id = club.id and user_id = viewer) then
    return jsonb_build_object('error','You are already a member.');
  end if;
  select alias into host from public.reader_club_members where club_id = club.id and user_id = club.owner_id;
  if p_alias is null then
    return jsonb_build_object('name',club.name,'target',club.target,'host',host);
  end if;
  if club.name is null then
    -- Serialize reciprocal requests for the same pair of readers.
    perform pg_advisory_xact_lock(hashtextextended(least(viewer,club.owner_id)::text,0));
    if exists(select from public.reader_clubs c join public.reader_club_members m on m.club_id=c.id
      where c.name is null and ((c.owner_id=viewer and m.user_id=club.owner_id)
        or (c.owner_id=club.owner_id and m.user_id=viewer))) then
      return jsonb_build_object('error','You are already friends.');
    end if;
  end if;
  insert into public.reader_club_members(club_id,user_id,alias) values(club.id,viewer,p_alias);
  update public.reader_clubs set invite=null, expires=null where id=club.id;
  return jsonb_build_object('id',club.id);
end $$;

create or replace function public.reader_manage_club(p_club uuid, p_action text, p_member uuid default null)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  club public.reader_clubs;
  viewer uuid := auth.uid();
begin
  if viewer is null then return false; end if;
  select c.* into club from public.reader_clubs c join public.reader_club_members m on c.id=m.club_id
    where c.id=p_club and m.user_id=viewer for update of c;
  if not found then return false; end if;
  if p_action = 'leave' then
    if club.name is null or club.owner_id=viewer then
      delete from public.reader_clubs where id=p_club;
    else
      delete from public.reader_club_members where club_id=p_club and user_id=viewer;
    end if;
  elsif viewer <> club.owner_id then return false;
  elsif p_action = 'invite' then
    if club.name is null and exists(select from public.reader_club_members
      where club_id=p_club and user_id<>viewer) then return false; end if;
    update public.reader_clubs set invite=gen_random_uuid(), expires=now()+interval '7 days' where id=p_club;
  elsif p_action = 'revoke' then
    update public.reader_clubs set invite=null, expires=null where id=p_club;
  elsif p_action = 'remove' and club.name is not null then
    delete from public.reader_club_members where club_id=p_club and id=p_member and user_id<>viewer;
    if not found then return false; end if;
    update public.reader_clubs set invite=null, expires=null where id=p_club;
  else return false;
  end if;
  return true;
end $$;

revoke all on function public.reader_my_clubs(), public.reader_create_club(text,integer,text),
  public.reader_club_invite(uuid,text), public.reader_manage_club(uuid,text,uuid) from public, anon, authenticated;
grant execute on function public.reader_my_clubs(), public.reader_create_club(text,integer,text),
  public.reader_club_invite(uuid,text), public.reader_manage_club(uuid,text,uuid) to authenticated;
commit;
