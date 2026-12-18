-- Restrict callable permissions on privileged functions.
-- Trigger-only functions are never intended to be called through the Data API.
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.protect_verified_phone() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sync_verified_phone() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated;

-- Retire the legacy transfer RPC: it targets the removed wallet_accounts table.
REVOKE ALL ON FUNCTION public.transfer_cash_demo(text, bigint) FROM PUBLIC, anon, authenticated;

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
