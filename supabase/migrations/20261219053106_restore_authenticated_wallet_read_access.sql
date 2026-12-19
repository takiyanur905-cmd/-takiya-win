-- Restore read-only access for signed-in users; existing RLS policies
-- continue to restrict every row to the authenticated user's own records.
GRANT SELECT ON TABLE
  public.demo_wallets,
  public.demo_coin_transactions,
  public.real_wallets,
  public.real_money_transactions,
  public.wallet_profiles
TO authenticated;
