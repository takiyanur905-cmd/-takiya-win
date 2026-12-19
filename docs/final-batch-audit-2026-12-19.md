# Takiya Win final-batch audit checkpoint

Checked: 2026-12-19
Repository: `takiyanur905-cmd/-takiya-win`
Branch: `main`
Supabase project: `takiya-win` (`kqmntqjskwcoxkhcssat`)

## Verified results

- GitHub Actions application validation **run #824** on commit `0f370c26305aea4d6dfa361ac8f9d710493655ea`: **success**. All 35 named validation steps completed. This includes account/wallet regression, profile update request-generation guard, VIP routing, exact VIP table checks, page/deep-link navigation, provider/feed contracts, payment fail-closed checks, SQL/RPC checks, assets, and HTTP smoke tests.
- GitHub Actions database pgTAP **run #98**: **success**. The clean local Supabase database applied the repository migration chain and all **77/77 assertions passed**.
- The pgTAP path had real failures before the passing run: fresh local migration startup first exposed missing legacy compatibility tables; after those were added, test 50 exposed the missing `payment_requests_user_created_idx`. The repo-only baseline and index were corrected, then run #98 passed. Run #97 is not counted as a pass.
- Application run #823 failed because the root `index.html` and homepage alias file `index` were not byte-identical after the VIP update. The alias was synchronized; run #824 passed. Earlier profile-race test expectations were updated to match the new request-generation guard; run #822 passed.
- The profile save handler now rejects duplicate clicks before changing the active request token, invalidates an older request when the account changes, and only releases the save lock if it still owns the current request generation.
- Live Supabase migration `20261219150909_revoke_legacy_non_idempotent_wallet_rpc` was applied and verified. The legacy non-idempotent overloads `convert_takiya_rewards(bigint)` and `transfer_takiya_cash_demo(uuid,numeric)` no longer allow execution by `PUBLIC`, `anon`, or `authenticated`. The explicit request-key overloads remain available to signed-in users.
- The current Security Advisor count for authenticated-callable SECURITY DEFINER signatures is **5**, down from 7. Do not blanket-revoke the remaining application RPCs.
- The previously uploaded VIP reference screenshots were recovered from the Library and visually checked: `32272.webp`–`32279.webp`. All 30 rows in the VIP Specialist, Weekly Rewards, and Monthly Rewards tables are now transcribed. Tests assert all 15 rows at levels 16–30 in each table (45 exact row checks); the provisional weekly-reward note has been removed.
- The homepage alias `index` is synchronized with `index.html` and the site-structure test checks byte equality.

## VIP reference values verified from screenshots

Weekly Rewards levels 16–30 (cumulative bets / reward):
- 16: 12,880 / 1,288; 17: 15,880 / 1,588; 18: 18,880 / 1,888
- 19: 23,880 / 2,388; 20: 28,880 / 2,888; 21: 33,880 / 3,388
- 22: 38,880 / 3,888; 23: 43,880 / 4,388; 24: 48,880 / 4,888
- 25: 58,880 / 5,888; 26: 68,880 / 6,888; 27: 78,880 / 7,888
- 28: 98,880 / 9,888; 29: 128,880 / 12,888; 30: 188,880 / 18,888

Monthly Rewards levels 16–30 (cumulative bets / reward):
- 16: 28,880 / 2,888; 17: 38,880 / 3,888; 18: 48,880 / 4,888
- 19: 58,880 / 5,888; 20: 68,880 / 6,888; 21: 78,880 / 7,888
- 22: 88,880 / 8,888; 23: 98,880 / 9,888; 24: 108,880 / 10,888
- 25: 128,880 / 12,888; 26: 148,880 / 14,888; 27: 168,880 / 16,888
- 28: 208,880 / 20,888; 29: 288,880 / 28,888; 30: 488,880 / 48,888

VIP Specialist levels 16–30 are also verified by the screenshots and exact-row regression assertions in `tests/vip-section.test.js`.

## Migration reconciliation snapshot

- Live Supabase migration ledger: **22 entries**.
- Repository `supabase/migrations`: **24 SQL files**.
- Version/name comparison: **9 exact matches**, **13 same-name candidates with differing version identifiers**, and **2 repository-only baseline/superseded files**. The four formerly missing live-only SQL bodies were recovered from the live ledger's stored `statements` arrays and committed under their exact live version/name identifiers. Do not replay or rewrite live migration history.
- The repo-only core baseline now includes the six legacy compatibility tables present in the hosted project, with owner-scoped RLS policies. It also includes the existing `payment_requests_user_created_idx` so clean local database tests reproduce the hosted schema before later migrations.
- Live public schema: 14 base tables, all with RLS enabled.

## Current security findings

- Supabase Auth still reports leaked-password protection disabled. This is an Auth configuration setting, not a SQL migration; the owner must check plan eligibility, enable it in Auth settings if available, then rerun the Advisor.
- Five authenticated-callable SECURITY DEFINER RPC signatures remain flagged: request-key reward conversion, wallet initialization, recipient lookup, referral summary, and request-key Cash Demo transfer. Their owner-scoped behavior and pinned search paths must be retained and individually reviewed.
- Two RLS-enabled payment tables have no client policies by design (server-only/default-deny): `business_payment_provider_events` and `business_payment_rate_limits`.
- Nine indexes are reported unused in the current low-traffic Advisor snapshot; retain them until representative workload evidence supports removal.

## Remaining release gates

1. Complete a real-browser manual click-through of every route and remaining page/feature edge case. Automated Node tests and HTTP smoke checks are not a substitute.
2. Full visual/functional parity against the reference website is not certified. The recovered screenshots verify the VIP tables, but the reference host URL is not currently available in the project context.
3. Owner action: check plan eligibility, enable leaked-password protection in Supabase Auth settings, and rerun Security Advisor.
4. JILI is a **game provider**, not a payment gateway. Obtain the official JILI operator/partner API package, authorized account and credentials, game-list/launch/session contracts, wallet callback rules, signature verification details, and sandbox access. Keep game launch and wallet settlement disabled until implemented and tested.
5. Business payment settlement is separate. bKash/Nagad/Rocket merchant API contracts, approved credentials, callback/signature rules, and a reviewed real-money ledger are still required. Do not simulate settlement or credit real balances.
6. Live Sports/Tournament and other external provider feeds still require approved provider URLs/tokens and any required distribution rights.
7. Finish all remaining page/feature audits and regression fixes, then implement **Daily Challenge last**, and rerun application and database suites after the final code changes.
8. Render deployment health has not been rechecked in this pass; the available Render workspace must be confirmed before accessing its service state.

## Safety notes

- Never apply or replay migrations merely to align migration counts.
- Do not invent reference values, provider credentials, API contracts, callback signatures, or settlement events.
- Do not report 100% completion until every release gate is verified with evidence.
