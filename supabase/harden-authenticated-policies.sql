-- Takiya Win security hardening: exclude Supabase anonymous-auth sessions
-- from policies intended for registered, signed-in accounts.
-- This is additive to the existing ownership checks and preserves all data.
-- The public demo leaderboard read policy on game_scores is intentionally unchanged.

drop policy if exists "Users read own demo coins" on public.demo_coin_transactions;
create policy "Users read own demo coins"
on public.demo_coin_transactions for select
to authenticated
using ((select auth.uid()) = user_id and ((select auth.jwt()) ->> 'is_anonymous') is distinct from 'true');

drop policy if exists "read own demo wallet" on public.demo_wallets;
create policy "read own demo wallet"
on public.demo_wallets for select
to authenticated
using ((select auth.uid()) = user_id and ((select auth.jwt()) ->> 'is_anonymous') is distinct from 'true');

drop policy if exists "Users can submit own demo scores" on public.game_scores;
create policy "Users can submit own demo scores"
on public.game_scores for insert
to authenticated
with check ((select auth.uid()) = user_id and ((select auth.jwt()) ->> 'is_anonymous') is distinct from 'true');

drop policy if exists "Users can submit own payments" on public.payment_requests;
create policy "Users can submit own payments"
on public.payment_requests for insert
to authenticated
with check ((select auth.uid()) = user_id and ((select auth.jwt()) ->> 'is_anonymous') is distinct from 'true');

drop policy if exists "Users can view own payments" on public.payment_requests;
create policy "Users can view own payments"
on public.payment_requests for select
to authenticated
using ((select auth.uid()) = user_id and ((select auth.jwt()) ->> 'is_anonymous') is distinct from 'true');

drop policy if exists "Users can read own profile" on public.profiles;
create policy "Users can read own profile"
on public.profiles for select
to authenticated
using ((select auth.uid()) = id and ((select auth.jwt()) ->> 'is_anonymous') is distinct from 'true');

drop policy if exists "Users can create own profile" on public.profiles;
create policy "Users can create own profile"
on public.profiles for insert
to authenticated
with check ((select auth.uid()) = id and ((select auth.jwt()) ->> 'is_anonymous') is distinct from 'true');

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
on public.profiles for update
to authenticated
using ((select auth.uid()) = id and ((select auth.jwt()) ->> 'is_anonymous') is distinct from 'true')
with check ((select auth.uid()) = id and ((select auth.jwt()) ->> 'is_anonymous') is distinct from 'true');

drop policy if exists "read own real transactions" on public.real_money_transactions;
create policy "read own real transactions"
on public.real_money_transactions for select
to authenticated
using ((select auth.uid()) = user_id and ((select auth.jwt()) ->> 'is_anonymous') is distinct from 'true');

drop policy if exists "read own real wallet" on public.real_wallets;
create policy "read own real wallet"
on public.real_wallets for select
to authenticated
using ((select auth.uid()) = user_id and ((select auth.jwt()) ->> 'is_anonymous') is distinct from 'true');

drop policy if exists "Users can read own referral signups" on public.takiya_referrals;
create policy "Users can read own referral signups"
on public.takiya_referrals for select
to authenticated
using ((select auth.uid()) = referrer_id and ((select auth.jwt()) ->> 'is_anonymous') is distinct from 'true');

drop policy if exists "Users can read own wallet balance" on public.wallet_balances;
create policy "Users can read own wallet balance"
on public.wallet_balances for select
to authenticated
using ((select auth.uid()) = user_id and ((select auth.jwt()) ->> 'is_anonymous') is distinct from 'true');

drop policy if exists "Read own wallet profile" on public.wallet_profiles;
create policy "Read own wallet profile"
on public.wallet_profiles for select
to authenticated
using ((select auth.uid()) = user_id and ((select auth.jwt()) ->> 'is_anonymous') is distinct from 'true');

drop policy if exists "Users can read own wallet transactions" on public.wallet_transactions;
create policy "Users can read own wallet transactions"
on public.wallet_transactions for select
to authenticated
using (
  ((select auth.uid()) = sender_id or (select auth.uid()) = recipient_id)
  and ((select auth.jwt()) ->> 'is_anonymous') is distinct from 'true'
);
