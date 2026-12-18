-- Grant the trusted server role only the database access needed by the
-- server-side business-payment workflow. Browser roles remain read-only/denied.
-- This does not enable a provider integration or make a payment.

grant select, insert, update
  on public.business_payment_transactions
  to service_role;

grant select, insert, update
  on public.business_payment_provider_events
  to service_role;
