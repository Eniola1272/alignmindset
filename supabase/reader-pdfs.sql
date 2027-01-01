-- Run after reader.sql. No public object policies or client-side write grants.
begin;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('reader-pdfs', 'reader-pdfs', false, 52428800, array['application/pdf','application/epub+zip'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create table if not exists public.reader_pdfs (
  user_id uuid not null references auth.users(id) on delete cascade,
  book_id text not null check (book_id ~ '^(pdf|epub)-[0-9a-f]{64}$'),
  title text not null check (length(title) between 1 and 300),
  author text not null check (length(author) between 1 and 200),
  pages integer not null check (pages > 0),
  cover text not null check (length(cover) <= 150000 and cover like 'data:image/jpeg;base64,%'),
  bytes integer not null check (bytes between 1 and 52428800),
  created_at timestamptz not null default now(),
  ready boolean not null default false,
  primary key (user_id, book_id)
);

alter table public.reader_pdfs enable row level security;
revoke all on public.reader_pdfs from public, anon, authenticated;
grant select on public.reader_pdfs to authenticated;
grant select, insert, update, delete on public.reader_pdfs to service_role;
drop policy if exists "Reader owns PDF" on public.reader_pdfs;
create policy "Reader owns PDF" on public.reader_pdfs for select to authenticated
  using ((select auth.uid()) = user_id and ready);

-- Serialize reservations for the same reader, including simultaneous requests from two devices.
create or replace function public.reserve_reader_pdf()
returns trigger language plpgsql set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 0));
  if (select coalesce(sum(bytes), 0) + new.bytes > 524288000 or count(*) >= 250
      from public.reader_pdfs where user_id = new.user_id and book_id <> new.book_id) then
    raise exception 'Reader PDF storage full' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
drop trigger if exists reader_pdf_limit on public.reader_pdfs;
create trigger reader_pdf_limit before insert on public.reader_pdfs
  for each row execute function public.reserve_reader_pdf();

create or replace function public.clear_reader_pdf_position()
returns trigger language plpgsql set search_path = '' as $$
begin
  delete from public.reader_positions where user_id = old.user_id and book_id = old.book_id;
  return old;
end;
$$;
drop trigger if exists reader_pdf_position on public.reader_pdfs;
create trigger reader_pdf_position after delete on public.reader_pdfs
  for each row execute function public.clear_reader_pdf_position();
commit;
