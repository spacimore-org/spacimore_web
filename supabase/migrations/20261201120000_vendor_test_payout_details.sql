create table if not exists public.vendor_test_payout_details (
  vendor_id uuid primary key references public.vendor_profiles (user_id) on delete cascade,
  bank_name text not null check (char_length(bank_name) between 2 and 100),
  account_number text not null check (account_number ~ '^[0-9]{10}$'),
  account_name text not null check (char_length(account_name) between 2 and 120),
  created_at timestamptz not null default now()
);

comment on table public.vendor_test_payout_details is
  'TEST ONLY: mock vendor payout details collected during registration. Never use for production payouts.';

alter table public.vendor_test_payout_details enable row level security;
revoke all on table public.vendor_test_payout_details from anon, authenticated;
grant select on table public.vendor_test_payout_details to authenticated;

drop policy if exists "Vendors can read their own test payout details" on public.vendor_test_payout_details;
create policy "Vendors can read their own test payout details"
  on public.vendor_test_payout_details
  for select
  to authenticated
  using ((select auth.uid()) = vendor_id);
