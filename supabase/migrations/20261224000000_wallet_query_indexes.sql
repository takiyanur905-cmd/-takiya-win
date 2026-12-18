-- Support the wallet history's sender/recipient filters and payment request ownership lookups.
-- Composite indexes also satisfy the leading-column foreign-key lookup requirement.
create index if not exists wallet_transactions_sender_created_idx
  on public.wallet_transactions (sender_id, created_at desc);
create index if not exists wallet_transactions_recipient_created_idx
  on public.wallet_transactions (recipient_id, created_at desc);
create index if not exists payment_requests_user_created_idx
  on public.payment_requests (user_id, created_at desc);
