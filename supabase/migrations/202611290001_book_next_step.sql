alter table public.books
  add column next_step text not null default ''
    constraint books_next_step_length check (char_length(next_step) <= 1000);
