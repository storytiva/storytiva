alter table public.book_nodes
  add column if not exists archived_at timestamptz;

create index if not exists book_nodes_active_chapters_idx
  on public.book_nodes (book_id, position)
  where kind = 'chapter' and archived_at is null;

create or replace function public.archive_book_chapter(target_chapter_id uuid)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  parent_book_id uuid;
  chapter_archived_at timestamptz;
  active_chapter_count integer;
  replacement_node_id uuid;
  replacement_position integer;
  replacement_cursor integer;
  active_node_id uuid;
begin
  select n.book_id into parent_book_id
  from public.book_nodes n
  join public.books b on b.id = n.book_id
  where n.id = target_chapter_id and n.kind = 'chapter' and b.owner_id = auth.uid();

  if parent_book_id is null then raise exception 'Chapter not found'; end if;

  perform 1 from public.books b
  where b.id = parent_book_id and b.owner_id = auth.uid()
  for update;

  select n.archived_at into chapter_archived_at
  from public.book_nodes n
  where n.id = target_chapter_id and n.book_id = parent_book_id and n.kind = 'chapter'
  for update;

  if chapter_archived_at is not null then return false; end if;

  select count(*) into active_chapter_count
  from public.book_nodes n
  where n.book_id = parent_book_id and n.kind = 'chapter' and n.archived_at is null;

  if active_chapter_count <= 1 then raise exception 'LAST_ACTIVE_CHAPTER'; end if;

  select p.node_id into active_node_id
  from public.book_positions p
  where p.book_id = parent_book_id;

  if active_node_id = target_chapter_id then
    select n.id, n.position, coalesce(np.cursor_position, 0)
      into replacement_node_id, replacement_position, replacement_cursor
    from public.book_nodes n
    left join public.book_node_positions np on np.node_id = n.id
    where n.book_id = parent_book_id
      and n.kind = 'chapter'
      and n.archived_at is null
      and n.id <> target_chapter_id
    order by n.position
    limit 1;

    update public.book_positions
    set node_id = replacement_node_id,
        cursor_position = replacement_cursor,
        updated_at = now()
    where book_id = parent_book_id;
  end if;

  update public.book_nodes set archived_at = now(), updated_at = now() where id = target_chapter_id;
  update public.books set updated_at = now() where id = parent_book_id;
  return true;
end;
$$;

create or replace function public.restore_book_chapter(target_chapter_id uuid)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  parent_book_id uuid;
  chapter_archived_at timestamptz;
  next_position integer;
begin
  select n.book_id into parent_book_id
  from public.book_nodes n
  join public.books b on b.id = n.book_id
  where n.id = target_chapter_id and n.kind = 'chapter' and b.owner_id = auth.uid();

  if parent_book_id is null then raise exception 'Chapter not found'; end if;

  perform 1 from public.books b
  where b.id = parent_book_id and b.owner_id = auth.uid()
  for update;

  select n.archived_at into chapter_archived_at
  from public.book_nodes n
  where n.id = target_chapter_id and n.book_id = parent_book_id and n.kind = 'chapter'
  for update;

  if chapter_archived_at is null then return false; end if;

  select coalesce(max(n.position), -1) + 1 into next_position
  from public.book_nodes n where n.book_id = parent_book_id;

  update public.book_nodes
  set archived_at = null, position = next_position, updated_at = now()
  where id = target_chapter_id;

  update public.books set updated_at = now() where id = parent_book_id;
  return true;
end;
$$;

create or replace function public.move_book_chapter(
  target_chapter_id uuid,
  move_direction text
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  parent_book_id uuid;
  current_position integer;
  neighbor_id uuid;
  neighbor_position integer;
  temporary_position integer;
begin
  if move_direction not in ('up', 'down') then raise exception 'Invalid direction'; end if;

  select n.book_id into parent_book_id
  from public.book_nodes n
  join public.books b on b.id = n.book_id
  where n.id = target_chapter_id
    and n.kind = 'chapter'
    and n.archived_at is null
    and b.owner_id = auth.uid();

  if parent_book_id is null then raise exception 'Chapter not found'; end if;

  perform 1 from public.books b
  where b.id = parent_book_id and b.owner_id = auth.uid()
  for update;

  select n.position into current_position
  from public.book_nodes n
  where n.id = target_chapter_id
    and n.book_id = parent_book_id
    and n.kind = 'chapter'
    and n.archived_at is null
  for update;

  if move_direction = 'up' then
    select n.id, n.position into neighbor_id, neighbor_position
    from public.book_nodes n
    where n.book_id = parent_book_id
      and n.kind = 'chapter'
      and n.archived_at is null
      and n.position < current_position
    order by n.position desc limit 1 for update;
  else
    select n.id, n.position into neighbor_id, neighbor_position
    from public.book_nodes n
    where n.book_id = parent_book_id
      and n.kind = 'chapter'
      and n.archived_at is null
      and n.position > current_position
    order by n.position asc limit 1 for update;
  end if;

  if neighbor_id is null then return false; end if;

  select min(n.position) - 1 into temporary_position
  from public.book_nodes n where n.book_id = parent_book_id;

  update public.book_nodes set position = temporary_position where id = target_chapter_id;
  update public.book_nodes set position = current_position where id = neighbor_id;
  update public.book_nodes set position = neighbor_position where id = target_chapter_id;
  update public.books set updated_at = now() where id = parent_book_id;

  return true;
end;
$$;

revoke all on function public.archive_book_chapter(uuid) from public;
revoke all on function public.restore_book_chapter(uuid) from public;
grant execute on function public.archive_book_chapter(uuid) to authenticated;
grant execute on function public.restore_book_chapter(uuid) to authenticated;
