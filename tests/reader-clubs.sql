-- Disposable database only, after reader-activity.sql and reader-clubs.sql.
begin;
insert into auth.users(id) values
  ('f5000000-0000-4000-8000-000000000001'),('f5000000-0000-4000-8000-000000000002');
insert into public.reader_days(user_id,day,reading,listening)
values ('f5000000-0000-4000-8000-000000000001',(now() at time zone 'Africa/Lagos')::date,3600,120),
       ('f5000000-0000-4000-8000-000000000002',(now() at time zone 'Africa/Lagos')::date,61,61);
insert into public.reader_clubs(owner_id,name,target,invite,expires)
values ('f5000000-0000-4000-8000-000000000001','Expired',60,
        'fa000000-0000-4000-8000-000000000000',now()-interval '1 hour');
set local role anon;
do $$ begin
  perform public.reader_my_clubs();
  raise exception 'Guest access allowed';
exception when insufficient_privilege then null;
end $$;
set local role authenticated;
do $$
declare
  a text := 'f5000000-0000-4000-8000-000000000001';
  b text := 'f5000000-0000-4000-8000-000000000002';
  club uuid;
  token uuid;
  member uuid;
  data jsonb;
begin
  perform set_config('request.jwt.claim.sub',a,true);
  begin
    perform * from public.reader_clubs;
    raise exception 'Exposed raw invites';
  exception when insufficient_privilege then null;
  end;
  club := public.reader_create_club('Sunday',60,'ReaderA');
  token := (public.reader_my_clubs()#>>'{0,invite}')::uuid;
  assert public.reader_club_invite(token,'Other') ? 'error';
  assert public.reader_manage_club(club,'revoke');
  assert public.reader_club_invite(token) is null;
  assert public.reader_manage_club(club,'invite');
  token := (public.reader_my_clubs()#>>'{0,invite}')::uuid;
  perform set_config('request.jwt.claim.sub',b,true);
  assert public.reader_my_clubs() = '[]'::jsonb;
  assert public.reader_club_invite('fa000000-0000-4000-8000-000000000000','Other') is null;
  assert not public.reader_manage_club(club,'leave');
  assert public.reader_club_invite(token) = '{"host":"ReaderA","name":"Sunday","target":60}'::jsonb;
  begin
    perform public.reader_club_invite(token,'readerA');
    raise exception 'Duplicate alias accepted';
  exception when unique_violation then null;
  end;
  assert public.reader_club_invite(token,'ReaderB')->>'id' = club::text;
  assert public.reader_club_invite(token) is null;
  assert not public.reader_manage_club(club,'invite');
  assert not public.reader_manage_club(club,'revoke');
  data := public.reader_my_clubs();
  assert data::text not like '%f5000000%';
  assert data#>>'{0,members,0,minutes}' = '60' and data#>>'{0,members,1,minutes}' = '2';
  member := (data#>>'{0,members,1,id}')::uuid;
  assert not public.reader_manage_club(club,'remove',member);
  perform set_config('request.jwt.claim.sub',a,true);
  assert public.reader_manage_club(club,'invite');
  perform set_config('request.jwt.claim.sub',b,true);
  assert public.reader_my_clubs()#>>'{0,invite}' is null;
  perform set_config('request.jwt.claim.sub',a,true);
  assert public.reader_manage_club(club,'remove',member);
  assert public.reader_my_clubs()#>>'{0,invite}' is null;
  assert public.reader_manage_club(club,'leave');
  club := public.reader_create_club(null,120,'ReaderA');
  token := (public.reader_my_clubs()#>>'{0,invite}')::uuid;
  perform set_config('request.jwt.claim.sub',b,true);
  assert public.reader_my_clubs() = '[]'::jsonb;
  assert public.reader_club_invite(token,'ReaderB')->>'id' = club::text;
  perform set_config('request.jwt.claim.sub',a,true);
  assert not public.reader_manage_club(club,'invite');
  perform set_config('request.jwt.claim.sub',b,true);
  assert public.reader_manage_club(club,'leave');
  perform set_config('request.jwt.claim.sub',a,true);
  assert public.reader_my_clubs() = '[]'::jsonb;
  assert exists(select from public.reader_days);
end $$;
rollback;
