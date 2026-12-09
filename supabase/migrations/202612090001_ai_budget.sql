-- Hosted AI (Workers AI) with spending caps. Only the server, with the secret key
-- (service_role), reserves actions and records spending; authors can read their own count.

create table public.ai_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  month text not null check (month ~ '^\d{4}-\d{2}$'),
  actions integer not null default 0 check (actions >= 0),
  primary key (user_id, month)
);
alter table public.ai_usage enable row level security;
create policy "Authors read their own AI usage" on public.ai_usage
  for select to authenticated using (user_id = (select auth.uid()));
grant select on public.ai_usage to authenticated;

-- Only totals per month and pool: no request, book or person.
create table public.ai_spend (
  month text not null check (month ~ '^\d{4}-\d{2}$'),
  pool text not null check (pool in ('free', 'paid')),
  spent_usd numeric(12, 6) not null default 0 check (spent_usd >= 0),
  primary key (month, pool)
);
alter table public.ai_spend enable row level security;

create function public.ai_month() returns text
language sql stable set search_path = '' as $$
  select to_char(now() at time zone 'utc', 'YYYY-MM');
$$;

create function public.ai_spent(p_pool text) returns numeric
language sql stable security definer set search_path = '' as $$
  select coalesce((select s.spent_usd from public.ai_spend s
    where s.month = public.ai_month() and s.pool = p_pool), 0);
$$;

-- Counts one action for the author this month; refuses at the limit.
create function public.ai_reserve(p_user uuid, p_limit integer) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  used integer;
begin
  if p_limit is null or p_limit < 1 then raise exception 'AI_QUOTA'; end if;
  insert into public.ai_usage as u (user_id, month, actions) values (p_user, public.ai_month(), 1)
  on conflict (user_id, month) do update set actions = u.actions + 1 where u.actions < p_limit
  returning u.actions into used;
  if used is null then raise exception 'AI_QUOTA'; end if;
  return used;
end;
$$;

-- Gives the action back when the model never answered.
create function public.ai_release(p_user uuid) returns void
language sql security definer set search_path = '' as $$
  update public.ai_usage set actions = actions - 1
  where user_id = p_user and month = public.ai_month() and actions > 0;
$$;

create function public.ai_charge(p_pool text, p_usd numeric) returns numeric
language plpgsql security definer set search_path = '' as $$
declare
  total numeric;
begin
  if p_usd is null or p_usd < 0 or p_usd > 1 then raise exception 'Invalid charge'; end if;
  insert into public.ai_spend as s (month, pool, spent_usd) values (public.ai_month(), p_pool, p_usd)
  on conflict (month, pool) do update set spent_usd = s.spent_usd + excluded.spent_usd
  returning s.spent_usd into total;
  return total;
end;
$$;

revoke all on function public.ai_spent(text), public.ai_reserve(uuid, integer),
  public.ai_release(uuid), public.ai_charge(text, numeric) from public, anon, authenticated;
grant execute on function public.ai_spent(text), public.ai_reserve(uuid, integer),
  public.ai_release(uuid), public.ai_charge(text, numeric) to service_role;
