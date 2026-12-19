alter table public.wallet_transactions
  add column if not exists request_key uuid;

create unique index if not exists wallet_transactions_sender_request_key_uidx
  on public.wallet_transactions(sender_id, request_key)
  where request_key is not null;

create or replace function public.convert_takiya_rewards(p_points bigint, p_request_key uuid)
returns table(reward_points bigint, cash_demo numeric)
language plpgsql
security definer
set search_path = pg_catalog, public, auth, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_existing public.wallet_transactions%rowtype;
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;
  if p_points is null or p_points <= 0 or mod(p_points, 10) <> 0 then
    raise exception 'Enter Reward Points in multiples of 10';
  end if;
  if p_request_key is null then raise exception 'Request key is required'; end if;

  perform pg_advisory_xact_lock(hashtextextended(v_user_id::text || ':' || p_request_key::text, 0));

  select * into v_existing from public.wallet_transactions
  where sender_id = v_user_id and request_key = p_request_key;
  if found then
    if v_existing.transaction_type <> 'reward_to_cash' or v_existing.amount <> p_points
       or v_existing.asset <> 'reward_points' then
      raise exception 'Request key was already used for a different wallet operation';
    end if;
    return query select b.reward_points, b.cash_demo from public.wallet_balances b where b.user_id = v_user_id;
    return;
  end if;

  insert into public.wallet_balances(user_id) values (v_user_id) on conflict (user_id) do nothing;
  update public.wallet_balances b
  set reward_points = b.reward_points - p_points,
      cash_demo = b.cash_demo + (p_points / 10), updated_at = now()
  where b.user_id = v_user_id and b.reward_points >= p_points;
  if not found then raise exception 'Insufficient Reward Points'; end if;

  insert into public.wallet_transactions(sender_id, transaction_type, asset, amount, description, request_key)
  values (v_user_id, 'reward_to_cash', 'reward_points', p_points,
    'Converted ' || p_points || ' Reward Points into ' || (p_points / 10) || ' Cash Demo', p_request_key);

  return query select b.reward_points, b.cash_demo from public.wallet_balances b where b.user_id = v_user_id;
end;
$$;

create or replace function public.convert_takiya_rewards(p_points bigint)
returns table(reward_points bigint, cash_demo numeric)
language sql security definer
set search_path = pg_catalog, public, auth, pg_temp
as $$ select * from public.convert_takiya_rewards(p_points, gen_random_uuid()); $$;

create or replace function public.transfer_takiya_cash_demo(p_recipient_id uuid, p_amount numeric, p_request_key uuid)
returns table(sender_balance numeric, recipient_name text)
language plpgsql security definer
set search_path = pg_catalog, public, auth, pg_temp
as $$
declare
  v_sender uuid := auth.uid();
  v_recipient_name text;
  v_sender_balance numeric(18,2);
  v_existing public.wallet_transactions%rowtype;
begin
  if v_sender is null then raise exception 'Authentication required'; end if;
  if p_recipient_id is null or p_recipient_id = v_sender then raise exception 'Choose another registered user'; end if;
  if p_amount is null or p_amount <= 0 or p_amount <> round(p_amount, 2) then
    raise exception 'Enter an amount greater than zero with up to 2 decimals';
  end if;
  if p_request_key is null then raise exception 'Request key is required'; end if;

  perform pg_advisory_xact_lock(hashtextextended(v_sender::text || ':' || p_request_key::text, 0));
  select * into v_existing from public.wallet_transactions
  where sender_id = v_sender and request_key = p_request_key;
  if found then
    if v_existing.transaction_type <> 'cash_transfer' or v_existing.asset <> 'cash_demo'
       or v_existing.recipient_id <> p_recipient_id or v_existing.amount <> p_amount then
      raise exception 'Request key was already used for a different wallet operation';
    end if;
    select coalesce(p.username, split_part(u.email, '@', 1)) into v_recipient_name
    from auth.users u left join public.profiles p on p.id = u.id where u.id = p_recipient_id;
    select b.cash_demo into v_sender_balance from public.wallet_balances b where b.user_id = v_sender;
    return query select v_sender_balance, v_recipient_name;
    return;
  end if;

  select coalesce(p.username, split_part(u.email, '@', 1)) into v_recipient_name
  from auth.users u left join public.profiles p on p.id = u.id where u.id = p_recipient_id;
  if not found then raise exception 'Recipient account not found'; end if;

  insert into public.wallet_balances(user_id) values (v_sender), (p_recipient_id) on conflict (user_id) do nothing;
  perform 1 from public.wallet_balances where user_id in (v_sender, p_recipient_id) order by user_id for update;
  update public.wallet_balances set cash_demo = cash_demo - p_amount, updated_at = now()
  where user_id = v_sender and cash_demo >= p_amount returning cash_demo into v_sender_balance;
  if not found then raise exception 'Insufficient Cash Demo balance'; end if;
  update public.wallet_balances set cash_demo = cash_demo + p_amount, updated_at = now() where user_id = p_recipient_id;

  insert into public.wallet_transactions(sender_id, recipient_id, transaction_type, asset, amount, description, request_key)
  values (v_sender, p_recipient_id, 'cash_transfer', 'cash_demo', p_amount,
    'Sent ' || to_char(p_amount, 'FM999999999999990.00') || ' Cash Demo to ' || v_recipient_name, p_request_key);
  return query select v_sender_balance, v_recipient_name;
end;
$$;

create or replace function public.transfer_takiya_cash_demo(p_recipient_id uuid, p_amount numeric)
returns table(sender_balance numeric, recipient_name text)
language sql security definer
set search_path = pg_catalog, public, auth, pg_temp
as $$ select * from public.transfer_takiya_cash_demo(p_recipient_id, p_amount, gen_random_uuid()); $$;

revoke all on function public.convert_takiya_rewards(bigint, uuid) from public, anon;
revoke all on function public.convert_takiya_rewards(bigint) from public, anon;
revoke all on function public.transfer_takiya_cash_demo(uuid, numeric, uuid) from public, anon;
revoke all on function public.transfer_takiya_cash_demo(uuid, numeric) from public, anon;
grant execute on function public.convert_takiya_rewards(bigint, uuid) to authenticated;
grant execute on function public.convert_takiya_rewards(bigint) to authenticated;
grant execute on function public.transfer_takiya_cash_demo(uuid, numeric, uuid) to authenticated;
grant execute on function public.transfer_takiya_cash_demo(uuid, numeric) to authenticated;
