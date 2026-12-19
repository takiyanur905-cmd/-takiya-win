# Takiya Win final-batch audit checkpoint

Checked: 2026-12-19
Repository: `takiyanur905-cmd/-takiya-win`
Branch: `main`
Supabase project: `takiya-win` (`kqmntqjskwcoxkhcssat`)

## Latest verified work

- Application validation run **#813**, commit `659e7611b68f6716fcb96fff1bcf9f5b17b9c53d`: **success**. All named validation steps completed, including the previously stale pgTAP coverage-label check after it was updated to match the hardened wallet RPC assertion.
- Run #812 failed one static CI coverage-label check because the test assertion description had intentionally changed. The workflow's expected label was corrected; run #813 passed. The failure was not represented as a successful test.
- Live Supabase migration `20261219150909_revoke_legacy_non_idempotent_wallet_rpc` was applied and verified. Its matching SQL file is committed at `supabase/migrations/20261219150909_revoke_legacy_non_idempotent_wallet_rpc.sql`.
- The two legacy wallet mutation overloads that generated a new idempotency key per call are no longer executable by `authenticated`, `anon`, or `PUBLIC`:
  - `convert_takiya_rewards(bigint)`
  - `transfer_takiya_cash_demo(uuid, numeric)`
- The browser uses the explicit request-key overloads. Live catalog verification confirms those two idempotent overloads remain executable by `authenticated` and not by `anon`. `ensure_takiya_wallet()`, recipient lookup, and referral summary remain available to signed-in users.
- Supabase Security Advisor now flags **5** authenticated-callable SECURITY DEFINER RPC signatures instead of 7. Do not blanket-revoke the remaining functions; they are application entry points and require individual authorization review.
- The pgTAP assertion in `supabase/tests/business_payment_security.test.sql` was updated to require authenticated execution only for idempotent mutation overloads. GitHub Actions database run **#96** is still running; no pgTAP pass is claimed yet.
- Migration ledger now has **22 live entries**. The new migration is present under the exact live version/name in Git. Do not replay migrations or rewrite history.

## Current security findings

- Supabase Auth still reports leaked-password protection disabled. This is an Auth configuration setting, not a SQL migration; the owner must check plan eligibility, enable it in Auth settings if available, then rerun the Advisor.
- Five authenticated-callable SECURITY DEFINER wallet/referral RPC signatures remain flagged: the request-key conversion and transfer RPCs, wallet initialization, recipient lookup, and referral summary. Each must retain its intended owner-scoped behavior and pinned search path.
- Two RLS-enabled payment tables have no client policies by design (server-only/default-deny). Do not add broad client policies merely to clear informational lints.
- Nine indexes are reported unused in the current low-traffic advisor snapshot; retain them until representative workload evidence supports removal.

## Remaining release gates

1. Complete real-browser manual click-through of every route and remaining page/feature edge cases. Automated Node tests and HTTP smoke checks are not a substitute.
2. Retry supplied reference-website visual and functional comparison when the reference host is accessible. The exact reference URL is not available in the current project context; do not claim parity while it is unavailable.
3. Verify VIP weekly reward values for levels 16–30 against the original user-supplied screenshots. Prior chat notes mention examples (L25 58,880 / 5,888; L28 98,880 / 9,888; L30 188,880 / 18,888), but the original screenshot files/source URL are not currently retrievable here; keep the values explicitly provisional until rechecked.
4. Owner action: check plan eligibility and enable leaked-password protection in Supabase Auth settings, then rerun Security Advisor and record the result.
5. JILI is a **game provider**, not a payment gateway. Its public catalog does not provide the operator API contract. Obtain the official JILI operator/partner API package, authorized account and credentials, game-list/launch/session contracts, wallet callback rules, signature verification details, and sandbox access. Keep launch and wallet settlement disabled until the real contract is implemented and tested.
6. Business payment settlement is a separate integration. Do not simulate provider success or credit balances; keep it disabled until the actual provider contracts, approved merchant access, webhook verification, and reviewed real-money ledger are ready.
7. Finish all remaining page/feature audits and regression fixes, then implement **Daily Challenge last**, and rerun application and database suites after the final code changes.

## Safety notes

- Never apply or replay migrations just to align migration counts.
- Do not invent reference reward values, provider credentials, API contracts, callback signatures, or settlement events.
- Do not report 100% completion until every release gate is verified with evidence.
