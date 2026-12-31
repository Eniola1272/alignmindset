-- Run once in the same Supabase project as schema.sql. No changes to existing orders.
begin;
create table if not exists public.reader_positions (
  user_id uuid not null references auth.users(id) on delete cascade,
  book_id text not null check (book_id ~ '^[a-z0-9-]{1,160}$'),
  position jsonb not null check (jsonb_typeof(position) = 'object' and octet_length(position::text) <= 65536),
  revision uuid not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, book_id)
);

alter table public.reader_positions enable row level security;
revoke all on public.reader_positions from public, anon, authenticated;
grant select, insert, update (position, revision) on public.reader_positions to authenticated;
drop policy if exists "Private reader positions" on public.reader_positions;
create policy "Private reader positions" on public.reader_positions
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop trigger if exists reader_positions_set_updated_at on public.reader_positions;
create trigger reader_positions_set_updated_at
  before update on public.reader_positions
  for each row execute function public.set_updated_at();
commit;
