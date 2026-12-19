-- Pin every known SECURITY DEFINER function to an explicit search path.
-- Optional legacy functions are guarded because not every installation contains
-- the same historical wallet/profile helpers. Empty search_path is retained for
-- functions whose bodies use fully-qualified object names only.

DO $migration$
DECLARE
  v_item record;
  v_function regprocedure;
BEGIN
  FOR v_item IN
    SELECT * FROM (VALUES
      ('public.adjust_demo_wallet(uuid, integer, text, text)', 'pg_catalog, public, auth, pg_temp'),
      ('public.adjust_real_wallet(uuid, numeric, text, text, text)', 'pg_catalog, public, auth, pg_temp'),
      ('public.capture_takiya_referral_on_signup()', 'pg_catalog, public, auth, pg_temp'),
      ('public.consume_business_payment_rate_limit(uuid, integer, integer)', ''),
      ('public.convert_takiya_rewards(bigint)', 'pg_catalog, public, auth, pg_temp'),
      ('public.convert_takiya_rewards(bigint, uuid)', 'pg_catalog, public, auth, pg_temp'),
      ('public.ensure_takiya_wallet()', 'pg_catalog, public, auth, pg_temp'),
      ('public.find_takiya_wallet_recipient(text)', 'pg_catalog, public, auth, pg_temp'),
      ('public.get_takiya_referrals()', 'pg_catalog, public, auth, pg_temp'),
      ('public.handle_new_user()', ''),
      ('public.protect_verified_phone()', 'pg_catalog, public, auth, pg_temp'),
      ('public.rls_auto_enable()', 'pg_catalog'),
      ('public.sync_verified_phone()', 'pg_catalog, public, auth, pg_temp'),
      ('public.transfer_cash_demo(text, bigint)', 'pg_catalog, public, auth, pg_temp'),
      ('public.transfer_takiya_cash_demo(uuid, numeric)', 'pg_catalog, public, auth, pg_temp'),
      ('public.transfer_takiya_cash_demo(uuid, numeric, uuid)', 'pg_catalog, public, auth, pg_temp')
    ) AS configured(signature, path_value)
  LOOP
    v_function := pg_catalog.to_regprocedure(v_item.signature);
    IF v_function IS NOT NULL THEN
      IF v_item.path_value = '' THEN
        EXECUTE pg_catalog.format(
          'ALTER FUNCTION %s SET search_path = %L',
          v_function,
          ''
        );
      ELSE
        EXECUTE pg_catalog.format(
          'ALTER FUNCTION %s SET search_path = %s',
          v_function,
          v_item.path_value
        );
      END IF;
    END IF;
  END LOOP;
END
$migration$;

-- Explicit statements for the core wallet/referral functions used by every
-- fresh install. These are intentionally repeated after the guarded legacy
-- pass so the canonical app RPCs never depend on optional-function detection.
ALTER FUNCTION public.ensure_takiya_wallet()
  SET search_path = pg_catalog, public, auth, pg_temp;
ALTER FUNCTION public.convert_takiya_rewards(bigint)
  SET search_path = pg_catalog, public, auth, pg_temp;
ALTER FUNCTION public.find_takiya_wallet_recipient(text)
  SET search_path = pg_catalog, public, auth, pg_temp;
ALTER FUNCTION public.transfer_takiya_cash_demo(uuid, numeric)
  SET search_path = pg_catalog, public, auth, pg_temp;
ALTER FUNCTION public.capture_takiya_referral_on_signup()
  SET search_path = pg_catalog, public, auth, pg_temp;
ALTER FUNCTION public.get_takiya_referrals()
  SET search_path = pg_catalog, public, auth, pg_temp;
