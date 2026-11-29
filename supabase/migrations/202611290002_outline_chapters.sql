create function public.append_outline_chapters(target_book_id uuid, chapters jsonb)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  chapter_owner uuid := auth.uid();
  chapter_count integer;
  existing_count integer;
  next_position integer;
begin
  perform 1 from public.books b
  where b.id = target_book_id and b.owner_id = chapter_owner
  for update;
  if not found then raise exception 'Book not found'; end if;

  if jsonb_typeof(chapters) is distinct from 'array' then
    raise exception 'Invalid outline';
  end if;
  chapter_count := jsonb_array_length(chapters);
  if chapter_count not between 1 and 8 or exists (
    select 1 from jsonb_to_recordset(chapters) as c(id uuid, title text, summary text)
    where c.id is null or c.title is null or c.summary is null
      or char_length(btrim(c.title)) not between 1 and 200
      or char_length(btrim(c.summary)) not between 1 and 1000
  ) or (
    select count(distinct c.id) from jsonb_to_recordset(chapters) as c(id uuid)
  ) <> chapter_count then
    raise exception 'Invalid outline';
  end if;

  select count(*) into existing_count
  from jsonb_to_recordset(chapters) as c(id uuid)
  join public.book_nodes n on n.id = c.id and n.book_id = target_book_id and n.kind = 'chapter';
  if existing_count = chapter_count then return 0; end if;
  if existing_count > 0 then raise exception 'Partially applied outline'; end if;

  select coalesce(max(n.position), -1) + 1 into next_position
  from public.book_nodes n where n.book_id = target_book_id;

  with inserted as (
    insert into public.book_nodes (id, book_id, kind, title, position, content)
    select (chapter.value->>'id')::uuid, target_book_id, 'chapter',
      btrim(chapter.value->>'title'), next_position + (chapter.ordinality - 1)::integer,
      jsonb_build_object('type', 'doc', 'content', jsonb_build_array(
        jsonb_build_object('type', 'paragraph', 'content', jsonb_build_array(
          jsonb_build_object('type', 'text', 'text', btrim(chapter.value->>'summary'))
        ))
      ))
    from jsonb_array_elements(chapters) with ordinality as chapter(value, ordinality)
    returning id
  )
  insert into public.book_node_positions (node_id, book_id, owner_id, cursor_position)
  select id, target_book_id, chapter_owner, 0 from inserted;

  update public.books set updated_at = now() where id = target_book_id;
  return chapter_count;
end;
$$;

revoke all on function public.append_outline_chapters(uuid, jsonb) from public;
grant execute on function public.append_outline_chapters(uuid, jsonb) to authenticated;
