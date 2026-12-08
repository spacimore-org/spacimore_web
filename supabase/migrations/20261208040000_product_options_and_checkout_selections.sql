alter table public.products
  add column if not exists color_options text[] not null default '{}'::text[]
    check (cardinality(color_options) <= 20 and array_position(color_options, null) is null),
  add column if not exists size_options text[] not null default '{}'::text[]
    check (cardinality(size_options) <= 20 and array_position(size_options, null) is null);

alter table public.order_items
  add column if not exists selected_options jsonb not null default '{}'::jsonb
    check (jsonb_typeof(selected_options) = 'object');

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

  insert into public.orders (
    buyer_id, subtotal_kobo, commission_kobo, total_kobo,
    delivery_address, paystack_reference, payment_status
  )
  values (auth.uid(), 0, 0, 0, p_delivery_address, p_paystack_reference, 'pending')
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

  update public.orders
  set subtotal_kobo = v_subtotal,
      commission_kobo = v_total_commission,
      total_kobo = v_subtotal
  where id = v_order_id;

  return v_order_id;
end;
$$;

drop function if exists public.get_vendor_orders(uuid);

create function public.get_vendor_orders(p_order_id uuid default null)
returns table (
  order_id uuid,
  order_status text,
  payment_status text,
  created_at timestamptz,
  currency text,
  item_id uuid,
  product_id uuid,
  product_name text,
  unit_price_kobo bigint,
  quantity integer,
  line_total_kobo bigint,
  vendor_subtotal_kobo bigint,
  selected_options jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    o.id,
    o.status,
    o.payment_status,
    o.created_at,
    o.currency,
    oi.id,
    oi.product_id,
    oi.product_name,
    oi.unit_price_kobo,
    oi.quantity,
    oi.line_total_kobo,
    oi.vendor_subtotal_kobo,
    oi.selected_options
  from public.orders as o
  join public.order_items as oi on oi.order_id = o.id
  where auth.uid() is not null
    and oi.vendor_id = auth.uid()
    and (p_order_id is null or o.id = p_order_id)
  order by o.created_at desc, oi.id;
$$;

revoke all on function public.get_vendor_orders(uuid) from public, anon, authenticated;
grant execute on function public.get_vendor_orders(uuid) to authenticated;

notify pgrst, 'reload schema';
