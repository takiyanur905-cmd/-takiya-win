# Supabase live migration reconciliation

Checked against the live Supabase project on 2026-12-19. This document records observed state; it does not apply or rewrite migrations.

## Live migration history

The live project initially reported eight entries; after this batch's verified anonymous-score-read fix, it reports nine migration-history entries:

| Live version | Live name | Repository counterpart / observed outcome |
|---|---|---|
| 20261218121252 | quick_challenge_game_type | Repository file `20261223_quick_challenge_game_type.sql` has a different version. Live `game_scores.game_type` exists and its check constraint allows `quick_challenge` plus the current supported game types. |
| 20261218150325 | wallet_referral_demo_foundation | Exact repository filename/version match. Wallet and referral tables/functions are present. |
| 20261218165018 | restrict_wallet_and_trigger_function_execution | Exact repository filename/version match. |
| 20261218165317 | remove_legacy_public_profile_and_score_policies | Similar-purpose repository file: `20261218171000_remove_legacy_public_profile_and_score_policies.sql`; version differs. Final score access is governed by the later private-score policy. |
| 20261218183836 | wallet_query_indexes | Repository file `20261224000000_wallet_query_indexes.sql` has a different version. Both sender/recipient wallet-history indexes are present live. |
| 20261218183849 | optimize_rls_policy_evaluation | Repository file `20261225000000_optimize_rls_policy_evaluation.sql` has a different version. |
| 20261218183916 | remove_redundant_game_score_read_policy | Repository file `20261226000000_remove_redundant_game_score_read_policy.sql` has a different version. This cleanup was superseded by the private owner-read policy below. |
| 20261219034802 | enforce_private_game_score_reads | Repository file `20261228000000_enforce_private_game_score_reads.sql` has a different version. Live score SELECT is owner-scoped to `authenticated`; public/anon SELECT was revoked. |
| 20261219040041 | exclude_anonymous_game_score_reads | Repository file `20261229000000_exclude_anonymous_game_score_reads.sql`. Added in this batch; live SELECT now also requires the JWT `is_anonymous` claim to be false. |

## Verified live schema

- 11 public base tables were found; all 11 have RLS enabled.
- `game_scores.game_type` exists and its live CHECK constraint includes `quick_challenge`.
- `game_scores` has authenticated owner-scoped SELECT and INSERT policies. Both exclude anonymous Auth users using the JWT `is_anonymous` claim. The SELECT restriction was applied live as migration `20261219040041` and verified in `pg_policies`.
- `wallet_transactions_sender_created_idx` and `wallet_transactions_recipient_created_idx` are present.
- No `business_payment_*` tables are present. Older payment-related tables such as `payment_requests` and `real_money_transactions` are separate legacy objects and were not modified.

## Not recorded as live migrations

- `20261218000000_core_profiles_scores.sql`: no matching version in live migration history, although `profiles` and `game_scores` already exist. The live tables may predate the current migration chain; do not replay a create-table migration against them without a reviewed baseline.
- `20261218_business_payment_foundation.sql`
- `20261219_business_payment_update_guards.sql`
- `20261220_business_payment_verified_at_guard.sql`
- `20261221_business_payment_service_role_grants.sql`
- `20261222_business_payment_rate_limits.sql`

The business-payment migrations remain pending. Their tables are absent, and no merchant/provider API is connected. Do not apply them merely to make the migration counts match.

The repository also contains `20261227000000_restore_own_game_score_read_policy.sql`, whose final intended owner-read state is included by the later live private-score migration. It has no separate matching live history entry.

## Reconciliation decision

The repository now has 16 migration files while the live history has 9 entries. Several files have equivalent or superseding outcomes but different version identifiers; this is migration-history drift, not proof that every missing file should be applied. No bulk replay, history-table edits, destructive schema changes, or payment migration was performed. Before future migrations, compare exact SQL effects against the live catalog and create a reviewed baseline/repair plan rather than renaming applied history records.

## Additional catalog comparison (2026-12-19)

A read-only column-level comparison against the repository's base migration found these differences:

- Live `profiles` has `id`, `username`, `created_at`, and `phone`; it does not have the migration's `updated_at` column. The live `username` column is nullable while the repository base migration declares it NOT NULL.
- One existing `profiles` row currently has a NULL `username`. A direct NOT NULL alteration would fail unless that row is repaired under an explicitly reviewed display-name policy. No row was changed.
- Live `game_scores.user_id` is nullable while the base migration declares it NOT NULL. Current data has no NULL `user_id` rows.
- Current live `game_scores` data has no score outside the repository migration's 0–100000 range, and no NULL `username` or `game_type` values.
- Live `game_scores.id` is an ALWAYS identity column, whereas the repository base migration says GENERATED BY DEFAULT. Do not change identity mode without checking sequence/insert behavior and app expectations.

These are schema drift findings, not a recommendation to replay the base migration. The migration uses CREATE TABLE IF NOT EXISTS, which will not reconcile columns or constraints on pre-existing tables. A dedicated, additive repair migration would need to preserve the NULL username row, define a safe backfill value with product-owner approval, add the missing timestamp column if required by the app, and verify identity/constraint behavior before deployment.

The repository currently contains 17 SQL migration files (including the anonymous table-privilege hardening migration). The prior count of 16 in this document is superseded by this current inventory.

## Security Advisor discrepancy follow-up (2026-12-19)

A fresh read-only query of `pg_policies` shows the live `Users can read own demo scores` SELECT predicate as:

```sql
((SELECT auth.uid()) = user_id)
AND ((SELECT ((auth.jwt() ->> 'is_anonymous')::boolean)) IS FALSE)
```

Both auth function calls are inside scalar subqueries, matching the documented initplan pattern and the repository migration's intended expression. However, the latest Supabase Security Advisor response still reports `auth_rls_initplan` for this policy. Treat this as an unresolved advisor/catalog discrepancy (possibly stale lint state), not as a cleared warning. Do not weaken or remove the anonymous-user guard to silence the warning. Recheck after the advisor refreshes and retain the owner-only plus non-anonymous policy semantics.

The same advisor response still reports five authenticated-callable SECURITY DEFINER functions and disabled leaked-password protection. Their function grants and Auth configuration remain separate review items; no changes were made in this batch.


## Anonymous table privilege hardening status (2026-12-19)

The repository contains `20261230000000_revoke_anon_public_table_privileges.sql`, which revokes all table privileges from `anon` on existing `public` tables and changes the `postgres` role's default table privileges so future public tables do not inherit grants for `anon`. It deliberately leaves `authenticated` and `service_role` grants unchanged. This migration has passed repository validation and the Supabase database test suite, but it has **not** been applied to the live project.

A fresh read-only catalog query confirms the live project still has excessive table-level privileges for `anon` on these eight tables:

| Live table | Current `anon` table privileges |
|---|---|
| `demo_coin_transactions` | TRUNCATE, REFERENCES, TRIGGER, MAINTAIN |
| `demo_wallets` | TRUNCATE, REFERENCES, TRIGGER, MAINTAIN |
| `game_scores` | INSERT, UPDATE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN |
| `payment_requests` | TRUNCATE, REFERENCES, TRIGGER, MAINTAIN |
| `profiles` | TRUNCATE, REFERENCES, TRIGGER, MAINTAIN |
| `real_money_transactions` | TRUNCATE, REFERENCES, TRIGGER, MAINTAIN |
| `real_wallets` | TRUNCATE, REFERENCES, TRIGGER, MAINTAIN |
| `wallet_profiles` | TRUNCATE, REFERENCES, TRIGGER, MAINTAIN |

RLS does not replace table-level privilege revocation for operations such as TRUNCATE, REFERENCES, TRIGGER, and MAINTAIN. The migration's default-privilege change covers `postgres`; the hosted `supabase_admin` default-privilege entry remains a separate platform-permission limitation and was not changed. Do not report this issue as remediated until the migration is reviewed, safely applied to live, and the resulting ACLs are queried again.


## SECURITY DEFINER function and Auth configuration review (2026-12-19)

A read-only catalog inspection reviewed the five functions still listed by Security Advisor as callable by `authenticated`:

| Function | Intended operation observed in live definition | Live execution grants |
|---|---|---|
| `convert_takiya_rewards(bigint)` | Converts the caller's own Reward Points to Cash Demo at the documented 10:1 rate and writes a wallet ledger row. | `anon`: no; `authenticated`: yes |
| `ensure_takiya_wallet()` | Creates/returns the caller's own demo wallet row. | `anon`: no; `authenticated`: yes |
| `find_takiya_wallet_recipient(text)` | Finds a recipient by exact email or sufficiently long phone digits; excludes the caller and limits returned fields to user ID and display name. | `anon`: no; `authenticated`: yes |
| `get_takiya_referrals()` | Returns the authenticated caller's referral display names and join dates, excluding unverified accounts and limiting results to 100. | `anon`: no; `authenticated`: yes |
| `transfer_takiya_cash_demo(uuid,numeric)` | Transfers demo-only cash between the caller and another account with input checks, stable row-lock ordering, balance guard, and ledger insert. | `anon`: no; `authenticated`: yes |

All five definitions are `SECURITY DEFINER` and pin `search_path`. Four explicitly reject a null `auth.uid()`; the referral-list SQL function scopes rows directly to `auth.uid()`. These observations support that the functions are intentionally callable by signed-in users, but do not by themselves constitute a full security approval. Keep the five Advisor warnings visible for owner review; do not blanket-revoke authenticated execution because the wallet UI calls these RPCs. Reassess each function's exposure, input validation, data-minimization and product need individually before changing grants.

The same Security Advisor check reports Supabase Auth leaked-password protection as disabled. This is an Auth configuration item, not a SQL migration. It remains unresolved; enable it through the authorized Supabase Auth settings workflow and then re-run the Advisor rather than claiming it is fixed by database SQL.

## Superseding live snapshot (2026-12-19, after Wallet idempotency work)

This section supersedes earlier migration counts and statements above where they conflict with the later live catalog inspection.

### Current live migration history (21 entries)

`20261218121252 quick_challenge_game_type`,
`20261218150325 wallet_referral_demo_foundation`,
`20261218165018 restrict_wallet_and_trigger_function_execution`,
`20261218165317 remove_legacy_public_profile_and_score_policies`,
`20261218183836 wallet_query_indexes`,
`20261218183849 optimize_rls_policy_evaluation`,
`20261218183916 remove_redundant_game_score_read_policy`,
`20261219034802 enforce_private_game_score_reads`,
`20261219040041 exclude_anonymous_game_score_reads`,
`20261219052031 revoke_anon_public_table_privileges`,
`20261219052126 business_payment_foundation`,
`20261219052130 business_payment_update_guards`,
`20261219052133 business_payment_verified_at_guard`,
`20261219052136 business_payment_service_role_grants`,
`20261219052140 business_payment_rate_limits`,
`20261219052211 harden_browser_table_privileges_and_payment_reads`,
`20261219052227 normalize_game_score_auth_rls_expression`,
`20261219052351 reconcile_core_profile_and_score_constraints`,
`20261219052736 harden_security_definer_search_paths`,
`20261219053106 restore_authenticated_wallet_read_access`,
`20261219053222 wallet_request_idempotency`.

### Current repository migration inventory

The repository currently has 18 SQL migration files. Several live migrations were applied directly through the Supabase project and do not yet have matching repository migration files or matching version identifiers. The live history and repository folder are therefore not fully reconciled. Do not change the live migration history table or replay already-applied DDL just to make counts match. The missing migration-file reconciliation remains a release task and needs reviewed, immutable migration artifacts for each live-only change.

The old `20261219053200_wallet_request_idempotency.sql` duplicate was removed from the repository. The canonical migration file is now `20261219053222_wallet_request_idempotency.sql`, matching the live migration version.

### Wallet idempotency and setup parity

The live database has `wallet_transactions.request_key`, a partial unique index on `(sender_id, request_key)`, and authenticated RPC overloads for reward conversion and Cash Demo transfer that accept a stable UUID request key. The browser client sends and retains request keys for retries. Repeating the same operation/key is handled idempotently; reusing a key for a different operation payload is rejected.

The canonical `supabase/setup.sql` was updated after the original wallet schema to apply the same idempotency column/index and RPC definitions for fresh/manual setup. The standalone migration remains the deployment artifact. The root `setup.sql` is explicitly legacy/minimal and must not be treated as the production schema.

### Latest automated verification state at this snapshot

- GitHub JavaScript/application validation on commit `39d1e06dc4af1b5ff039c49798b07383a001cbbf` completed successfully.
- The database pgTAP run on earlier commits failed assertion 58 because the assertion expected compatibility wrappers themselves to contain `auth.uid()`, although they delegate to overloads that enforce `auth.uid()`. The assertion was corrected to verify the wrappers delegate to the authenticated overloads. A new CI run was started for that correction; its final result must be checked before release.
- A new full application validation run was also started after the test correction and setup parity update; its final result must be checked before release.

### Remaining security/configuration review

The current Security Advisor still reports authenticated-callable SECURITY DEFINER wallet/referral RPCs and disabled leaked-password protection. The authenticated RPCs are intentional app entry points and must not be blanket-revoked; review their individual authorization, input checks, grants, and data scope. Leaked-password protection is an Auth Dashboard configuration item and remains pending until enabled and rechecked. No real payment provider is connected; do not simulate settlement or credit a real wallet.

## Verification refresh (2026-12-19, after 73-assertion CI completion)

This section supersedes the pending CI statements in the earlier snapshot above.

- Database workflow run `50449876516` (pgTAP) completed with **success**. All 73 planned assertions ran successfully, including the five wallet request-key/idempotency assertions.
- Application validation workflow run `50449887526` completed with **success** on commit `8fc3501492ee69fb42294bbec7f9770ce308148e`.
- A separate fresh-setup database workflow run `50449745964` also completed with **success**.
- The live Supabase migration history was re-read and still contains 21 entries, ending with `20261219053222 wallet_request_idempotency`.

### Current Security Advisor interpretation

The latest warning scan reports seven authenticated-callable SECURITY DEFINER function signatures, rather than the five base functions listed in the earlier review: the two legacy compatibility wrappers (`convert_takiya_rewards(bigint)` and `transfer_takiya_cash_demo(uuid,numeric)`) plus their request-key overloads, and `ensure_takiya_wallet()`, `find_takiya_wallet_recipient(text)`, and `get_takiya_referrals()`.

A fresh definition inspection confirms:
- Both legacy wrappers delegate to the corresponding request-key overloads with a newly generated UUID.
- Both request-key overloads reject a null `auth.uid()`, validate inputs, serialize duplicate requests with a transaction-scoped advisory lock, and scope ledger lookup/mutation to the authenticated sender.
- `ensure_takiya_wallet()` rejects a null `auth.uid()` and returns only that caller's wallet.
- `find_takiya_wallet_recipient(text)` rejects unauthenticated calls, excludes the caller, and returns only the matching recipient ID and display name.
- `get_takiya_referrals()` scopes rows to `auth.uid()` and returns a limited, verified referral list.
- All seven signatures pin `search_path`; anon execution remains revoked while authenticated execution is required by the current application RPC flow.

These seven linter warnings are therefore intentional authenticated RPC exposure requiring ongoing review, not proof that the functions are unauthenticated. Do not revoke authenticated execution without replacing the app's required RPC behavior and re-running the full test suite.

Leaked-password protection remains disabled according to the current Auth Advisor result. It requires an authorized Auth configuration change in the Supabase Dashboard; it is not safely fixable through a database migration. It remains an explicit release blocker until enabled and rechecked.

### Release items still open

- Reconcile live-only migration artifacts with immutable repository migration files. Do not rewrite live migration history or replay equivalent DDL.
- Complete Reference UI comparison. The reference host was not accessible during this work session, so visual parity is not claimed.
- Enable leaked-password protection through the Auth settings UI and rerun the Advisor.
- Review and complete any remaining application-level feature gaps and final regression. Daily Challenge remains scheduled last per product direction.
- No real payment provider is connected; do not mark payments settled or credit real balances until provider verification is implemented.

## Live catalog security snapshot (2026-12-19, latest read-only verification)

A fresh catalog query after the latest CI run reports:
- 14 public base tables; all 14 have RLS enabled.
- No anon table-level SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, or MAINTAIN privilege was found on any public base table.
- All 16 live SECURITY DEFINER functions have a pinned search_path.
- The wallet request-key column and sender-scoped unique index are present.
- Authenticated execution is granted for both request-key wallet RPC overloads; anonymous execution is not.
- The business-payment transaction, provider-event, and rate-limit tables are RLS-enabled. The provider-event and rate-limit tables have no client-facing policies (default deny); the transaction table exposes only its authenticated owner-read policy. All three currently contain zero rows.
- No real provider integration or payment settlement has been configured. These tables are a guarded foundation only.

This catalog snapshot is read-only and does not clear the separate Auth leaked-password-protection warning. That setting remains a manual Supabase Auth configuration task.


## Fresh audit continuation (2026-12-19, current connected state)

This section supersedes prior repository/live migration counts above.

### Migration inventory and exact-version comparison

A fresh comparison found **19 SQL files** in `supabase/migrations` and **21 entries** in the live Supabase migration history.

Only four repository files have an exact version match in live history:
- `20261218150325_wallet_referral_demo_foundation.sql`
- `20261218165018_restrict_wallet_and_trigger_function_execution.sql`
- `20261219052736_harden_security_definer_search_paths.sql`
- `20261219053222_wallet_request_idempotency.sql`

The other 15 repository files do not have an exact live version match. The other 17 live history entries do not have an exact-version repository file. This count is an exact identifier comparison only: several entries have a similar-purpose counterpart with a different version, while some live changes were applied directly and have no preserved repository artifact. It is **not** a direction to replay 17 migrations or rename history entries.

The live-only identifiers requiring source/artifact recovery or a documented semantic mapping are:
- `20261218121252 quick_challenge_game_type`
- `20261218165317 remove_legacy_public_profile_and_score_policies`
- `20261218183836 wallet_query_indexes`
- `20261218183849 optimize_rls_policy_evaluation`
- `20261218183916 remove_redundant_game_score_read_policy`
- `20261219034802 enforce_private_game_score_reads`
- `20261219040041 exclude_anonymous_game_score_reads`
- `20261219052031 revoke_anon_public_table_privileges`
- `20261219052126 business_payment_foundation`
- `20261219052130 business_payment_update_guards`
- `20261219052133 business_payment_verified_at_guard`
- `20261219052136 business_payment_service_role_grants`
- `20261219052140 business_payment_rate_limits`
- `20261219052211 harden_browser_table_privileges_and_payment_reads`
- `20261219052227 normalize_game_score_auth_rls_expression`
- `20261219052351 reconcile_core_profile_and_score_constraints`
- `20261219053106 restore_authenticated_wallet_read_access`

**Safe disposition:** preserve the live history unchanged; compare each live effect against the current catalog and repository SQL; recover exact applied SQL where possible; add immutable, clearly marked historical artifacts only after source verification. Do not run these historical migrations against production simply to close the filename/version gap.

### Fresh Security Advisor and performance scan

A new Advisor scan returned:
- Seven authenticated-callable `SECURITY DEFINER` wallet/referral RPC signatures. The current application requires these entry points; previous catalog review found owner checks, pinned `search_path`, and no `anon` execute grants. Do not blanket-revoke authenticated execution. Continue function-by-function review and preserve the wallet RPC regression tests.
- Leaked-password protection is still disabled. This is an Auth configuration item and remains an owner action in the Supabase Dashboard; it cannot safely be marked fixed by SQL.
- Two RLS-enabled, policy-free tables: `business_payment_provider_events` and `business_payment_rate_limits`. These are intentionally server-only/default-deny tables; no client policy should be added just to silence the informational lint.
- Nine indexes are reported unused. Given the low/early traffic profile and their intended query paths, retain them pending workload evidence; do not drop indexes based only on a zero-use advisor snapshot.

The current automated verification remains green on the latest observed main-branch run: GitHub application validation run `50450923706` succeeded, and the database pgTAP run `50450838512` succeeded. The current pgTAP file declares 76 assertions. These results validate the tested commit/workflows, not visual reference parity or the manual Auth setting.

### Next release gates

1. Recover and reconcile live migration artifacts without replaying production DDL.
2. Complete reference-page visual/functional comparison when the reference host is reachable.
3. Have the project owner enable leaked-password protection in Supabase Auth and rerun the Security Advisor.
4. Finish remaining app feature work; implement Daily Challenge last as directed.
5. Run the full application and database suites again after the final feature change.


### Semantic counterpart triage (names only; SQL equivalence not yet certified)

The following pairs are candidate counterparts based on the migration names and the verified final-state notes above. A name match is not proof that the SQL bodies are identical; do not use this table as permission to replay either side.

| Live migration | Candidate repository file | Disposition |
|---|---|---|
| `quick_challenge_game_type` | `20261223_quick_challenge_game_type.sql` | Candidate counterpart; live game_type CHECK already includes quick_challenge. |
| `remove_legacy_public_profile_and_score_policies` | `20261218171000_remove_legacy_public_profile_and_score_policies.sql` | Candidate counterpart; version differs. |
| `wallet_query_indexes` | `20261224000000_wallet_query_indexes.sql` | Candidate counterpart; both wallet-history indexes exist live. |
| `optimize_rls_policy_evaluation` | `20261225000000_optimize_rls_policy_evaluation.sql` | Candidate counterpart; verify exact policy expressions before declaring parity. |
| `remove_redundant_game_score_read_policy` | `20261226000000_remove_redundant_game_score_read_policy.sql` | Candidate cleanup; later private-score policy supersedes its final state. |
| `enforce_private_game_score_reads` | `20261228000000_enforce_private_game_score_reads.sql` | Candidate counterpart; owner-only authenticated reads verified live. |
| `exclude_anonymous_game_score_reads` | `20261229000000_exclude_anonymous_game_score_reads.sql` | Candidate counterpart; anonymous JWT exclusion verified live. |
| `revoke_anon_public_table_privileges` | `20261230000000_revoke_anon_public_table_privileges.sql` | Candidate counterpart; live ACLs show no anon table privileges, but compare default privileges too. |
| `business_payment_foundation` | `20261218_business_payment_foundation.sql` | Candidate counterpart; compare all table constraints, grants and policies. |
| `business_payment_update_guards` | `20261219_business_payment_update_guards.sql` | Candidate counterpart; compare trigger definitions and transition rules. |
| `business_payment_verified_at_guard` | `20261220_business_payment_verified_at_guard.sql` | Candidate counterpart; compare exact trigger body and grants. |
| `business_payment_service_role_grants` | `20261221_business_payment_service_role_grants.sql` | Candidate counterpart; compare exact ACLs. |
| `business_payment_rate_limits` | `20261222_business_payment_rate_limits.sql` | Candidate counterpart; compare function body, grants, table and index. |

Four live entries have no dedicated same-purpose repository migration identified in this name-level pass:
- `harden_browser_table_privileges_and_payment_reads`
- `normalize_game_score_auth_rls_expression`
- `reconcile_core_profile_and_score_constraints`
- `restore_authenticated_wallet_read_access`

These four need source recovery or a reviewed reconstruction from the live catalog plus application contract tests. In particular, do not change wallet grants or profile constraints based only on the migration name. The repository-only `20261227000000_restore_own_game_score_read_policy.sql` is not a live-history entry; its intended owner-read state is already represented by the later live private-score policy.

The repository-only base migration `20261218000000_core_profiles_scores.sql` also has no exact live-history entry. The live tables predate or were created outside the current recorded chain; do not replay the base CREATE TABLE statements against production.

This triage narrows the investigation but does not close migration reconciliation. The remaining release requirement is source-level verification and a reproducible clean-database migration test, not equal file/history counts.


## Superseding core profile/score column verification (2026-12-19)

A fresh live `information_schema.columns` query and data-count check supersede the earlier catalog-drift notes above:

- `public.profiles.username` is now `NOT NULL`.
- `public.profiles.updated_at` now exists, is `NOT NULL`, and defaults to `now()`.
- `public.game_scores.user_id` is now `NOT NULL`.
- `public.game_scores.id` is an identity column using `GENERATED BY DEFAULT`.
- Current null counts are zero for `profiles.username`, `game_scores.user_id`, `game_scores.username`, and `game_scores.game_type`.

This confirms the intended final catalog outcome associated with live history entry `20261219052351 reconcile_core_profile_and_score_constraints`; it does **not** recover the exact original migration source. The previous section's statements that these column differences remain present are superseded by this latest live snapshot. Keep source-artifact recovery open, but do not rerun the constraint migration or rewrite existing data: the target constraints and null checks already pass.


## Browser-role ACL and RLS policy snapshot (2026-12-19)

A fresh read-only catalog inspection confirms the final state relevant to the live-only browser privilege/payment-read and wallet-read migrations:

- No `anon` table grants are present on public tables in `information_schema.role_table_grants`.
- `authenticated` has only SELECT on the wallet/demo/legacy real-wallet tables and `business_payment_transactions`; it has no browser write grants on payment transactions or provider event receipts.
- `authenticated` has SELECT/INSERT/UPDATE table grants on `profiles` and `game_scores`, but row access remains constrained by RLS. `game_scores` exposes only owner-scoped SELECT and INSERT policies; `profiles` exposes owner-scoped SELECT/INSERT/UPDATE policies.
- `wallet_balances` exposes only owner-scoped SELECT. `wallet_transactions` exposes only sender/recipient-scoped SELECT. Both exclude anonymous Auth users.
- `business_payment_transactions` exposes only owner-scoped authenticated SELECT, excluding anonymous Auth users. The trusted `service_role` has INSERT/SELECT/UPDATE.
- `business_payment_provider_events` and `business_payment_rate_limits` have RLS enabled and no client-facing policies; no authenticated or anon table grants are present. Provider event rows are server-only.
- The game-score SELECT policy requires the JWT `is_anonymous` claim to be exactly false; its INSERT policy rejects an explicit true claim. Profile and wallet policies reject anonymous users and scope rows to `auth.uid()`.

This validates the current browser-role boundary and the final effects expected from the live-only privilege/wallet-read migrations. It still does not recover their exact historical SQL text. Preserve the current grants and policy semantics; do not add broad client policies to clear informational RLS lints.


### Leaked-password protection owner action (documentation checked 2026-12-19)

Supabase's current Password Security documentation says leaked-password protection is available on **Pro plan and above** and is configured in the project's Auth settings. The current live Advisor still reports it disabled. The project API response does not expose the billing plan, so plan eligibility has not been verified.

Owner action: check the Supabase project plan, open the project's Auth password-security settings, enable leaked-password protection if eligible, save, then rerun Security Advisor. If the project is below Pro, the feature requires a plan upgrade. This is not a SQL migration and must not be marked fixed until the live Advisor clears the warning.

Reference: https://supabase.com/docs/guides/auth/password-security


## Latest regression verification (2026-12-19, commit 8618441f220d671a210a4d5e121ee06bf5645561)

The latest main-branch GitHub Actions runs have now both completed successfully:

- Application validation run `50460249208`: **success**. All 35 named validation steps completed, including JavaScript syntax, currency preference, local-only daily rewards, game flows, provider catalog, VIP routing, offline support state, announcement empty-state behavior, verified feed API contracts, payment security boundaries, SQL/RPC contracts, navigation/assets, and HTTP smoke checks.
- Supabase database pgTAP run `50460249196`: **success**. The clean local Supabase stack applied the repository migrations and all **76 database assertions passed** (`Files=1, Tests=76, Result: PASS`).

These are automated repository/clean-database checks. They do not establish production deployment health, external provider connectivity, visual parity with the unavailable reference host, or completion of the remaining owner-configured Auth security setting. The current Security Advisor warning scan still reports leaked-password protection disabled and seven authenticated-callable SECURITY DEFINER RPC signatures; preserve the intentional authenticated wallet/referral RPC contract pending individual review.

The Render production health/deployment check remains pending workspace confirmation. No production deploy was initiated by this verification.


## Fresh catalog reconciliation pass (2026-12-19, read-only)

A fresh live history read still returns **21 migration entries**. The repository inventory contains **19 SQL migration files**. Exact version comparison yields four exact matches and 17 live history versions without exact-named repository files; 15 repository files do not have an exact live version. This is identifier drift, not evidence that migrations should be replayed.

The following read-only catalog evidence was collected from the live project in this pass:

- Core constraints present: `game_scores_game_type_check` includes `quick_challenge`; score range is 0–100000; `profiles.username` has a unique constraint; wallet ledger amount, asset, and transaction-type checks are present.
- Wallet request idempotency is present as partial unique index `wallet_transactions_sender_request_key_uidx` on `(sender_id, request_key)`, only where request_key is non-null.
- Wallet history indexes exist for both sender and recipient ordered by `created_at DESC`.
- Payment transaction constraints enforce positive amounts, BDT currency, provider allow-list (bKash/Nagad/Rocket), action allow-list, status allow-list, idempotency-key length, unique per-user idempotency, and auth.users ownership.
- Payment provider reference and provider transaction identifiers each have partial unique indexes; the per-user created-time index is present.
- Live browser RLS policies remain owner-scoped for profiles, scores, wallet balances, wallet ledger, and business payment transactions. Score SELECT requires authenticated, non-anonymous owner identity. Provider-event and rate-limit tables remain server-only/default-deny with no client policy.
- Payment transaction status and updated-at triggers are present.

This evidence verifies selected **final-state effects**, but it does not recover the original SQL text for the 17 live-only migration versions. Exact semantic equivalence with each candidate repository file remains unproven unless the migration body and live catalog effect are compared line-by-line. Keep the migration history immutable and do not execute historical DDL to make counts equal.

### Reconciliation disposition

1. Exact-version matches remain the four files listed in the previous section.
2. Candidate pairs remain name-level candidates only; no pair is promoted to “exact SQL match” based solely on the catalog.
3. The four live-only changes without dedicated repository migration artifacts still need source recovery or a reviewed reconstruction: browser table privilege/payment-read hardening, game-score auth RLS expression normalization, core profile/score constraint reconciliation, and authenticated wallet read restoration.
4. Repository-only business-payment files have live final-state counterparts, but compare trigger bodies, function bodies, grants, and default privileges before treating the file as the immutable source of the applied migration.
5. No production DDL, migration repair, history-table edit, or data mutation was performed in this pass.

The 19-file/21-entry counts and the evidence above supersede older counts in this document. Earlier historical sections are retained for audit context; where their counts differ, use this latest section.


### Function and trigger source comparison (2026-12-19, read-only)

A follow-up live catalog inspection compared the deployed PL/pgSQL bodies and trigger definitions with repository migration sources:

- public.guard_business_payment_status_transition() matches the final replacement body in 20261220_business_payment_verified_at_guard.sql: it enforces the allowed state transitions and checks verified_at on every row update whenever the resulting status is succeeded or refunded. The live trigger is the later BEFORE UPDATE form, not the earlier status-column-only trigger in 20261219_business_payment_update_guards.sql.
- public.set_business_payment_updated_at() matches the body in 20261219_business_payment_update_guards.sql, including the empty search path; the live updated-at trigger is present.
- public.consume_business_payment_rate_limit(uuid, integer, integer) matches the function body in 20261222_business_payment_rate_limits.sql, including bounded parameters, atomic upsert/window reset, and the per-window request counter. The live function is SECURITY DEFINER with an empty search path.
- Live wallet history, wallet request-idempotency, and payment transaction indexes match the intended definitions in their corresponding repository migrations. The live payment transaction SELECT policy is authenticated-owner scoped and rejects anonymous Auth users; the wallet ledger SELECT policy is sender/recipient scoped and rejects anonymous Auth users. Provider-event and rate-limit tables have no client-facing policies.

This advances these three function/trigger sources from name-level candidates to body-level matches after normalizing PostgreSQL deparser formatting. It does not establish that every live-only history row has been recovered, nor does it prove all grants/default privileges for every historical change. No production DDL, migration replay, history-table edit, or data mutation was performed.


### Business-payment grants and trigger audit (2026-12-19, read-only)

Live information_schema and pg_catalog ACL inspection confirms the deployed privilege boundary for the business-payment tables:

- business_payment_transactions: authenticated has SELECT only; service_role has SELECT, INSERT, UPDATE; anon has no table grants.
- business_payment_provider_events: service_role has SELECT, INSERT, UPDATE; anon and authenticated have no table grants.
- business_payment_rate_limits: no direct service_role, authenticated, or anon table grants were returned; the server workflow accesses rate limiting through the SECURITY DEFINER consume_business_payment_rate_limit function.
- consume_business_payment_rate_limit EXECUTE is granted to service_role and postgres only; guard_business_payment_status_transition and set_business_payment_updated_at are executable by postgres only in the inspected ACL. No PUBLIC, anon, or authenticated execute grant was returned for these functions.
- Both deployed business_payment_transactions BEFORE UPDATE triggers are present: status-transition guard and updated-at setter.

These live ACLs align with the intended server-only event/rate-limit boundary and the 20261221 service-role grants migration. The authenticated SELECT on the transaction table is additionally constrained by the owner-scoped, non-anonymous RLS policy already recorded above. This is catalog evidence only; no grants, policies, functions, triggers, or production data were changed.

### Public-schema table grants and default-ACL reconciliation (2026-12-19, read-only)

A fresh live catalog check of `information_schema.role_table_grants` and `pg_default_acl` compared the deployed state with `20261230000000_revoke_anon_public_table_privileges.sql`:

- No direct `anon` table grants were returned for current public-schema tables. The current authenticated grants are limited to 2 tables with INSERT, 10 with SELECT, and 2 with UPDATE; the exact table-by-table policies remain the controlling row-level boundary.
- The `postgres` default table ACL has no `anon` grant, consistent with the repository migration's `ALTER DEFAULT PRIVILEGES FOR ROLE postgres ... REVOKE ALL ... FROM anon`.
- The hosted `supabase_admin` default table ACL still includes broad privileges for `anon` and `authenticated` (and other managed roles). This is explicitly outside the migration's scope: its SQL comment says hosted `supabase_admin` defaults are managed separately and are not altered by the local migration runner.
- Therefore the migration's current-table revoke effect and postgres-owned future-table default are evidenced, but it does **not** establish a universal no-anon-default guarantee for objects created under `supabase_admin`. Treat that managed-role default as a documented residual risk/operational follow-up, not as a reason to alter hosted defaults from this reconciliation pass.

Read-only catalog inspection only; no grants, default privileges, policies, migrations, or data were changed.

### Unresolved migration source recovery attempt (2026-12-19)

The repository migration directory and its Git commit history were rechecked against the four previously identified live-only changes:

1. browser table privilege/payment-read hardening;
2. game-score authenticated RLS expression normalization;
3. core profile/score constraint reconciliation;
4. authenticated wallet read restoration.

The current migration directory contains 19 SQL files, and the path-specific Git history contains the migration-related commits visible in this repository. That history provides useful context for several existing migrations (core profile/score foundation, legacy policy removal, RLS optimization, private score-read restoration, and anonymous privilege revocation), but it does not provide a uniquely identifiable, complete original SQL source for each of the four live-only changes above. In particular, a commit message or matching final catalog state is not sufficient evidence to reconstruct an exact applied migration body.

Disposition: **source recovery remains unresolved** for those four items. Do not create synthetic historical migration files, invent timestamps/version identifiers, or replay reconstructed SQL against production. Recovery requires an authoritative original SQL artifact (for example, the original deployment/migration source or a verified backup); only then can its body and catalog effects be compared and recorded. No production changes were made during this source-recovery attempt.


## Combined feature and live migration reconciliation pass (2026-12-19, read-only)

### Page-feature test coverage

A new structural regression test was added to `tests/site-structure.test.js`. It extracts top-level panel sections from the homepage's `main` region and verifies that every distinct `data-open-page` navigation target resolves to exactly one top-level panel. This supplements the existing in-page-link, duplicate-ID, asset-allowlist, navigation-flow, VIP, support-widget, account/wallet, tournament-feed, and mobile-navigation tests. The test is included in the existing homepage/site-structure validation workflow.

### Fresh live migration and schema snapshot

A fresh read-only Supabase check on 2026-12-19 confirms:

- Live migration history contains **21 entries**. The four live-only migration records are explicitly named and versioned:
  - `20261219052211 harden_browser_table_privileges_and_payment_reads`
  - `20261219052227 normalize_game_score_auth_rls_expression`
  - `20261219052351 reconcile_core_profile_and_score_constraints`
  - `20261219053106 restore_authenticated_wallet_read_access`
- The current repository still has 19 SQL migration files, with four exact version matches. The four live-only records still have no corresponding original SQL files in the repository; their original SQL source text is **not recovered**.
- All **14** current public base tables have RLS enabled.
- No direct `anon` table grants were returned by `information_schema.role_table_grants`.
- `profiles.username` is now NOT NULL and has a unique constraint; `profiles.updated_at` exists and is NOT NULL.
- `game_scores.user_id` is now NOT NULL. The score range and supported game-type CHECK constraints remain present.
- The final owner-scoped policies are present for profiles, game scores, demo wallets/coins, wallet balances, wallet ledger, referrals, legacy payment requests, real-wallet records, and business-payment transactions. The game-score SELECT policy requires authenticated, non-anonymous owner identity. Wallet balance and wallet-history reads are owner/sender/recipient scoped. Provider-event and rate-limit tables have no client-facing policies.
- The business-payment provider-event and rate-limit tables remain RLS-enabled and server-only by policy/grant boundary.

### Reconciliation disposition

The live catalog now confirms the final intended effects of the four live-only migration records listed above, including browser privilege/payment-read hardening, normalized game-score auth policy expression, core profile/score constraint reconciliation, and authenticated wallet read restoration. This is **final-state verification**, not recovery of the original SQL bodies. Preserve the 21-entry live history as-is; do not fabricate migration files, rewrite migration history, replay historical DDL, or mutate production data to force repository/live counts to match.

The existing hosted `supabase_admin` default-ACL caveat and Auth leaked-password protection owner action remain separate follow-ups. No production DDL, grants, policies, migration-history changes, or data mutations were performed during this pass.


### Migration-source provenance check (2026-12-19, Git path history)

A fresh GitHub commit-history query for `supabase/migrations` was compared with the four live-only version identifiers. The live versions are timestamped `20261219052211`, `20261219052227`, `20261219052351`, and `20261219053106`. The repository's migration-path history contains no corresponding source-file commit at those version times; the first migration-path commits visible later that morning concern wallet idempotency (05:32 UTC) and subsequent security hardening. The history includes related later core-schema, policy, RLS, and anonymous-privilege work, but none is an authoritative exact-body source for all four live records.

This narrows provenance: the current repository Git history does not contain a recoverable dedicated migration artifact for those four live versions. It does not rule out an external deployment bundle, an operator's local checkout, CI artifact, database backup, or another repository. Continue recovery from those authoritative sources if available; do not synthesize SQL or edit the production migration ledger.


### External public-source search (2026-12-19)

The four exact live version identifiers were also searched as public web/GitHub-indexed strings, alongside the repository name and Supabase migration context. No indexed public source or alternate copy containing those exact migration bodies was located. The repository's branch listing exposed only `main`; no second repository branch containing an alternate migration history was identified in that check. This is a bounded search result, not proof that no external copy exists: private forks, unindexed repositories, local operator workspaces, deployment bundles, CI artifacts, and database backups remain possible authoritative sources. No body was reconstructed from live catalog state.


### Direct migration-ledger recheck (2026-12-19, read-only)

A fresh direct query of `supabase_migrations.schema_migrations` returned 21 rows. It independently reconfirmed the four live-only version/name pairs that still lack exact original SQL bodies in the repository:

- `20261219052211` — `harden_browser_table_privileges_and_payment_reads`
- `20261219052227` — `normalize_game_score_auth_rls_expression`
- `20261219052351` — `reconcile_core_profile_and_score_constraints`
- `20261219053106` — `restore_authenticated_wallet_read_access`

The same ledger includes the five business-payment migration versions (20261219052126 through 20261219052140), the anonymous table-privilege revocation (20261219052031), and the later security-definer/search-path and wallet-idempotency entries. This confirms the current live ledger count and names, but the ledger stores migration identifiers rather than the original SQL body; it is not a source-recovery artifact.

A further exact-name GitHub code-index search for all four live-only migration names returned no indexed matches. The repository's migration source remains unrecovered. No production DDL, migration-history edits, replay, grants, policies, or data changes were performed.


### Original migration SQL recovered from the Supabase ledger (2026-12-19)

The earlier unresolved-source disposition is superseded for the four live-only entries below. A direct read-only query of `supabase_migrations.schema_migrations.statements` returned the stored SQL statement arrays for all four exact version/name pairs. The migration ledger also returned `rollback = NULL` for each row; no rollback body was available.

The exact stored statement bodies were restored as repository files using the original live version identifiers and names:

- `supabase/migrations/20261219052211_harden_browser_table_privileges_and_payment_reads.sql`
- `supabase/migrations/20261219052227_normalize_game_score_auth_rls_expression.sql`
- `supabase/migrations/20261219052351_reconcile_core_profile_and_score_constraints.sql`
- `supabase/migrations/20261219053106_restore_authenticated_wallet_read_access.sql`

These files were copied from the ledger's stored `statements` values, not reconstructed from the current catalog. This is authoritative source recovery from the live migration ledger. The repository inventory is now 23 SQL migration files; the four formerly missing live-only entries now have exact-version source counterparts. Earlier statements that these four SQL bodies remain unrecovered are superseded by this section.

Safety disposition: the four files were restored to Git only. They were **not** executed, replayed, or applied to Supabase; the live migration history and schema were not changed. Because the ledger supplied no rollback arrays, no rollback scripts were invented. Review the restored source and verify repository/CI migration validation before treating the source-recovery task as closed.


## Superseding snapshot after wallet RPC hardening and clean-database parity (2026-12-19)

This section supersedes prior migration-count, pgTAP-status, and wallet RPC-grant statements above where they conflict.

### Current inventory
- Live migration ledger: **22 entries**.
- Repository migration directory: **24 SQL files**.
- Comparison: **9 exact version/name matches**, **13 same-name candidates with differing version identifiers**, and **2 repository-only files** (the core local baseline and superseded own-score-read-policy migration). The four formerly missing live-only SQL bodies remain restored from the live ledger's stored `statements` arrays under exact live identifiers. Do not edit live history or replay migrations to align counts.

### Wallet RPC hardening
The live migration `20261219150909_revoke_legacy_non_idempotent_wallet_rpc` is applied and verified. Execution of the two overloads that generate a new request key per call is revoked from `PUBLIC`, `anon`, and `authenticated`:
- `public.convert_takiya_rewards(bigint)`
- `public.transfer_takiya_cash_demo(uuid,numeric)`

The explicit request-key overloads remain executable by `authenticated` and not `anon`. The current Advisor reports five authenticated-callable SECURITY DEFINER signatures, down from seven. Do not blanket-revoke the remaining app RPCs.

### Clean local database baseline and pgTAP
The repository-only `20261218000000_core_profiles_scores.sql` baseline now creates the six hosted legacy compatibility tables needed by later migrations:
`demo_coin_transactions`, `demo_wallets`, `payment_requests`, `real_money_transactions`, `real_wallets`, and `wallet_profiles`. It enables owner-scoped RLS policies and creates the existing `payment_requests_user_created_idx`. This is a local/fresh-database baseline repair; it does not add a new live migration-history entry or alter hosted data.

Database workflow run **#98** completed with **success**. All **77/77 pgTAP assertions passed** on the clean local Supabase database. Run #97 exposed the missing owner index after the baseline-table issue was fixed; the index was added before the successful run. The failed run is not counted as a pass.

### Current live catalog and Advisor
- 14 public base tables; all 14 have RLS enabled.
- Leaked-password protection remains disabled (owner Auth configuration action).
- Five authenticated-callable SECURITY DEFINER signatures remain flagged and require individual authorization review.
- Two RLS-enabled, policy-free payment tables are intentionally server-only/default-deny.
- Nine unused-index notices remain; retain indexes until representative workload evidence supports removal.

No production schema, data, grants, or migration-history rows were changed except the explicitly described wallet RPC permission migration. The six-table baseline and payment index are repository/local-test baseline changes only.
