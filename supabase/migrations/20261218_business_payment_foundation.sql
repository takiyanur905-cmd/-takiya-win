-- Takiya Win: secure business-payment transaction foundation.
-- This migration creates bookkeeping only. It does NOT connect a provider,
-- initiate a payment, credit a wallet, or mark a transaction successful.
-- Apply only after reviewing in Supabase SQL Editor.

create table if not exists public.business_payment_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  provider text not null check (provider in ('bkash', 'nagad', 'rocket', 'zinipay')),
  action text not null check (action in ('send_money', 'cash_out', 'payment')),
  status text not null default 'created'
    check (status in ('created', 'pending', 'succeeded', 'failed', 'cancelled', 'refunded')),
  amount numeric(18,2) not null check (amount > 0),
  currency char(3) not null default 'BDT' check (currency = 'BDT'),
  idempotency_key text not null check (length(idempotency_key) between 16 and 128),
  provider_reference text,
  provider_transaction_id text,
  description text not null default '',
  failure_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  verified_at timestamptz,
  constraint business_payment_user_idempotency_unique unique (user_id, idempotency_key)
);

create unique index if not exists business_payment_provider_reference_unique
  on public.business_payment_transactions (provider, provider_reference)
  where provider_reference is not null;

create unique index if not exists business_payment_provider_transaction_unique
  on public.business_payment_transactions (provider, provider_transaction_id)
  where provider_transaction_id is not null;

create index if not exists business_payment_user_created_idx
  on public.business_payment_transactions (user_id, created_at desc);

alter table public.business_payment_transactions enable row level security;

drop policy if exists "Users can read own business payment transactions"
  on public.business_payment_transactions;
create policy "Users can read own business payment transactions"
  on public.business_payment_transactions
  for select to authenticated
  using (auth.uid() = user_id);

-- Browser clients may inspect only their own transaction history.
-- All inserts/status changes must be performed by a trusted server after
-- provider-specific authentication and callback verification.
revoke all on public.business_payment_transactions from public, anon, authenticated;
grant select on public.business_payment_transactions to authenticated;

-- Provider callback receipts prevent the same provider event being processed
-- more than once. Store only sanitized metadata, never credentials or secrets.
create table if not exists public.business_payment_provider_events (
  id bigint generated always as identity primary key,
  provider text not null check (provider in ('bkash', 'nagad', 'rocket', 'zinipay')),
  provider_event_id text not null,
  transaction_id uuid references public.business_payment_transactions(id) on delete restrict,
  event_type text not null,
  signature_verified boolean not null default false,
  processed_at timestamptz,
  received_at timestamptz not null default now(),
  constraint business_payment_provider_event_unique unique (provider, provider_event_id)
);

alter table public.business_payment_provider_events enable row level security;
revoke all on public.business_payment_provider_events from public, anon, authenticated;

-- No authenticated/browser role can create, approve, complete, refund, or alter
-- business payment records. Server-side service credentials are required.
