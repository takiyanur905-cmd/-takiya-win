-- Use scalar subqueries for auth.uid() so Postgres can evaluate the identity once per statement.
-- This preserves the existing ownership rules while reducing per-row policy overhead.

drop policy if exists "Users can view own payments" on public.payment_requests;
create policy "Users can view own payments" on public.payment_requests
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Users can submit own payments" on public.payment_requests;
create policy "Users can submit own payments" on public.payment_requests
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "Users can read own demo scores" on public.game_scores;
create policy "Users can read own demo scores" on public.game_scores
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Users can submit own demo scores" on public.game_scores;
create policy "Users can submit own demo scores" on public.game_scores
  for insert to authenticated with check ((select auth.uid()) = user_id);
-- The legacy policies below duplicated the same conditions. Keep one canonical policy.
drop policy if exists "Users insert own scores" on public.game_scores;

drop policy if exists "Users read own demo coins" on public.demo_coin_transactions;
create policy "Users read own demo coins" on public.demo_coin_transactions
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "read own demo transactions" on public.demo_coin_transactions;

drop policy if exists "Users can read own profile" on public.profiles;
create policy "Users can read own profile" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);
drop policy if exists "Users can create own profile" on public.profiles;
create policy "Users can create own profile" on public.profiles
  for insert to authenticated with check ((select auth.uid()) = id);
drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

drop policy if exists "read own real transactions" on public.real_money_transactions;
create policy "read own real transactions" on public.real_money_transactions
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "read own real wallet" on public.real_wallets;
create policy "read own real wallet" on public.real_wallets
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "read own demo wallet" on public.demo_wallets;
create policy "read own demo wallet" on public.demo_wallets
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Read own wallet profile" on public.wallet_profiles;
create policy "Read own wallet profile" on public.wallet_profiles
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "Users can read own referral signups" on public.takiya_referrals;
create policy "Users can read own referral signups" on public.takiya_referrals
  for select to authenticated using ((select auth.uid()) = referrer_id);
drop policy if exists "Users can read own wallet balance" on public.wallet_balances;
create policy "Users can read own wallet balance" on public.wallet_balances
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Users can read own wallet transactions" on public.wallet_transactions;
create policy "Users can read own wallet transactions" on public.wallet_transactions
  for select to authenticated
  using ((select auth.uid()) = sender_id or (select auth.uid()) = recipient_id);
