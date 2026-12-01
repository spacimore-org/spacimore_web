-- Checkout snapshots inventory at order creation and decrements it only after
-- Paystack has independently verified a successful charge.

alter table public.orders
  add column if not exists payment_status text not null default 'pending'
    check (payment_status in ('pending', 'paid', 'failed')),
  add column if not exists payment_verified_at timestamptz,
  add column if not exists stock_conflict boolean not null default false,
  add column if not exists payment_failure_reason text;

update public.orders
set payment_status = 'paid',
    payment_verified_at = coalesce(payment_verified_at, paid_at, now())
where status in ('paid', 'processing', 'shipped', 'delivered')
   or paid_at is not null;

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
    select value ->> 'product_id'
    from jsonb_array_elements(p_items)
    group by value ->> 'product_id'
    having count(*) > 1
  ) then
    raise exception 'cart contains duplicate products' using errcode = '22023';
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
    if v_quantity < 1 or v_quantity > 100 then
      raise exception 'invalid quantity' using errcode = '22023';
    end if;

    select p.id, p.name, p.price_kobo, p.stock_quantity, p.vendor_id
    into v_product
    from public.products as p
    join public.vendor_profiles as v on v.user_id = p.vendor_id
    where p.id = (v_item ->> 'product_id')::uuid
      and p.status = 'live'
      and p.stock_quantity >= v_quantity
      and v.verification_status = 'approved'
    for update of p;

    if not found then
      raise exception 'product unavailable or out of stock' using errcode = 'P0002';
    end if;

    v_line_total := v_product.price_kobo * v_quantity;
    v_commission := (v_line_total * v_commission_bps) / 10000;
    v_vendor_subtotal := v_line_total - v_commission;

    insert into public.order_items (
      order_id, product_id, vendor_id, product_name,
      unit_price_kobo, quantity, line_total_kobo,
      vendor_subtotal_kobo, commission_kobo
    )
    values (
      v_order_id, v_product.id, v_product.vendor_id, v_product.name,
      v_product.price_kobo, v_quantity, v_line_total,
      v_vendor_subtotal, v_commission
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

create or replace function public.confirm_paystack_payment(
  p_reference text,
  p_amount_kobo bigint,
  p_currency text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_item record;
  v_stock integer;
  v_product_status text;
  v_vendor_status text;
  v_stock_conflict boolean := false;
begin
  select * into v_order
  from public.orders
  where paystack_reference = p_reference
  for update;

  if not found then
    raise exception 'order not found' using errcode = 'P0002';
  end if;
  if auth.role() <> 'service_role' and auth.uid() is distinct from v_order.buyer_id then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if v_order.total_kobo <> p_amount_kobo or v_order.currency <> p_currency then
    raise exception 'verified payment amount does not match order' using errcode = '22023';
  end if;
  if v_order.payment_status = 'paid' then
    return jsonb_build_object('payment_status', 'paid', 'stock_conflict', v_order.stock_conflict);
  end if;
  if v_order.payment_status not in ('pending', 'failed') then
    raise exception 'order is not awaiting payment' using errcode = '22023';
  end if;

  for v_item in
    select product_id, quantity
    from public.order_items
    where order_id = v_order.id
    order by product_id
  loop
    select p.stock_quantity, p.status, v.verification_status
    into v_stock, v_product_status, v_vendor_status
    from public.products as p
    left join public.vendor_profiles as v on v.user_id = p.vendor_id
    where p.id = v_item.product_id
    for update of p;

    if not found or v_stock < v_item.quantity
      or v_product_status <> 'live'
      or v_vendor_status is distinct from 'approved'
    then
      v_stock_conflict := true;
      exit;
    end if;
  end loop;

  if not v_stock_conflict then
    for v_item in
      select product_id, quantity
      from public.order_items
      where order_id = v_order.id
      order by product_id
    loop
      update public.products
      set stock_quantity = stock_quantity - v_item.quantity
      where id = v_item.product_id;
    end loop;
  end if;

  update public.orders
  set status = 'paid',
      payment_status = 'paid',
      payment_verified_at = now(),
      paid_at = now(),
      stock_conflict = v_stock_conflict,
      payment_failure_reason = null
  where id = v_order.id;

  return jsonb_build_object('payment_status', 'paid', 'stock_conflict', v_stock_conflict);
end;
$$;

create or replace function public.fail_checkout_payment(
  p_reference text,
  p_reason text default 'Payment was not completed.'
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_buyer_id uuid;
begin
  select buyer_id into v_buyer_id
  from public.orders
  where paystack_reference = p_reference
  for update;

  if not found then
    raise exception 'order not found' using errcode = 'P0002';
  end if;
  if auth.role() <> 'service_role' and auth.uid() is distinct from v_buyer_id then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  update public.orders
  set payment_status = 'failed',
      payment_failure_reason = left(coalesce(nullif(btrim(p_reason), ''), 'Payment was not completed.'), 200)
  where paystack_reference = p_reference
    and payment_status = 'pending';
end;
$$;

revoke all on function public.create_checkout_order(jsonb, jsonb, text) from public, anon, authenticated;
grant execute on function public.create_checkout_order(jsonb, jsonb, text) to authenticated;

revoke all on function public.confirm_paystack_payment(text, bigint, text) from public, anon, authenticated;
grant execute on function public.confirm_paystack_payment(text, bigint, text) to authenticated, service_role;

revoke all on function public.fail_checkout_payment(text, text) from public, anon, authenticated;
grant execute on function public.fail_checkout_payment(text, text) to authenticated, service_role;
