alter table public.vendor_test_payout_details rename to vendor_payout_details;

alter table public.vendor_payout_details
  add column bank_code text;

comment on table public.vendor_payout_details is
  'Vendor payout account details verified with Paystack.';

drop policy if exists "Vendors can read their own test payout details"
  on public.vendor_payout_details;
drop policy if exists "Vendors can read their own payout details"
  on public.vendor_payout_details;

create policy "Vendors can read their own payout details"
  on public.vendor_payout_details
  for select
  to authenticated
  using ((select auth.uid()) = vendor_id);
