-- Finance staff can read aggregate financial reports without broad order-table access.

begin;

create or replace function public.admin_get_finance_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_gmv_kobo numeric;
  v_commission_kobo numeric;
  v_vendor_earnings_kobo numeric;
  v_paid_order_count bigint;
  v_max_safe_integer numeric := 9007199254740991;
begin
  if not public.admin_has_role('super_admin', 'finance') then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  select
    coalesce(sum(o.subtotal_kobo), 0),
    coalesce(sum(o.commission_kobo), 0),
    count(*)
  into v_gmv_kobo, v_commission_kobo, v_paid_order_count
  from public.orders as o
  where o.payment_status = 'paid';

  select coalesce(sum(oi.vendor_subtotal_kobo), 0)
  into v_vendor_earnings_kobo
  from public.order_items as oi
  join public.orders as o on o.id = oi.order_id
  where o.payment_status = 'paid';

  if v_gmv_kobo < 0 or v_gmv_kobo > v_max_safe_integer
    or v_commission_kobo < 0 or v_commission_kobo > v_max_safe_integer
    or v_vendor_earnings_kobo < 0 or v_vendor_earnings_kobo > v_max_safe_integer
    or v_paid_order_count > v_max_safe_integer
  then
    raise exception 'financial totals exceed the supported range' using errcode = '22003';
  end if;

  return jsonb_build_object(
    'gmv_kobo', v_gmv_kobo,
    'commission_kobo', v_commission_kobo,
    'vendor_earnings_kobo', v_vendor_earnings_kobo,
    'paid_order_count', v_paid_order_count
  );
end;
$$;

create or replace function public.admin_get_vendor_earnings(
  p_date_from date default null,
  p_date_to date default null,
  p_seller_type text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_rows jsonb;
  v_max_safe_integer numeric := 9007199254740991;
begin
  if not public.admin_has_role('super_admin', 'finance') then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if p_date_from is not null and p_date_to is not null and p_date_from > p_date_to
    or (p_seller_type is not null and p_seller_type not in ('individual', 'business'))
  then
    raise exception 'invalid vendor earnings filters' using errcode = '22023';
  end if;

  if exists (
    select 1
    from public.order_items as oi
    join public.orders as o on o.id = oi.order_id
    join public.vendor_profiles as v on v.user_id = oi.vendor_id
    where o.payment_status = 'paid'
      and oi.vendor_id is not null
      and (p_date_from is null or o.created_at >= (p_date_from::timestamp at time zone 'UTC'))
      and (p_date_to is null or o.created_at < ((p_date_to + 1)::timestamp at time zone 'UTC'))
      and (p_seller_type is null or v.seller_type = p_seller_type)
    group by oi.vendor_id
    having sum(oi.vendor_subtotal_kobo) < 0
      or sum(oi.vendor_subtotal_kobo) > v_max_safe_integer
      or sum(oi.quantity) > v_max_safe_integer
  ) then
    raise exception 'vendor earnings exceed the supported range' using errcode = '22003';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'vendor_id', totals.vendor_id,
    'vendor_name', totals.vendor_name,
    'seller_type', totals.seller_type,
    'total_earnings_kobo', totals.total_earnings_kobo,
    'item_count', totals.item_count,
    'first_order_date', totals.first_order_date,
    'last_order_date', totals.last_order_date
  ) order by totals.total_earnings_kobo desc, totals.vendor_name, totals.vendor_id), '[]'::jsonb)
  into v_rows
  from (
    select
      oi.vendor_id,
      coalesce(nullif(v.store_name, ''), nullif(v.business_name, ''), nullif(v.legal_full_name, ''), 'Vendor unavailable') as vendor_name,
      v.seller_type,
      sum(oi.vendor_subtotal_kobo) as total_earnings_kobo,
      sum(oi.quantity) as item_count,
      min(o.created_at) as first_order_date,
      max(o.created_at) as last_order_date
    from public.order_items as oi
    join public.orders as o on o.id = oi.order_id
    join public.vendor_profiles as v on v.user_id = oi.vendor_id
    where o.payment_status = 'paid'
      and oi.vendor_id is not null
      and (p_date_from is null or o.created_at >= (p_date_from::timestamp at time zone 'UTC'))
      and (p_date_to is null or o.created_at < ((p_date_to + 1)::timestamp at time zone 'UTC'))
      and (p_seller_type is null or v.seller_type = p_seller_type)
    group by oi.vendor_id, v.store_name, v.business_name, v.legal_full_name, v.seller_type
  ) as totals;

  return v_rows;
end;
$$;

revoke all on function public.admin_get_finance_overview() from public, anon, authenticated;
revoke all on function public.admin_get_vendor_earnings(date, date, text) from public, anon, authenticated;
grant execute on function public.admin_get_finance_overview() to authenticated;
grant execute on function public.admin_get_vendor_earnings(date, date, text) to authenticated;

notify pgrst, 'reload schema';

commit;
