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

## Server-side record API (provider-neutral, not a payment gateway)

The backend now has `POST /api/business-payment-records`. It:

- requires a Supabase user access token and verifies it through Supabase Auth;
- validates provider/action/BDT amount and a 16–128 character idempotency key;
- uses the server-only service-role key to create a row owned by the authenticated user;
- stores the initial state as `created` only and returns the existing row for a matching idempotent retry;
- rejects reuse of an idempotency key with different payment details;
- never calls bKash, Nagad, or Rocket, never marks a record paid, and never changes either wallet balance.

The route is disabled by default. It returns HTTP 503 unless all of these Render backend environment variables are configured:

- `BUSINESS_PAYMENT_RECORDS_ENABLED=true` (explicit feature flag; leave unset/false until reviewed);
- `SUPABASE_URL`;
- `SUPABASE_ANON_KEY` (server-side only for verifying the user's session);
- `SUPABASE_SERVICE_ROLE_KEY` (server-side secret; never expose to browser code).

Before enabling this route in production, complete rate limiting/abuse controls, request monitoring, deployment environment configuration, and an authorized Supabase migration rollout. The current frontend does not call this endpoint. Do not enable it merely to test a UI.

The new migration `20261221_business_payment_service_role_grants.sql` grants the trusted `service_role` select/insert/update access to the payment bookkeeping tables; browser roles remain unable to write these tables. Apply it only as part of the reviewed migration sequence after a backup.


## Payment-record API abuse protection

The endpoint now consumes an atomic, database-backed per-user rate-limit slot after Supabase Auth verifies the account and before it looks up or inserts a transaction record.

- Limit: 8 requests per authenticated user per 15-minute fixed window.
- The counter is stored in `business_payment_rate_limits`, not process memory, so it survives backend restarts and is shared across backend instances.
- The `consume_business_payment_rate_limit` RPC uses an atomic upsert to serialize concurrent requests for the same user.
- Only the Supabase `service_role` can execute the RPC. Anonymous and authenticated browser roles have no execute grant and no table access.
- A request over the limit receives HTTP 429 and `Retry-After: 900`.
- If the rate-limit RPC is unavailable or returns an unexpected response, the endpoint fails closed with HTTP 503 and does not query or create a payment record.

This is an authenticated-user request limit, not a complete network-edge DDoS defense. Before production activation, also configure Render/WAF edge protections and monitoring appropriate to the deployment. The API feature flag remains disabled by default.


## Provider webhook receipt endpoint (fail-closed foundation)

The backend now routes `POST /api/payment-webhooks/bkash`, `/nagad`, and `/rocket` through a provider-verification adapter interface.

- No provider adapter is configured in production yet. Each route therefore returns HTTP 503 and does not write a receipt until the corresponding official provider documentation and reviewed signature verifier are implemented.
- A configured adapter must verify the signature against the exact raw request bytes and return normalized event metadata only after successful verification.
- The handler rejects failed verification, limits request bodies to 16 KB, and stores only provider, provider event ID, event type, and `signature_verified=true`.
- Duplicate event IDs are handled idempotently by the unique provider/event constraint and PostgREST ignore-duplicates insert.
- This endpoint does not store raw callback payloads, credentials, or payment amounts; it does not link an event to a transaction, change transaction status, or credit a wallet.
- The normalized adapter interface is an internal integration boundary, not a claim about any provider's real header names, signature algorithm, or callback schema.

Before enabling any adapter, obtain the provider's approved merchant webhook specification, implement its exact signature/timestamp/replay checks, and add provider-specific test fixtures. Transaction reconciliation and ledger status changes must be implemented separately and only after authoritative provider-side verification.
