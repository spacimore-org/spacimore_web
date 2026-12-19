begin;

alter table public.vendor_payout_details
  add column account_type text not null default 'personal'
  check (account_type in ('personal', 'business'));

comment on column public.vendor_payout_details.account_type is
  'Payout account ownership type. Business accounts remain disabled during vendor registration.';

comment on table public.vendor_payout_details is
  'Vendor payout details. New personal account signups are name-matched with QoreID NUBAN; legacy records may predate verification.';

commit;
