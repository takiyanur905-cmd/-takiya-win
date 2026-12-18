-- pgTAP checks for the business-payment browser security boundary.
-- Migrations are applied to the local test database before these assertions.
-- Run with: supabase test db
begin;

select plan(19);

select has_table('public', 'business_payment_transactions',
  'business payment transaction table exists');
select has_table('public', 'business_payment_provider_events',
  'provider event receipt table exists');

select has_trigger('public', 'business_payment_transactions',
  'business_payment_transactions_set_updated_at',
  'transaction updates refresh updated_at');
select has_trigger('public', 'business_payment_transactions',
  'business_payment_transactions_guard_status',
  'transaction status changes use the transition guard');

select ok(
  (select relrowsecurity from pg_class
   where oid = 'public.business_payment_transactions'::regclass),
  'transaction table has row level security enabled'
);
select ok(
  (select relrowsecurity from pg_class
   where oid = 'public.business_payment_provider_events'::regclass),
  'provider event table has row level security enabled'
);

select ok(
  exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'business_payment_transactions'
      and policyname = 'Users can read own business payment transactions'
      and cmd = 'SELECT'
      and 'authenticated' = any(roles)
      and qual ilike '%auth.uid()%'
  ),
  'authenticated transaction reads are constrained by auth.uid()'
);

-- Authenticated users may read their own transaction history, but browser
-- roles must never create or mutate payment state.
select ok(has_table_privilege('authenticated',
  'public.business_payment_transactions', 'SELECT'),
  'authenticated role can select transaction history');
select ok(not has_table_privilege('authenticated',
  'public.business_payment_transactions', 'INSERT'),
  'authenticated role cannot insert transactions');
select ok(not has_table_privilege('authenticated',
  'public.business_payment_transactions', 'UPDATE'),
  'authenticated role cannot update transactions');
select ok(not has_table_privilege('authenticated',
  'public.business_payment_transactions', 'DELETE'),
  'authenticated role cannot delete transactions');

select ok(not has_table_privilege('anon',
  'public.business_payment_transactions', 'SELECT'),
  'anonymous role cannot read transactions');
select ok(not has_table_privilege('anon',
  'public.business_payment_transactions', 'INSERT'),
  'anonymous role cannot insert transactions');
select ok(not has_table_privilege('anon',
  'public.business_payment_transactions', 'UPDATE'),
  'anonymous role cannot update transactions');
select ok(not has_table_privilege('anon',
  'public.business_payment_transactions', 'DELETE'),
  'anonymous role cannot delete transactions');

-- Provider event receipts are server-only; neither browser role gets access.
select ok(not has_table_privilege('authenticated',
  'public.business_payment_provider_events', 'SELECT'),
  'authenticated role cannot read provider event receipts');
select ok(not has_table_privilege('authenticated',
  'public.business_payment_provider_events', 'INSERT'),
  'authenticated role cannot insert provider event receipts');
select ok(not has_table_privilege('anon',
  'public.business_payment_provider_events', 'SELECT'),
  'anonymous role cannot read provider event receipts');
select ok(not has_table_privilege('anon',
  'public.business_payment_provider_events', 'INSERT'),
  'anonymous role cannot insert provider event receipts');

select * from finish();
rollback;
