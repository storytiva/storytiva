-- Supabase still warned that the free project would be paused for inactivity even with a
-- daily `select now()`, so the heartbeat now writes a real row on every call. Rows older
-- than 30 days are removed on the same call, so the table stays at a few hundred rows.
-- The anonymous role still cannot read or write any table: only this function writes here.
-- Called as POST /rest/v1/rpc/keepalive with the publishable key.
create table if not exists public.keepalive_log (
  id bigint generated always as identity primary key,
  pinged_at timestamptz not null default now()
);

alter table public.keepalive_log enable row level security;
revoke all on table public.keepalive_log from public, anon, authenticated;

create or replace function public.keepalive()
returns timestamptz
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  stamp timestamptz := now();
begin
  insert into public.keepalive_log (pinged_at) values (stamp);
  delete from public.keepalive_log where pinged_at < stamp - interval '30 days';
  return stamp;
end;
$$;

revoke all on function public.keepalive() from public;
grant execute on function public.keepalive() to anon, authenticated;
