-- Harden business-payment bookkeeping updates.
-- This migration does not connect providers or initiate/settle payments.

create or replace function public.set_business_payment_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists business_payment_transactions_set_updated_at
  on public.business_payment_transactions;
create trigger business_payment_transactions_set_updated_at
  before update on public.business_payment_transactions
  for each row
  execute function public.set_business_payment_updated_at();

create or replace function public.guard_business_payment_status_transition()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status is distinct from old.status then
    if not (
      (old.status = 'created' and new.status in ('pending', 'failed', 'cancelled'))
      or (old.status = 'pending' and new.status in ('succeeded', 'failed', 'cancelled'))
      or (old.status = 'succeeded' and new.status = 'refunded')
    ) then
      raise exception 'Invalid business payment status transition: % -> %',
        old.status, new.status
        using errcode = 'check_violation';
    end if;

    if new.status in ('succeeded', 'refunded') and new.verified_at is null then
      raise exception 'Verified timestamp is required for successful or refunded transactions'
        using errcode = 'check_violation';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists business_payment_transactions_guard_status
  on public.business_payment_transactions;
create trigger business_payment_transactions_guard_status
  before update of status on public.business_payment_transactions
  for each row
  execute function public.guard_business_payment_status_transition();

-- Trigger functions are implementation details, not browser-callable RPCs.
revoke all on function public.set_business_payment_updated_at() from public, anon, authenticated;
revoke all on function public.guard_business_payment_status_transition() from public, anon, authenticated;
