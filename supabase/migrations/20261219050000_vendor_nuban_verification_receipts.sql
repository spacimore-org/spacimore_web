begin;

create table public.vendor_nuban_verification_receipts (
  receipt_hash text primary key
    check (receipt_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null
);

alter table public.vendor_nuban_verification_receipts enable row level security;
revoke all on public.vendor_nuban_verification_receipts from public, anon, authenticated, service_role;

comment on table public.vendor_nuban_verification_receipts is
  'One-time claims for short-lived server-signed NUBAN verification receipts.';

create or replace function public.consume_vendor_nuban_verification_receipt(
  p_receipt_hash text
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
begin
  if p_receipt_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid verification receipt';
  end if;

  delete from public.vendor_nuban_verification_receipts
  where expires_at <= now();

  insert into public.vendor_nuban_verification_receipts (receipt_hash, expires_at)
  values (p_receipt_hash, now() + interval '10 minutes')
  on conflict (receipt_hash) do nothing;

  return found;
end;
$function$;

revoke all on function public.consume_vendor_nuban_verification_receipt(text)
  from public, anon, authenticated;
grant execute on function public.consume_vendor_nuban_verification_receipt(text)
  to service_role;

commit;
