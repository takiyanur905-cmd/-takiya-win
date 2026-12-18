-- Support the wallet history's sender/recipient filters.
-- Business payment history already has its own user/created index in the foundation migration.
create index if not exists wallet_transactions_sender_created_idx
  on public.wallet_transactions (sender_id, created_at desc);
create index if not exists wallet_transactions_recipient_created_idx
  on public.wallet_transactions (recipient_id, created_at desc);
