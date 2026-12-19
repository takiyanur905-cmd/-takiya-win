-- pgTAP checks for business-payment security and status behavior.
-- Migrations are applied to the local test database before these assertions.
-- Run with: supabase test db
begin;

select plan(77);

select has_table('public', 'business_payment_transactions',
  'business payment transaction table exists');

select ok(
  not exists (
    select 1 from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
  ),
  'every public base table enables row level security'
);
select ok(
  (select count(*) = 6 from pg_class c
   join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r'
     and c.relname = any(array[
       'demo_coin_transactions','demo_wallets','payment_requests',
       'real_money_transactions','real_wallets','wallet_profiles'
     ]))
  and (select bool_and(c.relrowsecurity) from pg_class c
       join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind = 'r'
         and c.relname = any(array[
           'demo_coin_transactions','demo_wallets','payment_requests',
           'real_money_transactions','real_wallets','wallet_profiles'
         ])),
  'legacy wallet and payment compatibility tables exist with RLS in fresh database baseline'
);

select diag(
  'Wallet/referral function search paths: ' ||
  coalesce((
    select string_agg(
      p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')=' ||
      coalesce(array_to_string(p.proconfig, ','), 'NULL'),
      '; ' order by p.proname, pg_get_function_identity_arguments(p.oid)
    )
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.prosecdef
      and p.proname in (
        'ensure_takiya_wallet',
        'convert_takiya_rewards',
        'find_takiya_wallet_recipient',
        'transfer_takiya_cash_demo',
        'capture_takiya_referral_on_signup',
        'get_takiya_referrals'
      )
  ), 'no matching functions')
);
select ok(
  (select pg_catalog.bool_and(
    p.proconfig @> array['search_path=pg_catalog, public, auth, pg_temp']
  )
   from pg_proc p
   join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.prosecdef
     and p.proname in (
       'ensure_takiya_wallet',
       'convert_takiya_rewards',
       'find_takiya_wallet_recipient',
       'transfer_takiya_cash_demo',
       'capture_takiya_referral_on_signup',
       'get_takiya_referrals'
     )
  ),
  'wallet and referral SECURITY DEFINER functions pin a hardened search_path'
);
select ok(
  not exists (
    select 1 from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
      and has_table_privilege('anon', c.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
  ),
  'anonymous role has no table-level privileges on public tables'
);
select has_table('public', 'business_payment_provider_events',
  'provider event receipt table exists');

select has_table('public', 'business_payment_rate_limits',
  'durable payment rate-limit table exists');
select has_function('public', 'consume_business_payment_rate_limit',
  array['uuid', 'integer', 'integer'],
  'atomic rate-limit RPC exists');
select ok(has_function_privilege('service_role',
  'public.consume_business_payment_rate_limit(uuid, integer, integer)', 'EXECUTE'),
  'trusted server role can consume rate-limit slots');
select ok(not has_function_privilege('authenticated',
  'public.consume_business_payment_rate_limit(uuid, integer, integer)', 'EXECUTE'),
  'authenticated browser role cannot call rate-limit RPC');
select ok(not has_function_privilege('anon',
  'public.consume_business_payment_rate_limit(uuid, integer, integer)', 'EXECUTE'),
  'anonymous browser role cannot call rate-limit RPC');

select ok(
  (select relrowsecurity from pg_class
   where oid = 'public.business_payment_rate_limits'::regclass),
  'payment rate-limit table has row level security enabled'
);
select ok(not has_table_privilege('authenticated',
  'public.business_payment_rate_limits', 'SELECT'),
  'authenticated browser role cannot read rate-limit counters');
select ok(not has_table_privilege('authenticated',
  'public.business_payment_rate_limits', 'INSERT'),
  'authenticated browser role cannot insert rate-limit counters');
select ok(not has_table_privilege('anon',
  'public.business_payment_rate_limits', 'SELECT'),
  'anonymous browser role cannot read rate-limit counters');
select ok(not has_table_privilege('service_role',
  'public.business_payment_rate_limits', 'INSERT'),
  'trusted server role cannot directly insert rate-limit counters');
select ok(
  exists (select 1 from pg_constraint
          where conrelid = 'public.business_payment_transactions'::regclass
            and conname = 'business_payment_user_idempotency_unique'
            and contype = 'u'),
  'payment records enforce per-user idempotency keys');
select ok(
  exists (select 1 from pg_constraint
          where conrelid = 'public.business_payment_provider_events'::regclass
            and conname = 'business_payment_provider_event_unique'
            and contype = 'u'),
  'provider receipts enforce unique provider event identifiers');

select has_trigger('public', 'business_payment_transactions',
  'business_payment_transactions_set_updated_at',
  'transaction updates refresh updated_at');
select has_trigger('public', 'business_payment_transactions',
  'business_payment_transactions_guard_status',
  'transaction updates use the status and verification guard');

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

select ok(has_table_privilege('service_role',
  'public.business_payment_transactions', 'SELECT'),
  'trusted server role can read business payment transactions');
select ok(has_table_privilege('service_role',
  'public.business_payment_transactions', 'INSERT'),
  'trusted server role can create business payment records');
select ok(has_table_privilege('service_role',
  'public.business_payment_provider_events', 'INSERT'),
  'trusted server role can store provider event receipts');

-- Referral attribution is created only by the auth signup trigger.
select has_table('public', 'takiya_referrals',
  'referral attribution table exists');
select ok(
  (select relrowsecurity from pg_class
   where oid = 'public.takiya_referrals'::regclass),
  'referral attribution has row level security enabled'
);
select has_trigger('auth', 'users', 'on_takiya_auth_user_created_referral',
  'new auth users receive one-time referral attribution');
select ok(not has_table_privilege('authenticated',
  'public.takiya_referrals', 'INSERT'),
  'authenticated users cannot forge referral rows');
select ok(not has_table_privilege('authenticated',
  'public.takiya_referrals', 'UPDATE'),
  'authenticated users cannot rewrite referral attribution');
select ok(not has_table_privilege('anon',
  'public.takiya_referrals', 'SELECT'),
  'anonymous users cannot read referral attribution');
select ok(has_function_privilege('authenticated',
  'public.get_takiya_referrals()', 'EXECUTE'),
  'authenticated users can read their own referral summary through RPC');
select ok(not has_function_privilege('anon',
  'public.get_takiya_referrals()', 'EXECUTE'),
  'anonymous users cannot call the referral summary RPC');
select ok(
  pg_get_functiondef('public.get_takiya_referrals()'::regprocedure) ilike '%r.referrer_id = auth.uid()%'
  and pg_get_functiondef('public.get_takiya_referrals()'::regprocedure) ilike '%email_confirmed_at%'
  and pg_get_functiondef('public.get_takiya_referrals()'::regprocedure) ilike '%phone_confirmed_at%',
  'referral summary is owner-scoped and lists only verified signups'
);


-- Wallet and payment query indexes cover both ownership foreign keys and recent-history ordering.
select ok(to_regclass('public.wallet_transactions_sender_created_idx') is not null,
  'wallet history sender index exists');
select ok(to_regclass('public.wallet_transactions_recipient_created_idx') is not null,
  'wallet history recipient index exists');
select ok(
  to_regclass('public.payment_requests') is null
    or to_regclass('public.payment_requests_user_created_idx') is not null,
  'payment request owner index exists whenever the optional table is present'
);
select ok(not exists (select 1 from pg_policies
  where schemaname = 'public' and tablename = 'game_scores'
    and policyname = 'Users insert own scores'),
  'duplicate legacy game score insert policy is removed');
select ok(not exists (select 1 from pg_policies
  where schemaname = 'public' and tablename = 'demo_coin_transactions'
    and policyname = 'read own demo transactions'),
  'duplicate legacy demo coin read policy is removed');
select ok(
  exists (select 1 from pg_policies
    where schemaname = 'public' and tablename = 'game_scores'
      and policyname = 'Users can read own demo scores'
      and cmd = 'SELECT'
      and 'authenticated' = any(roles)
      and qual ilike '%auth.uid()%'
      and qual ilike '%user_id%'
      and qual ilike '%is_anonymous%')
  and not exists (select 1 from pg_policies
    where schemaname = 'public' and tablename = 'game_scores'
      and ( 'public' = any(roles) or 'anon' = any(roles))),
  'authenticated game score history remains owner-only after the policy repair');

select ok((select qual ilike '%SELECT auth.uid%'
  from pg_policies where schemaname = 'public'
    and tablename = 'wallet_transactions'
    and policyname = 'Users can read own wallet transactions'),
  'wallet history policy uses statement-level auth identity evaluation');

select ok((select relrowsecurity from pg_class
  where oid = 'public.wallet_balances'::regclass),
  'wallet balances enforce row level security');
select ok((select relrowsecurity from pg_class
  where oid = 'public.wallet_transactions'::regclass),
  'wallet transactions enforce row level security');
select ok((select qual ilike '%SELECT auth.uid%' and qual ilike '%user_id%'
  from pg_policies where schemaname = 'public'
    and tablename = 'wallet_balances'
    and policyname = 'Users can read own wallet balance'),
  'wallet balance reads are restricted to the signed-in owner');
select ok((select qual ilike '%SELECT auth.uid%' and qual ilike '%sender_id%'
    and qual ilike '%recipient_id%'
  from pg_policies where schemaname = 'public'
    and tablename = 'wallet_transactions'
    and policyname = 'Users can read own wallet transactions'),
  'wallet history reads are restricted to sender or recipient');
select ok(
  has_table_privilege('authenticated', 'public.wallet_balances', 'SELECT')
  and not has_table_privilege('authenticated', 'public.wallet_balances', 'INSERT')
  and not has_table_privilege('authenticated', 'public.wallet_balances', 'UPDATE')
  and not has_table_privilege('authenticated', 'public.wallet_balances', 'DELETE')
  and has_table_privilege('authenticated', 'public.wallet_transactions', 'SELECT')
  and not has_table_privilege('authenticated', 'public.wallet_transactions', 'INSERT')
  and not has_table_privilege('authenticated', 'public.wallet_transactions', 'UPDATE')
  and not has_table_privilege('authenticated', 'public.wallet_transactions', 'DELETE')
  and not has_table_privilege('anon', 'public.wallet_balances', 'SELECT')
  and not has_table_privilege('anon', 'public.wallet_transactions', 'SELECT'),
  'wallet tables expose read-only owner-scoped access to authenticated users');
select ok(
  has_function_privilege('authenticated', 'public.ensure_takiya_wallet()', 'EXECUTE')
  and has_function_privilege('authenticated', 'public.find_takiya_wallet_recipient(text)', 'EXECUTE')
  and has_function_privilege('authenticated', 'public.get_takiya_referrals()', 'EXECUTE')
  and has_function_privilege('authenticated', 'public.convert_takiya_rewards(bigint, uuid)', 'EXECUTE')
  and has_function_privilege('authenticated', 'public.transfer_takiya_cash_demo(uuid, numeric, uuid)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.convert_takiya_rewards(bigint)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.transfer_takiya_cash_demo(uuid, numeric)', 'EXECUTE'),
  'authenticated users can call owner-scoped wallet APIs and idempotent mutations, but not legacy non-idempotent overloads');
select ok(
  not has_function_privilege('anon', 'public.ensure_takiya_wallet()', 'EXECUTE')
  and not has_function_privilege('anon', 'public.convert_takiya_rewards(bigint)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.find_takiya_wallet_recipient(text)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.transfer_takiya_cash_demo(uuid, numeric)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.get_takiya_referrals()', 'EXECUTE'),
  'anonymous users cannot call wallet or referral RPCs');
select ok(
  (select bool_and(
      pg_get_functiondef(p.oid) ilike '%auth.uid()%'
      or (p.proname = 'convert_takiya_rewards'
          and pg_get_function_identity_arguments(p.oid) = 'p_points bigint'
          and pg_get_functiondef(p.oid) ilike '%convert_takiya_rewards(p_points, gen_random_uuid())%')
      or (p.proname = 'transfer_takiya_cash_demo'
          and pg_get_function_identity_arguments(p.oid) = 'p_recipient_id uuid, p_amount numeric'
          and pg_get_functiondef(p.oid) ilike '%transfer_takiya_cash_demo(p_recipient_id, p_amount, gen_random_uuid())%')
    )
   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.proname in ('ensure_takiya_wallet', 'convert_takiya_rewards',
       'find_takiya_wallet_recipient', 'transfer_takiya_cash_demo', 'get_takiya_referrals')),
  'every wallet and referral RPC enforces auth.uid() directly or delegates to an auth.uid()-checked idempotent RPC');

select ok(
  exists (select 1 from information_schema.columns
    where table_schema='public' and table_name='wallet_transactions' and column_name='request_key'),
  'wallet transaction ledger stores request keys');
select ok(
  exists (select 1 from pg_indexes
    where schemaname='public' and indexname='wallet_transactions_sender_request_key_uidx'),
  'wallet request keys have a unique sender-scoped index');
select ok(
  has_function_privilege('authenticated', 'public.convert_takiya_rewards(bigint, uuid)', 'EXECUTE')
  and has_function_privilege('authenticated', 'public.transfer_takiya_cash_demo(uuid, numeric, uuid)', 'EXECUTE'),
  'authenticated users can call idempotent wallet mutation RPCs');
select ok(
  not has_function_privilege('anon', 'public.convert_takiya_rewards(bigint, uuid)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.transfer_takiya_cash_demo(uuid, numeric, uuid)', 'EXECUTE'),
  'anonymous users cannot call idempotent wallet mutation RPCs');
select ok(
  (select pg_get_functiondef(p.oid) ilike '%pg_advisory_xact_lock%'
   from pg_proc p join pg_namespace n on n.oid=p.pronamespace
   where n.nspname='public' and p.proname='convert_takiya_rewards'
     and pg_get_function_identity_arguments(p.oid)='p_points bigint, p_request_key uuid')
  and
  (select pg_get_functiondef(p.oid) ilike '%pg_advisory_xact_lock%'
   from pg_proc p join pg_namespace n on n.oid=p.pronamespace
   where n.nspname='public' and p.proname='transfer_takiya_cash_demo'
     and pg_get_function_identity_arguments(p.oid)='p_recipient_id uuid, p_amount numeric, p_request_key uuid'),
  'wallet mutation RPCs serialize duplicate request keys');

-- Isolated fixtures exercise the database triggers, not only their existence.
create temporary table payment_test_users (
  scenario text primary key,
  user_id uuid not null default gen_random_uuid(),
  transaction_id uuid
) on commit drop;

insert into payment_test_users (scenario) values
  ('created_to_pending'),
  ('created_to_succeeded'),
  ('pending_without_verified_at'),
  ('pending_to_succeeded'),
  ('succeeded_to_refunded'),
  ('failed_to_pending'),
  ('verified_at_immutable');

insert into auth.users (id, aud, role, email)
select user_id, 'authenticated', 'authenticated',
       scenario || '-' || user_id::text || '@example.invalid'
from payment_test_users;

insert into public.business_payment_transactions
  (user_id, provider, action, amount, idempotency_key, status, verified_at)
select user_id, 'bkash', 'payment', 10.00,
       'test-key-' || user_id::text,
       case when scenario in ('pending_without_verified_at', 'pending_to_succeeded') then 'pending'
            when scenario = 'failed_to_pending' then 'failed'
            when scenario in ('succeeded_to_refunded', 'verified_at_immutable') then 'succeeded'
            else 'created' end,
       case when scenario in ('succeeded_to_refunded', 'verified_at_immutable') then now()
            else null end
from payment_test_users;

update payment_test_users p
set transaction_id = t.id
from public.business_payment_transactions t
where t.user_id = p.user_id;

select is(
  (select pg_catalog.bool_and(public.consume_business_payment_rate_limit(
    (select user_id from payment_test_users where scenario = 'created_to_pending'),
    8, 900
  )) from pg_catalog.generate_series(1, 8)),
  true,
  'first eight requests in a window are allowed'
);
select is(
  public.consume_business_payment_rate_limit(
    (select user_id from payment_test_users where scenario = 'created_to_pending'),
    8, 900
  ),
  false,
  'ninth request in the same window is rejected'
);

select lives_ok(
  format('update public.business_payment_transactions set status = ''pending'', updated_at = ''2000-01-01'' where id = %L',
    (select transaction_id from payment_test_users where scenario = 'created_to_pending')),
  'created can move to pending and refresh updated_at'
);

select throws_ok(
  format('update public.business_payment_transactions set status = ''succeeded'' where id = %L',
    (select transaction_id from payment_test_users where scenario = 'created_to_succeeded')),
  '23514',
  'Invalid business payment status transition: created -> succeeded',
  'created cannot skip directly to succeeded'
);

select throws_ok(
  format('update public.business_payment_transactions set status = ''succeeded'' where id = %L',
    (select transaction_id from payment_test_users where scenario = 'pending_without_verified_at')),
  '23514',
  'Verified timestamp is required for successful or refunded transactions',
  'pending cannot succeed without verified_at'
);

select lives_ok(
  format('update public.business_payment_transactions set status = ''succeeded'', verified_at = now() where id = %L',
    (select transaction_id from payment_test_users where scenario = 'pending_to_succeeded')),
  'pending can move to succeeded when verified_at is set'
);

select lives_ok(
  format('update public.business_payment_transactions set status = ''refunded'' where id = %L',
    (select transaction_id from payment_test_users where scenario = 'succeeded_to_refunded')),
  'succeeded can move to refunded while retaining verification'
);

select throws_ok(
  format('update public.business_payment_transactions set status = ''pending'' where id = %L',
    (select transaction_id from payment_test_users where scenario = 'failed_to_pending')),
  '23514',
  'Invalid business payment status transition: failed -> pending',
  'failed is terminal and cannot return to pending'
);

select ok(
  (select updated_at > '2000-01-01'::timestamptz
   from public.business_payment_transactions
   where id = (select transaction_id from payment_test_users where scenario = 'created_to_pending')),
  'updated_at is refreshed by the database trigger'
);

select throws_ok(
  format('update public.business_payment_transactions set verified_at = null where id = %L',
    (select transaction_id from payment_test_users where scenario = 'verified_at_immutable')),
  '23514',
  'Verified timestamp is required for successful or refunded transactions',
  'settled transactions cannot have verified_at cleared'
);

select * from finish();
rollback;
