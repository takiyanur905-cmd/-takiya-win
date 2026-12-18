-- No legacy trigger/RPC functions are created by the migration chain; only
-- revoke privileges from functions that are defined in the migrations below.
-- Keep only the authenticated API role on wallet/referral RPCs.
REVOKE EXECUTE ON FUNCTION public.convert_takiya_rewards(bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.convert_takiya_rewards(bigint) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.ensure_takiya_wallet() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ensure_takiya_wallet() TO authenticated;
REVOKE EXECUTE ON FUNCTION public.find_takiya_wallet_recipient(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.find_takiya_wallet_recipient(text) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.get_takiya_referrals() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_takiya_referrals() TO authenticated;
REVOKE EXECUTE ON FUNCTION public.transfer_takiya_cash_demo(uuid, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.transfer_takiya_cash_demo(uuid, numeric) TO authenticated;
