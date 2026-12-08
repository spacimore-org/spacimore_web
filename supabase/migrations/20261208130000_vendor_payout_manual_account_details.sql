begin;

do $$
declare
  constraint_name text;
begin
  for constraint_name in
    select conname
    from pg_constraint
    where conrelid = 'public.vendor_payout_details'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%account_number%'
  loop
    execute format(
      'alter table public.vendor_payout_details drop constraint %I',
      constraint_name
    );
  end loop;
end;
$$;

alter table public.vendor_payout_details
  add constraint vendor_payout_details_account_number_format_check
  check (account_number ~ '^[0-9]{10}$');

comment on table public.vendor_payout_details is
  'Vendor payout details entered during registration; account name and number are not independently verified.';

commit;
