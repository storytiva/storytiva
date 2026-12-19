\set ON_ERROR_STOP on
begin;

insert into auth.users (id) values
  ('00000000-0000-4000-8000-000000000001'),
  ('00000000-0000-4000-8000-000000000002');

set local plpgsql.check_asserts = on;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);

do $$
declare
  book uuid;
  first_chapter uuid;
  second_chapter uuid;
  milestone uuid;
  approved_outline constant jsonb := '[{"id":"00000000-0000-4000-8000-000000000101","title":"Primero","summary":"Una guía"},{"id":"00000000-0000-4000-8000-000000000102","title":"Segundo","summary":"Otra guía"}]';
  idea uuid;
  saved record;
  first_text constant jsonb := '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Érase una vez"}]}]}';
  second_text constant jsonb := '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Second draft"}]}]}';
  recovered constant jsonb := '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Borrador local"}]}]}';
begin
  book := public.create_book_with_first_chapter('Crónicas & tales', 'es');
  assert (select language = 'es' from public.books where id = book), 'Book language';
  assert (select count(*) = 1 from public.book_nodes where book_id = book), 'Exactly one initial chapter';
  select node_id into strict first_chapter from public.book_positions where book_id = book;
  assert first_chapter = (select id from public.book_nodes where book_id = book), 'Initial resume target';

  select * into strict saved from public.save_book_node(first_chapter, 1, first_text);
  assert saved.revision = 2 and saved.snapshot_created, 'First autosave creates a snapshot';
  milestone := public.create_book_node_version(first_chapter, 'Primer hito');
  assert exists(select 1 from public.book_versions where id = milestone and source = 'manual'
    and label = 'Primer hito' and content = first_text), 'Named snapshot preserves text';
  select * into strict saved from public.save_book_node(first_chapter, 2, second_text);
  assert saved.revision = 3 and not saved.snapshot_created, 'Rapid saves avoid duplicate snapshots';
  begin
    perform public.save_book_node(first_chapter, 2, first_text);
    raise exception 'Stale save was accepted';
  exception when raise_exception then
    if sqlerrm <> 'REVISION_CONFLICT' then raise; end if;
  end;
  assert exists(select 1 from public.book_nodes where id = first_chapter and revision = 3
    and content = second_text), 'Conflict preserves the latest manuscript';

  assert public.recover_book_node(first_chapter, 3, recovered) = 4, 'Recover local draft as a new revision';
  assert exists(select 1 from public.book_versions where node_id = first_chapter and source = 'recovery'
    and revision = 3 and content = second_text), 'Recovery backs up the cloud text';
  assert public.restore_book_node_version(milestone) = 5, 'Restore advances the revision';
  assert exists(select 1 from public.book_nodes where id = first_chapter and content = first_text), 'Restore replaces the manuscript';
  assert exists(select 1 from public.book_versions where node_id = first_chapter and source = 'restore'
    and revision = 4 and content = recovered), 'Restore backs up the displaced draft';

  second_chapter := public.create_book_chapter(book, 'Segundo');
  update public.book_nodes set title = 'Nuevo título' where id = second_chapter;
  assert (select title = 'Nuevo título' from public.book_nodes where id = second_chapter), 'Chapter rename';
  assert public.move_book_chapter(second_chapter, 'up'), 'Reorder chapters';
  assert (select position = 0 from public.book_nodes where id = second_chapter), 'Persist chapter order';
  assert not public.move_book_chapter(second_chapter, 'up'), 'Moving above the first chapter has no effect';
  update public.book_node_positions set cursor_position = 12 where node_id = second_chapter;
  assert public.archive_book_chapter(first_chapter), 'Archive active chapter';
  assert exists(select 1 from public.book_positions where book_id = book
    and node_id = second_chapter and cursor_position = 12), 'Archive transfers resume position';
  assert not public.archive_book_chapter(first_chapter), 'Repeated archive has no effect';
  begin
    perform public.archive_book_chapter(second_chapter);
    raise exception 'Last active chapter was archived';
  exception when raise_exception then
    if sqlerrm <> 'LAST_ACTIVE_CHAPTER' then raise; end if;
  end;
  assert public.restore_book_chapter(first_chapter), 'Restore archived chapter';
  assert exists(select 1 from public.book_nodes where id = first_chapter and archived_at is null
    and content = first_text and position > 0), 'Restore preserves text and appends the chapter';

  insert into public.book_ideas (book_id, owner_id, body) values (book, auth.uid(), 'Idea suelta') returning id into idea;
  assert (select status = 'inbox' from public.book_ideas where id = idea), 'New idea arrives in inbox';
  update public.book_ideas set status = 'archived' where id = idea;
  update public.book_ideas set status = 'inbox' where id = idea and status = 'archived';
  assert exists(select 1 from public.book_ideas where id = idea and status = 'inbox'
    and body = 'Idea suelta'), 'Idea round trip preserves text';

  assert public.append_outline_chapters(book, approved_outline) = 2, 'Explicit approval appends two chapters';
  assert public.append_outline_chapters(book, approved_outline) = 0, 'Retry does not duplicate approved chapters';
  assert (select array_agg(title order by position desc) = array['Segundo', 'Primero']
    from public.book_nodes where id in ('00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-000000000102')),
    'Approved ordering is preserved';
  assert exists(select 1 from public.book_nodes where id = '00000000-0000-4000-8000-000000000101'
    and content #>> '{content,0,content,0,text}' = 'Una guía'), 'Includes the approved writing guide';
  assert exists(select 1 from public.book_nodes where id = first_chapter and content = first_text),
    'Appending leaves the previous manuscript intact';
  begin
    perform public.append_outline_chapters(book, approved_outline || approved_outline);
    raise exception 'Duplicate chapter IDs in one batch were accepted';
  exception when raise_exception then
    if sqlerrm <> 'Invalid outline' then raise; end if;
  end;

  assert public.import_book_draft(book, '00000000-0000-4000-8000-000000000200', 'draft.md', 'md', 'SG9sYQ==',
    '[{"title":"Importado","content":{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Hola"}]}]}}]') = 1,
    'Import adds editable chapters';
  assert public.import_book_draft(book, '00000000-0000-4000-8000-000000000200', 'draft.md', 'md', 'SG9sYQ==', '[]') = 0,
    'Retry does not duplicate the import';
  assert exists(select 1 from public.book_imports where book_id = book and decode(source_base64, 'base64') = convert_to('Hola', 'UTF8')),
    'Original bytes are preserved';
  assert exists(select 1 from public.book_nodes where book_id = book and title = 'Importado'
    and content #>> '{content,0,content,0,text}' = 'Hola'), 'Imported text is editable';
  begin
    perform public.import_book_draft(book, '00000000-0000-4000-8000-000000000201', 'broken.md', 'md', 'SG9sYQ==',
      '[{"title":"Debe revertirse","content":{"type":"doc","content":[]}},{"title":""}]');
    raise exception 'Incomplete batch was accepted';
  exception when raise_exception then
    if sqlerrm <> 'Invalid chapter' then raise; end if;
  end;
  assert not exists(select 1 from public.book_imports where name = 'broken.md'), 'Failed batch rolls back its source';
  assert not exists(select 1 from public.book_nodes where title = 'Debe revertirse'), 'Failed batch rolls back its chapters';

  insert into public.book_niche_evidence
    (book_id, topic, market, category, source_name, source_url, observed_on, confidence, evidence_kind, finding)
  values (book, 'Libros de colorear', 'Colombia', 'demand', 'Fuente de prueba',
    'https://example.org/report', '2026-11-28', 'medium', 'estimate', 'Observación de prueba');
  assert exists (select 1 from public.book_niche_evidence where book_id = book and evidence_kind = 'estimate'),
    'Owner can save and read sourced estimates';
  begin
    update public.book_niche_evidence set evidence_kind = 'unverified' where book_id = book;
    raise exception 'Invalid evidence kind was accepted';
  exception when check_violation then null;
  end;

  insert into public.book_amazon_observations
    (book_id, asin, title, topic, observed_on, category, category_key, rank, price_cents)
  values (book, '0123456789', 'Cat Coloring Book', 'cat coloring book', '2026-11-28', 'Books', 'books', 1000, 899);
  insert into public.book_amazon_observations
    (book_id, asin, title, topic, observed_on, category, category_key, rank)
  values (book, '0123456789', 'Cat Coloring Book', 'cat coloring book', '2026-11-28', 'Books', 'books', 750)
  on conflict (book_id, asin, category_key, observed_on) do update set rank = excluded.rank;
  assert (select count(*) = 1 and max(rank) = 750 from public.book_amazon_observations where book_id = book),
    'Same day capture updates the existing observation';

  insert into public.book_memory(node_id,kind,body,excerpt,start_pos,end_pos)
  values(first_chapter,'decisión','Usar el término original','original',1,9);
  update public.book_memory set body = 'Revisado', revision = 2 where node_id = first_chapter;
  assert found, 'Owner can update memory';

  perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
  assert not exists(select 1 from public.book_memory where node_id = first_chapter), 'Memory isolated by owner';
  delete from public.book_memory where node_id = first_chapter;
  assert not found, 'Other author cannot delete memory';
  assert not exists (select 1 from public.book_amazon_observations where book_id = book), 'Other account cannot read captures';
  update public.book_amazon_observations set rank = 1 where book_id = book;
  assert not found, 'Other account cannot alter captures';
  assert not exists (select 1 from public.book_niche_evidence where book_id = book), 'Other account cannot read evidence';
  update public.book_niche_evidence set finding = 'Forbidden' where book_id = book;
  assert not found, 'Other account cannot edit evidence';
  assert not exists(select 1 from public.book_imports where book_id = book), 'Other account cannot see originals';
  begin
    perform public.append_outline_chapters(book, approved_outline);
    raise exception 'Other account applied an outline';
  exception when raise_exception then
    if sqlerrm <> 'Book not found' then raise; end if;
  end;
  assert not exists(select 1 from public.books where id = book), 'Other account cannot see book metadata';
  assert not exists(select 1 from public.book_nodes where book_id = book), 'Other account cannot see manuscript';
  assert not exists(select 1 from public.book_versions where book_id = book), 'Other account cannot see history';
  assert not exists(select 1 from public.book_ideas where book_id = book), 'Other account cannot see ideas';
  assert not exists(select 1 from public.book_positions where book_id = book), 'Other account cannot see book position';
  assert not exists(select 1 from public.book_node_positions where book_id = book), 'Other account cannot see chapter positions';

  update public.book_nodes set title = 'Forbidden change' where id = first_chapter;
  assert not found, 'Other account cannot update a chapter';
  begin
    perform public.save_book_node(first_chapter, 5, second_text);
    raise exception 'Other account saved the manuscript';
  exception when raise_exception then
    if sqlerrm <> 'Node not found' then raise; end if;
  end;
end;
$$;

-- The keep-alive heartbeat runs for the anonymous role and writes one row to a table
-- that the anonymous role itself can neither read nor write.
reset role;
delete from public.keepalive_log;
insert into public.keepalive_log (pinged_at) values (now() - interval '31 days');
set local role anon;
select public.keepalive() is not null as keepalive_ok \gset
\if :keepalive_ok
\else
  \echo 'keepalive() did not answer for anon'
  select 1/0;
\endif
do $$
begin
  perform 1 from public.books limit 1;
  raise exception 'anon can read books';
exception when insufficient_privilege then null;
end;
$$;
do $$
begin
  perform 1 from public.keepalive_log limit 1;
  raise exception 'anon can read keepalive_log';
exception when insufficient_privilege then null;
end;
$$;
do $$
begin
  insert into public.keepalive_log (pinged_at) values (now());
  raise exception 'anon can write keepalive_log';
exception when insufficient_privilege then null;
end;
$$;
reset role;
do $$
begin
  assert (select count(*) from public.keepalive_log) = 1, 'keepalive() should leave exactly one fresh row';
  assert not exists(select 1 from public.keepalive_log where pinged_at < now() - interval '30 days'),
    'keepalive() should remove rows older than 30 days';
end;
$$;

-- Deleting a book removes everything in it; deleting an account removes every book.
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
do $$
declare
  kept uuid;
  doomed uuid;
  chapter uuid;
begin
  kept := public.create_book_with_first_chapter('Se queda', 'es');
  doomed := public.create_book_with_first_chapter('Se borra', 'es');
  select id into strict chapter from public.book_nodes where book_id = doomed;
  perform public.save_book_node(chapter, 1, '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Adiós"}]}]}');
  perform public.create_book_node_version(chapter, 'Antes de borrar');

  perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
  delete from public.books where id = doomed;
  assert not found, 'Another account cannot delete a book';
  perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);

  delete from public.books where id = doomed;
  assert found, 'The owner deletes a book';
  assert not exists(select 1 from public.book_nodes where book_id = doomed), 'Book chapters are gone';
  assert not exists(select 1 from public.book_versions where book_id = doomed), 'Book history is gone';
  assert not exists(select 1 from public.book_positions where book_id = doomed), 'Book position is gone';
  assert exists(select 1 from public.books where id = kept), 'Other books stay';

  perform public.delete_my_account();
end;
$$;
reset role;
do $$
begin
  assert not exists(select 1 from auth.users where id = '00000000-0000-4000-8000-000000000002'), 'Account is gone';
  assert not exists(select 1 from public.books where owner_id = '00000000-0000-4000-8000-000000000002'), 'Its books are gone';
  assert exists(select 1 from auth.users where id = '00000000-0000-4000-8000-000000000001'), 'Other accounts stay';
end;
$$;
set local role anon;
do $$
begin
  perform public.delete_my_account();
  raise exception 'anon deleted an account';
exception when insufficient_privilege then null;
end;
$$;
reset role;

rollback;
