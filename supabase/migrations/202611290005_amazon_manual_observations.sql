create table public.book_amazon_observations (
  book_id uuid not null references public.books(id) on delete cascade,
  asin text not null check (asin ~ '^[A-Z0-9]{10}$'),
  title text not null check (char_length(btrim(title)) between 1 and 300),
  topic text not null check (char_length(btrim(topic)) between 1 and 120),
  observed_on date not null,
  category text not null check (char_length(btrim(category)) between 1 and 160),
  category_key text not null check (char_length(btrim(category_key)) between 1 and 200),
  rank integer not null check (rank > 0),
  price_cents integer check (price_cents between 0 and 99999999),
  primary key (book_id, asin, category_key, observed_on)
);

alter table public.book_amazon_observations enable row level security;
create index book_amazon_observations_date_idx on public.book_amazon_observations (book_id, observed_on desc);
create policy "Owners manage Amazon observations" on public.book_amazon_observations
  for all to authenticated
  using (exists (select 1 from public.books b where b.id = book_id and b.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.books b where b.id = book_id and b.owner_id = (select auth.uid())));
grant select, insert, update on public.book_amazon_observations to authenticated;
