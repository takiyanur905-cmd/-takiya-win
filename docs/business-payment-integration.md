# Business payment foundation: safe rollout notes

## Current scope

The migration `supabase/migrations/20261218_business_payment_foundation.sql` creates bookkeeping tables only:

- `business_payment_transactions` stores a user's bKash, Nagad, or Rocket business-payment transaction record.
- `business_payment_provider_events` stores deduplicated provider event identifiers and whether a signature was verified.
- Authenticated browser users can read only their own transaction rows.
- Browser roles cannot insert, update, approve, complete, or refund payment records.

This migration does not call a payment provider, accept a payment, create a real cash balance, or credit/debit any wallet.

## Before applying in Supabase

1. Confirm the Supabase project is the intended Takiya Win production project.
2. Take/verify a current database backup or restore point.
3. Review the migration in the Supabase SQL Editor.
4. Confirm the existing `auth.users` table is the expected Supabase Auth table.
5. Review the `ON DELETE RESTRICT` retention behavior: a user account with payment records cannot be deleted until a deliberate retention/deletion policy is implemented.
6. Apply the migration only after an authorized project owner approves it.
7. Verify both tables exist, RLS is enabled, the transaction SELECT policy scopes rows to `auth.uid()`, and browser roles have no write grants.

Do not run the migration automatically from application startup.

## Required before provider integration

Obtain the official merchant/API documentation and approved merchant access for each provider actually being integrated. Do not infer endpoints, request fields, callback headers, signature algorithms, or status-query rules.

For each provider, implementation must document and test:

- server-to-server authentication and credential rotation;
- request signing and callback signature verification;
- provider-side transaction status verification (not trusting browser redirects);
- idempotent initiation and callback processing;
- amount, currency, merchant account, and transaction-reference matching;
- replay protection, duplicate events, timeouts, retries, and reconciliation;
- refund/cancellation behavior and audit logging.

Never put merchant secrets in browser JavaScript, Git, logs, or chat. Configure secrets only in the server's protected environment.

## Wallet boundary

The existing `cash_demo` and Reward Points are demo/game balances, not real money. Do not credit them from a provider callback. A real Cash Balance and its ledger require a separately reviewed accounting design, authorization rules, reconciliation process, and explicit product decision.

## Current backend limitation

The current `server.js` serves static pages and health/config checks and allows only GET/HEAD. No payment initiation or webhook route exists. Keep that boundary until the official provider contracts are available and reviewed.
