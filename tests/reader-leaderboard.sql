-- Run in a disposable database after reader-activity.sql and reader-leaderboard.sql.
begin;
insert into auth.users(id)
select ('f5000000-0000-4000-8000-' || lpad(i::text,12,'0'))::uuid
from generate_series(1,29) i;
insert into public.reader_days(user_id,day,reading,listening,pages)
select id,(now() at time zone 'Africa/Lagos')::date,
  case when id::text like '%01' then 12000 when id::text like '%02' then 0
       when id::text like '%03' then 59 else 120 end,
  case when id::text like '%02' then 3600 else 0 end, 500
from auth.users where id::text like 'f5000000-0000-4000-8000-%';
insert into public.reader_days(user_id,day,reading)
values ('f5000000-0000-4000-8000-000000000003',
        date_trunc('week',now() at time zone 'Africa/Lagos')::date - 1,3600);
insert into public.reader_competitors(user_id,alias)
select id,'Reader'||right(id::text,2) from auth.users
where id::text like 'f5000000-0000-4000-8000-%' and id::text not like '%29';

set local role anon;
do $$ begin
  perform public.reader_weekly_board();
  raise exception 'Guest access was allowed';
exception when insufficient_privilege then null;
end $$;
set local role authenticated;
set local request.jwt.claim.sub = 'f5000000-0000-4000-8000-000000000029';
do $$
declare board jsonb := public.reader_weekly_board();
begin
  assert board->>'alias' is null and board->>'count' = '27';
  assert jsonb_array_length(board->'entries') = 25;
  assert board#>>'{entries,0,minutes}' = '60';
  assert board#>>'{entries,1,place}' = '1';
  assert board#>>'{entries,2,place}' = '3';
  assert board::text not like '%f5000000%';
  assert not exists (select from public.reader_competitors);
  delete from public.reader_competitors;
  assert not found;
  begin
    insert into public.reader_competitors values(auth.uid(),'READER01');
    raise exception 'Case-insensitive alias conflict missed';
  exception when unique_violation then null;
  end;
  insert into public.reader_competitors values(auth.uid(),'ZZ_Test');
  board := public.reader_weekly_board();
  assert board->>'count' = '28' and board->>'alias' = 'ZZ_Test';
  assert board#>>'{entries,25,mine}' = 'true';
  assert board#>>'{entries,25,minutes}' = '2';
  delete from public.reader_competitors where user_id = auth.uid();
  assert public.reader_weekly_board()->>'count' = '27';
end $$;
rollback;
