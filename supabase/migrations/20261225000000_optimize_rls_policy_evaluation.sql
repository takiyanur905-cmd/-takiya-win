-- Use scalar subqueries for auth.uid() so Postgres evaluates identity once per statement.
-- Some wallet tables are provisioned by a separate production setup and are absent
-- from the clean local migration fixture. Guard each table-specific policy update.
do $$
begin
  if to_regclass('public.game_scores') is not null then
    execute $policy$
      drop policy if exists "Users can read own demo scores" on public.game_scores;
      create policy "Users can read own demo scores" on public.game_scores
        for select to authenticated using ((select auth.uid()) = user_id);
      drop policy if exists "Users can submit own demo scores" on public.game_scores;
      create policy "Users can submit own demo scores" on public.game_scores
        for insert to authenticated with check ((select auth.uid()) = user_id);
      drop policy if exists "Users insert own scores" on public.game_scores;
    $policy$;
  end if;

  if to_regclass('public.demo_coin_transactions') is not null then
    execute $policy$
      drop policy if exists "Users read own demo coins" on public.demo_coin_transactions;
      create policy "Users read own demo coins" on public.demo_coin_transactions
        for select to authenticated using ((select auth.uid()) = user_id);
      drop policy if exists "read own demo transactions" on public.demo_coin_transactions;
    $policy$;
  end if;

  if to_regclass('public.profiles') is not null then
    execute $policy$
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
    $policy$;
  end if;

  if to_regclass('public.real_money_transactions') is not null then
    execute $policy$
      drop policy if exists "read own real transactions" on public.real_money_transactions;
      create policy "read own real transactions" on public.real_money_transactions
        for select to authenticated using ((select auth.uid()) = user_id);
    $policy$;
  end if;

  if to_regclass('public.real_wallets') is not null then
    execute $policy$
      drop policy if exists "read own real wallet" on public.real_wallets;
      create policy "read own real wallet" on public.real_wallets
        for select to authenticated using ((select auth.uid()) = user_id);
    $policy$;
  end if;

  if to_regclass('public.demo_wallets') is not null then
    execute $policy$
      drop policy if exists "read own demo wallet" on public.demo_wallets;
      create policy "read own demo wallet" on public.demo_wallets
        for select to authenticated using ((select auth.uid()) = user_id);
    $policy$;
  end if;

  if to_regclass('public.wallet_profiles') is not null then
    execute $policy$
      drop policy if exists "Read own wallet profile" on public.wallet_profiles;
      create policy "Read own wallet profile" on public.wallet_profiles
        for select to authenticated using (user_id = (select auth.uid()));
    $policy$;
  end if;

  if to_regclass('public.takiya_referrals') is not null then
    execute $policy$
      drop policy if exists "Users can read own referral signups" on public.takiya_referrals;
      create policy "Users can read own referral signups" on public.takiya_referrals
        for select to authenticated using ((select auth.uid()) = referrer_id);
    $policy$;
  end if;

  if to_regclass('public.wallet_balances') is not null then
    execute $policy$
      drop policy if exists "Users can read own wallet balance" on public.wallet_balances;
      create policy "Users can read own wallet balance" on public.wallet_balances
        for select to authenticated using ((select auth.uid()) = user_id);
    $policy$;
  end if;

  if to_regclass('public.wallet_transactions') is not null then
    execute $policy$
      drop policy if exists "Users can read own wallet transactions" on public.wallet_transactions;
      create policy "Users can read own wallet transactions" on public.wallet_transactions
        for select to authenticated
        using ((select auth.uid()) = sender_id or (select auth.uid()) = recipient_id);
    $policy$;
  end if;
end
$$;
