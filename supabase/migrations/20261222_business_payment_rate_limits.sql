-- Durable per-user rate limiting for payment-record requests.
-- The function is callable only by the trusted backend service role.

create table if not exists public.business_payment_rate_limits (
  user_id uuid primary key references auth.users(id) on delete cascade,
  window_started_at timestamptz not null,
  request_count integer not null check (request_count > 0),
  updated_at timestamptz not null default now()
);

alter table public.business_payment_rate_limits enable row level security;
revoke all on public.business_payment_rate_limits from public, anon, authenticated, service_role;

create or replace function public.consume_business_payment_rate_limit(
  p_user_id uuid,
  p_limit integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
  v_now timestamptz := clock_timestamp();
begin
  if p_user_id is null or p_limit < 1 or p_limit > 100
     or p_window_seconds < 60 or p_window_seconds > 86400 then
    raise exception 'Invalid rate limit parameters' using errcode = '22023';
  end if;

  insert into public.business_payment_rate_limits
    (user_id, window_started_at, request_count, updated_at)
  values
    (p_user_id, v_now, 1, v_now)
  on conflict (user_id) do update
    set window_started_at = case
          when public.business_payment_rate_limits.window_started_at
               <= v_now - pg_catalog.make_interval(secs => p_window_seconds)
          then v_now
          else public.business_payment_rate_limits.window_started_at
        end,
        request_count = case
          when public.business_payment_rate_limits.window_started_at
               <= v_now - pg_catalog.make_interval(secs => p_window_seconds)
          then 1
          else public.business_payment_rate_limits.request_count + 1
        end,
        updated_at = v_now
  returning request_count into v_count;

  return v_count <= p_limit;
end;
$$;

revoke all on function public.consume_business_payment_rate_limit(uuid, integer, integer)
  from public, anon, authenticated;
grant execute on function public.consume_business_payment_rate_limit(uuid, integer, integer)
  to service_role;
