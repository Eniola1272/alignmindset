-- Disposable database only, after reader-activity.sql and reader-challenges.sql.
begin;
insert into auth.users(id) values
  ('f5000000-0000-4000-8000-000000000001'), ('f5000000-0000-4000-8000-000000000002');
do $$
declare
  monday date := date_trunc('week', now() at time zone 'Africa/Lagos')::date;
  a uuid := 'f5000000-0000-4000-8000-000000000001';
  b uuid := 'f5000000-0000-4000-8000-000000000002';
begin
  insert into public.reader_days(user_id,day,reading,listening) values
    (a,monday-1,3000,600),(a,monday,3600,1201),(b,monday,5400,600),(a,monday+7,120,0);
  insert into public.reader_challenges values (a,monday-7,60),(b,monday-7,120),(b,monday,120);
end $$;
set local role anon;
do $$ begin
  perform public.reader_weekly_challenges();
  raise exception 'Guest access allowed';
exception when insufficient_privilege then null;
end $$;
set local role authenticated;
set local request.jwt.claim.sub = 'f5000000-0000-4000-8000-000000000001';
do $$
declare
  data jsonb := public.reader_weekly_challenges();
  monday date := date_trunc('week', now() at time zone 'Africa/Lagos')::date;
begin
  assert data->>'target' is null and data->>'minutes' = '80';
  assert data#>>'{counts,120}' = '1' and data->>'week' = monday::text;
  assert data::text not like '%f5000000%';
  assert jsonb_array_length(data->'history') = 1 and data#>>'{history,0,minutes}' = '60';
  assert (select count(*) from public.reader_challenges) = 1;
  delete from public.reader_challenges;
  assert not found;
  begin
    insert into public.reader_challenges values(auth.uid(),monday-14,60);
    raise exception 'Backdating allowed';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.reader_challenges values(auth.uid(),monday,99);
    raise exception 'Unsupported target allowed';
  exception when check_violation then null;
  end;
  insert into public.reader_challenges values(auth.uid(),monday,120);
  assert public.reader_weekly_challenges()#>>'{counts,120}' = '2';
  insert into public.reader_challenges values(auth.uid(),monday,60)
    on conflict(user_id,week) do update set target = excluded.target;
  data := public.reader_weekly_challenges();
  assert data->>'target' = '60' and data->>'minutes' = '80';
  assert data#>>'{counts,120}' = '1' and data#>>'{counts,60}' = '1';
  delete from public.reader_challenges where week = monday;
  data := public.reader_weekly_challenges();
  assert data->>'target' is null and data->>'minutes' = '80';
  assert data#>>'{counts,120}' = '1' and data#>>'{counts,60}' is null;
end $$;
rollback;
