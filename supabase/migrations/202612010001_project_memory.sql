create table public.book_memory (
  id uuid primary key default gen_random_uuid(),
  node_id uuid not null references public.book_nodes(id) on delete cascade,
  kind text not null check (kind in ('concepto','persona','término','decisión','fuente')),
  body text not null check (char_length(trim(body)) between 1 and 2000),
  excerpt text not null check (char_length(excerpt) between 1 and 2000),
  start_pos integer not null check (start_pos >= 0),
  end_pos integer not null check (end_pos > start_pos),
  revision integer not null default 1,
  created_at timestamptz not null default now()
);
create index book_memory_node_idx on public.book_memory(node_id);
alter table public.book_memory enable row level security;
-- Node visibility already enforces book ownership through RLS.
create policy "Owners manage chapter memory" on public.book_memory for all to authenticated
using (exists (select 1 from public.book_nodes n where n.id = node_id))
with check (exists (select 1 from public.book_nodes n where n.id = node_id and n.kind = 'chapter'));
grant select, delete on public.book_memory to authenticated;
grant insert (node_id,kind,body,excerpt,start_pos,end_pos), update (kind,body,revision)
on public.book_memory to authenticated;
