-- Browser roles must never be able to truncate application tables or create
-- table-level references/triggers. RLS does not protect against TRUNCATE.
revoke truncate, references, trigger
  on all tables in schema public
  from authenticated;

alter default privileges for role postgres in schema public
  revoke truncate, references, trigger on tables from authenticated;

-- Restrict payment history to permanent signed-in owners, and cache auth
-- identity/JWT evaluation at statement scope.
drop policy if exists "Users can read own business payment transactions"
  on public.business_payment_transactions;
create policy "Users can read own business payment transactions"
  on public.business_payment_transactions
  for select to authenticated
  using (
    (select auth.uid()) = user_id
    and ((select auth.jwt()) ->> 'is_anonymous') is distinct from 'true'
  );

-- Explicit least-privilege grants for the trusted payment backend.
revoke all on public.business_payment_transactions from service_role;
revoke all on public.business_payment_provider_events from service_role;
grant select, insert, update
  on public.business_payment_transactions to service_role;
grant select, insert, update
  on public.business_payment_provider_events to service_role;

create index if not exists business_payment_events_transaction_idx
  on public.business_payment_provider_events (transaction_id);
