-- Existing installations: run after reader-pdfs.sql. Keeps all current files and quotas.
begin;
do $$ begin
  if to_regclass('public.reader_pdfs') is null then
    raise exception 'Run reader.sql and reader-pdfs.sql before reader-epub.sql';
  end if;
  update storage.buckets
    set allowed_mime_types = array['application/pdf','application/epub+zip']
    where id = 'reader-pdfs' and public = false;
  if not found then
    raise exception 'Expected the private reader-pdfs bucket from reader-pdfs.sql';
  end if;
end $$;
alter table public.reader_pdfs drop constraint if exists reader_pdfs_book_id_check;
alter table public.reader_pdfs add constraint reader_pdfs_book_id_check
  check (book_id ~ '^(pdf|epub)-[0-9a-f]{64}$');
commit;
