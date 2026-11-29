create table public.book_imports (
  id uuid primary key,
  book_id uuid not null references public.books(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 200),
  format text not null check (format in ('md', 'docx')),
  source_base64 text not null check (char_length(source_base64) <= 349528),
  created_at timestamptz not null default now()
);

alter table public.book_imports enable row level security;
create index book_imports_book_idx on public.book_imports (book_id, created_at desc);
create policy "Owners read imported sources" on public.book_imports for select to authenticated
  using (exists (select 1 from public.books b where b.id = book_id and b.owner_id = (select auth.uid())));
create policy "Owners add imported sources" on public.book_imports for insert to authenticated
  with check (exists (select 1 from public.books b where b.id = book_id and b.owner_id = (select auth.uid())));
grant select, insert on public.book_imports to authenticated;

create function public.import_book_draft(
  target_book_id uuid, import_id uuid, source_name text, source_format text, source_data text, chapters jsonb
)
returns integer language plpgsql security invoker set search_path = ''
as $$
declare
  chapter record;
  chapter_id uuid;
  chapter_count integer;
  source_bytes bytea;
begin
  perform 1 from public.books b
  where b.id = target_book_id and b.owner_id = auth.uid()
  for update;
  if not found then raise exception 'Book not found'; end if;

  if exists (select 1 from public.book_imports i where i.id = import_id and i.book_id = target_book_id) then
    return 0;
  end if;

  if jsonb_typeof(chapters) is distinct from 'array' or source_data is null or char_length(source_data) > 349528 then
    raise exception 'Invalid import';
  end if;
  chapter_count := jsonb_array_length(chapters);
  source_bytes := decode(source_data, 'base64');
  if chapter_count not between 1 and 40 or octet_length(source_bytes) not between 1 and 262144
    or octet_length(chapters::text) > 400000 then
    raise exception 'Import exceeds limits';
  end if;

  insert into public.book_imports (id, book_id, name, format, source_base64)
  values (import_id, target_book_id, source_name, source_format, replace(encode(source_bytes, 'base64'), E'\n', ''));

  for chapter in
    select item.value->>'title' as title, item.value->'content' as content
    from jsonb_array_elements(chapters) with ordinality as item(value, ord)
    order by item.ord
  loop
    if chapter.title is null or char_length(btrim(chapter.title)) not between 1 and 200
      or chapter.content->>'type' is distinct from 'doc'
      or jsonb_typeof(chapter.content->'content') is distinct from 'array' then
      raise exception 'Invalid chapter';
    end if;
    chapter_id := public.create_book_chapter(target_book_id, chapter.title);
    update public.book_nodes n set content = chapter.content where n.id = chapter_id;
  end loop;
  return chapter_count;
end;
$$;

revoke all on function public.import_book_draft(uuid, uuid, text, text, text, jsonb) from public;
grant execute on function public.import_book_draft(uuid, uuid, text, text, text, jsonb) to authenticated;
