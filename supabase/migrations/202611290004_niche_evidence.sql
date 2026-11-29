create table public.book_niche_evidence (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references public.books(id) on delete cascade,
  topic text not null check (char_length(btrim(topic)) between 1 and 120),
  market text not null check (char_length(btrim(market)) between 1 and 100),
  category text not null check (category in ('demand', 'competition', 'reader', 'opportunity')),
  source_name text not null check (char_length(btrim(source_name)) between 1 and 160),
  source_url text not null check (source_url ~ '^https?://' and char_length(source_url) <= 1500),
  observed_on date not null,
  confidence text not null check (confidence in ('low', 'medium', 'high')),
  evidence_kind text not null check (evidence_kind in ('observation', 'estimate', 'hypothesis')),
  finding text not null check (char_length(btrim(finding)) between 1 and 1200),
  created_at timestamptz not null default now()
);
alter table public.book_niche_evidence enable row level security;
create index book_niche_evidence_book_idx on public.book_niche_evidence (book_id, created_at desc);
create policy "Owners manage niche evidence" on public.book_niche_evidence
  for all to authenticated
  using (exists (select 1 from public.books b where b.id = book_id and b.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.books b where b.id = book_id and b.owner_id = (select auth.uid())));
grant select, insert, update, delete on public.book_niche_evidence to authenticated;
