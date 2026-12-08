begin;

alter table public.orders
  add column if not exists delivery_fee_kobo bigint not null default 0
    check (delivery_fee_kobo >= 0);

alter table public.shipments
  add column if not exists carrier_tracking_number text
    check (carrier_tracking_number is null or char_length(btrim(carrier_tracking_number)) between 1 and 120),
  add column if not exists tracking_url text
    check (tracking_url is null or (char_length(tracking_url) <= 2048 and tracking_url ~* '^https://[^/?#[:space:]]+([/?#][^[:space:]]*)?$'));

insert into public.platform_settings (key, value)
values ('flat_delivery_fee_kobo', '250000')
on conflict (key) do update
set value = excluded.value,
    updated_at = now();

create or replace function public.get_checkout_delivery_fee_kobo()
returns bigint
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_setting text;
  v_fee bigint;
begin
  select value into v_setting
  from public.platform_settings
  where key = 'flat_delivery_fee_kobo';
  if not found or v_setting !~ '^[0-9]{1,16}$' then
    raise exception 'delivery pricing is not configured' using errcode = '55000';
  end if;

  v_fee := v_setting::bigint;
  if v_fee > 9007199254740991 then
    raise exception 'configured delivery fee is outside the supported range' using errcode = '22003';
  end if;

  return v_fee;
end;
$$;

create or replace function public.create_checkout_order(
  p_items jsonb,
  p_delivery_address jsonb,
  p_paystack_reference text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order_id uuid;
  v_item jsonb;
  v_product record;
  v_quantity integer;
  v_total_quantity bigint;
  v_color text;
  v_size text;
  v_subtotal bigint := 0;
  v_delivery_fee bigint;
  v_delivery_setting text;
  v_commission_bps bigint;
  v_total_commission bigint := 0;
  v_line_total bigint;
  v_commission bigint;
  v_vendor_subtotal bigint;
begin
  if auth.uid() is null
    or coalesce(auth.jwt() -> 'user_metadata' ->> 'account_role', '') <> 'buyer'
    or coalesce(auth.jwt() -> 'user_metadata' ->> 'account_verified', 'false') <> 'true'
    or not exists (
      select 1
      from auth.users as u
      where u.id = auth.uid()
        and u.email_confirmed_at is not null
    )
  then
    raise exception 'verified shopper account required' using errcode = '42501';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array'
    or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 100
  then
    raise exception 'cart must contain between 1 and 100 items' using errcode = '22023';
  end if;
  if p_delivery_address is null or jsonb_typeof(p_delivery_address) <> 'object'
    or nullif(btrim(p_delivery_address ->> 'full_name'), '') is null
    or nullif(btrim(p_delivery_address ->> 'phone'), '') is null
    or nullif(btrim(p_delivery_address ->> 'address_line_1'), '') is null
    or nullif(btrim(p_delivery_address ->> 'city'), '') is null
    or nullif(btrim(p_delivery_address ->> 'state'), '') is null
    or nullif(btrim(p_delivery_address ->> 'country'), '') is null
  then
    raise exception 'complete delivery address is required' using errcode = '22023';
  end if;
  if p_paystack_reference is null or char_length(p_paystack_reference) not between 8 and 100 then
    raise exception 'valid payment reference required' using errcode = '22023';
  end if;
  if exists (
    select value ->> 'product_id', nullif(btrim(value ->> 'color'), ''), nullif(btrim(value ->> 'size'), '')
    from jsonb_array_elements(p_items)
    group by value ->> 'product_id', nullif(btrim(value ->> 'color'), ''), nullif(btrim(value ->> 'size'), '')
    having count(*) > 1
  ) then
    raise exception 'cart contains duplicate product selections' using errcode = '22023';
  end if;

  select value::bigint into v_commission_bps
  from public.platform_settings
  where key = 'marketplace_commission_bps';
  v_commission_bps := coalesce(v_commission_bps, 1000);

  select value into v_delivery_setting
  from public.platform_settings
  where key = 'flat_delivery_fee_kobo';
  if not found or v_delivery_setting !~ '^[0-9]{1,16}$' then
    raise exception 'delivery pricing is not configured' using errcode = '55000';
  end if;
  v_delivery_fee := v_delivery_setting::bigint;
  if v_delivery_fee > 9007199254740991 then
    raise exception 'configured delivery fee is outside the supported range' using errcode = '22003';
  end if;

  insert into public.orders (
    buyer_id, subtotal_kobo, commission_kobo, total_kobo,
    delivery_fee_kobo, delivery_address, paystack_reference, payment_status
  )
  values (
    auth.uid(), 0, 0, 0,
    v_delivery_fee, p_delivery_address, p_paystack_reference, 'pending'
  )
  returning id into v_order_id;

  for v_item in
    select value
    from jsonb_array_elements(p_items)
    order by (value ->> 'product_id')::uuid
  loop
    if v_item ->> 'product_id' is null or v_item ->> 'quantity' is null then
      raise exception 'invalid cart item' using errcode = '22023';
    end if;

    v_quantity := (v_item ->> 'quantity')::integer;
    v_color := nullif(btrim(v_item ->> 'color'), '');
    v_size := nullif(btrim(v_item ->> 'size'), '');
    select sum((value ->> 'quantity')::integer)
    into v_total_quantity
    from jsonb_array_elements(p_items)
    where value ->> 'product_id' = v_item ->> 'product_id';
    if v_quantity < 1 or v_quantity > 100 then
      raise exception 'invalid quantity' using errcode = '22023';
    end if;

    select p.id, p.name, p.price_kobo, p.stock_quantity, p.vendor_id, p.color_options, p.size_options
    into v_product
    from public.products as p
    join public.vendor_profiles as v on v.user_id = p.vendor_id
    where p.id = (v_item ->> 'product_id')::uuid
      and p.status = 'live'
      and p.stock_quantity >= v_total_quantity
      and v.verification_status = 'approved'
    for update of p;

    if not found then
      raise exception 'product unavailable or out of stock' using errcode = 'P0002';
    end if;
    if (cardinality(v_product.color_options) > 0
        and (v_color is null or not (v_color = any(v_product.color_options))))
      or (cardinality(v_product.color_options) = 0 and v_color is not null)
      or (cardinality(v_product.size_options) > 0
        and (v_size is null or not (v_size = any(v_product.size_options))))
      or (cardinality(v_product.size_options) = 0 and v_size is not null)
    then
      raise exception 'product options are no longer available' using errcode = 'P0002';
    end if;

    v_line_total := v_product.price_kobo * v_quantity;
    v_commission := (v_line_total * v_commission_bps) / 10000;
    v_vendor_subtotal := v_line_total - v_commission;

    insert into public.order_items (
      order_id, product_id, vendor_id, product_name,
      unit_price_kobo, quantity, line_total_kobo,
      vendor_subtotal_kobo, commission_kobo, selected_options
    )
    values (
      v_order_id, v_product.id, v_product.vendor_id, v_product.name,
      v_product.price_kobo, v_quantity, v_line_total,
      v_vendor_subtotal, v_commission,
      jsonb_strip_nulls(jsonb_build_object('color', v_color, 'size', v_size))
    );

    v_subtotal := v_subtotal + v_line_total;
    v_total_commission := v_total_commission + v_commission;
  end loop;

  if v_subtotal > 9007199254740991 - v_delivery_fee then
    raise exception 'order total is outside the supported payment range' using errcode = '22003';
  end if;

  update public.orders
  set subtotal_kobo = v_subtotal,
      commission_kobo = v_total_commission,
      delivery_fee_kobo = v_delivery_fee,
      total_kobo = v_subtotal + v_delivery_fee
  where id = v_order_id;

  return v_order_id;
end;
$$;

create or replace function public.get_customer_order_tracking(p_order_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_order jsonb;
begin
  if auth.uid() is null then
    raise exception 'sign in required' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'id', o.id,
    'status', o.status,
    'payment_status', o.payment_status,
    'subtotal_kobo', o.subtotal_kobo,
    'delivery_fee_kobo', o.delivery_fee_kobo,
    'total_kobo', o.total_kobo,
    'currency', o.currency,
    'delivery_address', o.delivery_address,
    'created_at', o.created_at,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'product_name', oi.product_name,
        'unit_price_kobo', oi.unit_price_kobo,
        'quantity', oi.quantity,
        'line_total_kobo', oi.line_total_kobo,
        'selected_options', oi.selected_options
      ) order by oi.product_name, oi.id)
      from public.order_items as oi
      where oi.order_id = o.id
    ), '[]'::jsonb),
    'shipments', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id,
        'vendor_name', coalesce(nullif(v.store_name, ''), nullif(v.business_name, ''), v.legal_full_name, 'Seller'),
        'tracking_number', s.tracking_number,
        'carrier_tracking_number', s.carrier_tracking_number,
        'tracking_url', s.tracking_url,
        'delivery_method', s.delivery_method,
        'delivery_partner_name', dp.company_name,
        'status', s.status,
        'estimated_delivery_date', s.estimated_delivery_date,
        'created_at', s.created_at,
        'delivered_at', s.delivered_at,
        'events', coalesce((
          select jsonb_agg(jsonb_build_object(
            'status', se.status,
            'created_at', se.created_at
          ) order by se.created_at, se.id)
          from public.shipment_events as se
          where se.shipment_id = s.id
        ), '[]'::jsonb)
      ) order by s.created_at, s.id)
      from public.shipments as s
      join public.vendor_profiles as v on v.user_id = s.vendor_id
      left join public.delivery_partners as dp on dp.id = s.delivery_partner_id
      where s.order_id = o.id
    ), '[]'::jsonb)
  )
  into v_order
  from public.orders as o
  where o.id = p_order_id
    and o.buyer_id = auth.uid();

  if v_order is null then
    raise exception 'order not found' using errcode = 'P0002';
  end if;

  return v_order;
end;
$$;

revoke all on function public.get_checkout_delivery_fee_kobo() from public, anon, authenticated;
grant execute on function public.get_checkout_delivery_fee_kobo() to anon, authenticated;

revoke all on function public.create_checkout_order(jsonb, jsonb, text) from public, anon, authenticated;
grant execute on function public.create_checkout_order(jsonb, jsonb, text) to authenticated;

revoke all on function public.get_customer_order_tracking(uuid) from public, anon, authenticated;
grant execute on function public.get_customer_order_tracking(uuid) to authenticated;

notify pgrst, 'reload schema';

commit;
