-- Enforce verified_at as an invariant for settled business payments.
-- Run the guard on every row update, not only updates naming the status column.
-- This migration does not connect providers or initiate/settle payments.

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
  end if;

  if new.status in ('succeeded', 'refunded') and new.verified_at is null then
    raise exception 'Verified timestamp is required for successful or refunded transactions'
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

drop trigger if exists business_payment_transactions_guard_status
  on public.business_payment_transactions;
create trigger business_payment_transactions_guard_status
  before update on public.business_payment_transactions
  for each row
  execute function public.guard_business_payment_status_transition();

revoke all on function public.guard_business_payment_status_transition() from public, anon, authenticated;
