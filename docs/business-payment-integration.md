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

The backend has narrowly scoped POST routes for creating provider-neutral bookkeeping records and receiving provider webhook receipts. These are not payment initiation or settlement integrations. The record API remains feature-flagged off unless explicitly enabled with server-only Supabase credentials. The three webhook routes remain fail-closed with HTTP 503 until a provider-specific official verifier is implemented and configured. Neither route changes wallet balances or marks transactions successful.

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


## Current verification snapshot

- The provider-neutral payment record API has automated tests for authentication, validation, idempotency, rate limiting, and fail-closed behavior.
- The webhook receipt handler has automated tests for missing verifier, invalid signatures, sanitized receipt storage, duplicate event IDs, oversized payloads, unsupported methods, blank normalized event identifiers, and database receipt-write failures.
- GitHub Actions run `50291137708` passed after the blank event identifier validation fix.
- Backend commit `2d157a02f9d0ed29bca50cdeeb13711fc53c6906` is deployed to Render.
- These checks do not prove any provider integration: no official bKash/Nagad/Rocket adapter is active, no provider credentials are configured, and the hosted Supabase migrations have not been applied.

## Provider onboarding handoff

For each provider, obtain the merchant-issued integration pack through its official merchant onboarding channel. It must include the sandbox and production base URLs, authentication and token lifecycle, create/query/execute/refund contracts as applicable, exact callback raw-body/signature/timestamp rules, event identifiers, retry policy, IP ranges if enforced, and test credentials. Keep the pack in a controlled project document store; never paste credentials into chat or commit them.

Do not implement a generic gateway based on third-party aggregator documentation. The bKash public developer portal is the correct starting point for its merchant onboarding and product-specific API references; Nagad and Rocket contracts should come from their own approved merchant onboarding channels. Each provider adapter must be independently reviewed and tested against its sandbox before production credentials or feature flags are enabled.


## ZiniPay hosted checkout integration (credential-gated)

The repository now includes a server-only ZiniPay invoice flow based on the provider's official API documentation. The public invoice reference labels its API as Sandbox API v1.0, so the live merchant base URL must be confirmed with ZiniPay before production use. The flow is deliberately disabled unless the following Render environment variables are configured:

- `BUSINESS_PAYMENT_ZINIPAY_ENABLED=true`
- `ZINIPAY_API_KEY` (merchant-issued key; never a browser variable)
- `ZINIPAY_API_BASE_URL` (required HTTPS base URL confirmed for the merchant production account; do not assume the documented sandbox endpoint is the live endpoint)
- `TAKIYA_PUBLIC_URL` (the verified HTTPS website origin registered to the ZiniPay brand)
- Existing `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`

Routes:

- `POST /api/zinipay/create`: authenticates the Supabase user, applies the database payment rate limit, creates an owned `zinipay` transaction record, creates a hosted invoice server-to-server, validates the returned checkout host, and transitions the record from `created` to `pending`.
- `POST /api/zinipay/verify`: requires the authenticated owner and invoice reference, verifies status server-to-server, checks invoice ID and exact amount, and only transitions to `succeeded` when ZiniPay reports `COMPLETED` with a transaction reference. Pending/failed results never credit a wallet.

The schema migration expands the provider allowlist to include `zinipay`; it must be applied together with the existing business-payment foundation, update guards, service-role grants, and rate-limit migrations before enabling these routes. The live database currently does not report the business-payment foundation migrations as applied, so this code must remain disabled until the reviewed migration sequence is applied.

No sandbox key or test payment is used. The invoice callback section documents an invoice/status payload but does not define its signature scheme. ZiniPay also documents a separate SMS-payment webhook using `x-zinipay-signature` with HMAC-SHA256; that separate event contract is not assumed to be interchangeable with hosted-invoice callbacks. This integration therefore does not trust callback payloads or browser redirects as proof of payment; the backend calls the invoice verification endpoint before recording success.

This integration does not credit Cash Demo, Reward Points, or any wallet balance. A verified payment is only recorded as a payment transaction; wallet crediting requires a separately reviewed real-money ledger and reconciliation design.

The ZiniPay verification route shares the same database-backed per-user limit (8 create/verify requests per 15-minute window). It rejects excess verification attempts before querying the transaction or calling ZiniPay.
