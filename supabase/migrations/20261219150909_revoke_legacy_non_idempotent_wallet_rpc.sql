-- Retire legacy wallet mutation overloads that generate a fresh request key
-- on every call. The browser uses the explicit request-key overloads so an
-- ambiguous network retry cannot accidentally apply a second mutation.
revoke execute on function public.convert_takiya_rewards(bigint)
  from public, anon, authenticated;

revoke execute on function public.transfer_takiya_cash_demo(uuid, numeric)
  from public, anon, authenticated;
