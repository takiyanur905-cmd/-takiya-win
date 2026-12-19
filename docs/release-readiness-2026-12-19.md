# Takiya Win release-readiness snapshot

Checked: 2026-12-19
Branch: `main`
Repository: `takiyanur905-cmd/-takiya-win`

## Verified in this pass

- GitHub Actions application validation run [50475139596](https://github.com/takiyanur905-cmd/-takiya-win/actions/runs/50475139596) completed successfully.
- All 35 named validation steps completed, including syntax checks, game flows, provider catalog, VIP routing, multilingual behavior, mobile navigation, page/deep-link navigation, support offline behavior, feed API contracts, payment fail-closed boundaries, Supabase RPC/SQL contracts, asset/link checks, and HTTP server smoke checks.
- The invalid-language fallback regression test is included in commit `4f54e3e0534324d9dbcd201fca2ccb45e3f354f5`.
- Render service `takiya-win-backend` reports the deployment for that commit as `live` (deploy `dep-dcj5igk9v7es73cb8vag`).
- The live Supabase migration history currently returns 21 entries, ending with `20261219053222 wallet_request_idempotency`.
- A read-only catalog query confirms the seven wallet/referral RPC signatures flagged by Security Advisor are SECURITY DEFINER with pinned `search_path=pg_catalog, public, auth, pg_temp`; their execute grants are limited to `authenticated` and `postgres`, with no `anon` grant. Authenticated execution is part of the current wallet/referral application contract, so do not blanket-revoke it.

## Remaining release gates

1. **Reference comparison:** visual and functional parity against the supplied reference website is not certified; the reference host was unavailable in the prior audit. Recheck when reachable. Preserve all current Takiya Win and reference-derived sections; do not silently remove features.
2. **VIP weekly rewards:** levels 16–30 are present but explicitly marked provisional pending source verification. Do not treat those values as verified without the original reference material.
3. **Supabase Auth security:** Security Advisor still reports leaked-password protection disabled. This is an Auth Dashboard configuration item, not a SQL migration. The project owner must check plan eligibility, enable it if available, and rerun Security Advisor.
4. **Migration artifact reconciliation:** live history has 21 entries, while repository migrations include candidate counterparts with differing version names and four live-only entries. Recover exact SQL or reconstruct from catalog evidence and tests; do not replay DDL, rewrite migration history, or change production schema merely to equalize counts.
5. **Payment provider:** no official bKash/Nagad/Rocket merchant integration or credentials are configured. Provider payment actions must remain disabled; webhook routes remain fail-closed. Do not simulate settlement or credit real balances. The existing wallet is demo-only.
6. **Browser verification:** automated Node/CI checks are green, but a full real-browser manual click-through of every route has not been completed in this pass.
7. **Final feature order:** complete remaining page/feature audits and regression first. Implement Daily Challenge last, as directed, then rerun application and database suites.

## Security Advisor interpretation

The current warning scan reports:
- Leaked-password protection disabled (owner action).
- Seven authenticated-callable SECURITY DEFINER wallet/referral RPC signatures (review individually; these are intentional app entry points with auth-scoped behavior and pinned search paths).
- Two RLS-enabled, policy-free payment tables (`business_payment_provider_events` and `business_payment_rate_limits`), intentionally server-only/default-deny.
- Nine currently unused indexes; retain until representative workload evidence supports removal.

Do not add broad client policies to clear informational RLS warnings, do not blanket-revoke wallet RPC grants, and do not drop indexes solely from an early/low-traffic advisor snapshot.

## Status language

“CI passed” means the automated workflow completed successfully. It does not mean the reference host was inspected, every page was manually exercised in a browser, external providers were connected, or all owner-configured security gates were cleared.


## Latest superseding verification snapshot (2026-12-19)

This section supersedes earlier counts and pending-test statements above.

### Automated verification
- Application validation run **#824** on commit `0f370c26305aea4d6dfa361ac8f9d710493655ea`: **success**, all 35 named steps.
- Supabase database pgTAP run **#98**: **success**, all **77/77 assertions**.
- Earlier failures were recorded and corrected: the local database baseline was missing legacy compatibility tables and the payment-request owner index; app run #823 found the homepage alias out of sync. Those corrections are now covered by the passing runs above.

### Features and source verification
- The profile save flow now uses a request-generation guard to prevent stale account responses and duplicate clicks from interfering with a newer save.
- The uploaded VIP screenshots `32272.webp`–`32279.webp` were recovered from the Library. VIP Specialist, Weekly Rewards, and Monthly Rewards values for levels 1–30 are transcribed; 45 exact checks cover levels 16–30 across the three tables. Weekly values are no longer provisional.
- Wallet legacy mutation overloads without caller-supplied idempotency keys have had authenticated/anonymous execution revoked in the live project. The request-key versions remain available to the signed-in app.

### Migration and database snapshot
- Live migration history: **22** entries; repository migration directory: **24** SQL files.
- Comparison: 9 exact version/name matches, 13 same-name candidates with differing versions, and 2 repository-only baseline/superseded files. Four formerly missing live SQL bodies have been recovered from the migration ledger. Preserve the live history; do not replay DDL to align counts.
- All 14 live public base tables have RLS enabled.
- Security Advisor currently reports leaked-password protection disabled, 5 authenticated-callable SECURITY DEFINER signatures, 2 RLS-enabled server-only tables with no client policies, and 9 low-traffic unused-index notices.

### Release gates still open
1. Real-browser manual click-through of every route and feature edge case.
2. Full reference-site visual/functional comparison; VIP screenshots are verified, but the reference host URL is not currently available.
3. Owner must enable leaked-password protection if plan-eligible and rerun Security Advisor.
4. Obtain official JILI operator integration documentation, authorized credentials, callback/signature contract, and sandbox access. JILI remains a game-provider integration, not a payment gateway.
5. Obtain approved bKash/Nagad/Rocket merchant API contracts and credentials; payment settlement remains disabled and no demo success/real balance credit is fabricated.
6. Obtain approved live sports/tournament provider URLs/tokens and rights.
7. Complete remaining features and regression first; implement Daily Challenge last.
8. Confirm the intended Render workspace before performing a production deployment-health audit.

**Status remains below 100% until all release gates above have evidence-backed completion.**
