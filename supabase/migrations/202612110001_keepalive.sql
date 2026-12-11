-- A read-only heartbeat for the daily keep-alive, so the free Supabase project counts
-- activity without opening any table to the anonymous role.
-- Called as POST /rest/v1/rpc/keepalive with the publishable key.
create or replace function public.keepalive()
returns timestamptz
language sql
stable
security invoker
set search_path = ''
as $$ select now() $$;

revoke all on function public.keepalive() from public;
grant execute on function public.keepalive() to anon, authenticated;
