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
