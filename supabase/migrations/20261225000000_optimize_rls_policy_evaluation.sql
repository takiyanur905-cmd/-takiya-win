-- Cache auth identity evaluation per statement while preserving ownership checks.
-- Wallet tables are optional in the clean local fixture; guard each table independently.
do $$
begin
  if to_regclass('public.game_scores') is not null then
    execute 'drop policy if exists "Users can read own demo scores" on public.game_scores';
    execute 'create policy "Users can read own demo scores" on public.game_scores for select to authenticated using ((select auth.uid()) = user_id)';
    execute 'drop policy if exists "Users can submit own demo scores" on public.game_scores';
    execute 'create policy "Users can submit own demo scores" on public.game_scores for insert to authenticated with check ((select auth.uid()) = user_id)';
    execute 'drop policy if exists "Users insert own scores" on public.game_scores';
  end if;

  if to_regclass('public.demo_coin_transactions') is not null then
    execute 'drop policy if exists "Users read own demo coins" on public.demo_coin_transactions';
    execute 'create policy "Users read own demo coins" on public.demo_coin_transactions for select to authenticated using ((select auth.uid()) = user_id)';
    execute 'drop policy if exists "read own demo transactions" on public.demo_coin_transactions';
  end if;

  if to_regclass('public.profiles') is not null then
    execute 'drop policy if exists "Users can read own profile" on public.profiles';
    execute 'create policy "Users can read own profile" on public.profiles for select to authenticated using ((select auth.uid()) = id)';
    execute 'drop policy if exists "Users can create own profile" on public.profiles';
    execute 'create policy "Users can create own profile" on public.profiles for insert to authenticated with check ((select auth.uid()) = id)';
    execute 'drop policy if exists "Users can update own profile" on public.profiles';
    execute 'create policy "Users can update own profile" on public.profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id)';
  end if;

  if to_regclass('public.real_money_transactions') is not null then
    execute 'drop policy if exists "read own real transactions" on public.real_money_transactions';
    execute 'create policy "read own real transactions" on public.real_money_transactions for select to authenticated using ((select auth.uid()) = user_id)';
  end if;

  if to_regclass('public.real_wallets') is not null then
    execute 'drop policy if exists "read own real wallet" on public.real_wallets';
    execute 'create policy "read own real wallet" on public.real_wallets for select to authenticated using ((select auth.uid()) = user_id)';
  end if;

  if to_regclass('public.demo_wallets') is not null then
    execute 'drop policy if exists "read own demo wallet" on public.demo_wallets';
    execute 'create policy "read own demo wallet" on public.demo_wallets for select to authenticated using ((select auth.uid()) = user_id)';
  end if;

  if to_regclass('public.wallet_profiles') is not null then
    execute 'drop policy if exists "Read own wallet profile" on public.wallet_profiles';
    execute 'create policy "Read own wallet profile" on public.wallet_profiles for select to authenticated using (user_id = (select auth.uid()))';
  end if;

  if to_regclass('public.takiya_referrals') is not null then
    execute 'drop policy if exists "Users can read own referral signups" on public.takiya_referrals';
    execute 'create policy "Users can read own referral signups" on public.takiya_referrals for select to authenticated using ((select auth.uid()) = referrer_id)';
  end if;

  if to_regclass('public.wallet_balances') is not null then
    execute 'drop policy if exists "Users can read own wallet balance" on public.wallet_balances';
    execute 'create policy "Users can read own wallet balance" on public.wallet_balances for select to authenticated using ((select auth.uid()) = user_id)';
  end if;

  if to_regclass('public.wallet_transactions') is not null then
    execute 'drop policy if exists "Users can read own wallet transactions" on public.wallet_transactions';
    execute 'create policy "Users can read own wallet transactions" on public.wallet_transactions for select to authenticated using ((select auth.uid()) = sender_id or (select auth.uid()) = recipient_id)';
  end if;

end
$$;
