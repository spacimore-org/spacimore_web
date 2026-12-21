begin;

alter table public.products
  add column option_groups jsonb not null default '[]'::jsonb
    check (jsonb_typeof(option_groups) = 'array'),
  add column attributes jsonb not null default '[]'::jsonb
    check (jsonb_typeof(attributes) = 'array');

create table public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  sku text check (sku is null or char_length(btrim(sku)) between 1 and 80),
  option_values jsonb not null check (jsonb_typeof(option_values) = 'object'),
  price_kobo bigint not null check (price_kobo > 0),
  stock_quantity integer not null check (stock_quantity between 0 and 999999),
  is_active boolean not null default true,
  unit_weight_kg numeric(12, 3),
  unit_length_cm numeric(12, 3),
  unit_width_cm numeric(12, 3),
  unit_height_cm numeric(12, 3),
  created_at timestamptz not null default now(),
  constraint product_variants_shipping_measurements_check check (
    (unit_weight_kg is null and unit_length_cm is null and unit_width_cm is null and unit_height_cm is null)
    or (
      unit_weight_kg is not null
      and unit_length_cm is not null
      and unit_width_cm is not null
      and unit_height_cm is not null
      and unit_weight_kg > 0
      and unit_length_cm > 0
      and unit_width_cm > 0
      and unit_height_cm > 0
      and unit_weight_kg <= 100000
      and unit_length_cm <= 100000
      and unit_width_cm <= 100000
      and unit_height_cm <= 100000
    )
  ),
  unique (product_id, option_values)
);

create index product_variants_product_idx on public.product_variants (product_id);
create unique index product_variants_sku_idx
  on public.product_variants (product_id, lower(sku))
  where sku is not null;

alter table public.order_items
  add column variant_id uuid references public.product_variants (id) on delete set null;

alter table public.product_variants enable row level security;
revoke all on table public.product_variants from anon, authenticated;
grant select on table public.product_variants to anon, authenticated;

drop policy if exists "Anyone can read variants of visible products" on public.product_variants;
create policy "Anyone can read variants of visible products"
  on public.product_variants for select to anon, authenticated
  using (exists (
    select 1 from public.products as p
    where p.id = product_variants.product_id
      and (
        (p.status = 'live' and product_variants.is_active)
        or p.vendor_id = (select auth.uid())
      )
  ));

drop policy if exists "Vendors can manage variants of unpublished products" on public.product_variants;
create policy "Vendors can manage variants of unpublished products"
  on public.product_variants for all to authenticated
  using (exists (
    select 1 from public.products as p
    where p.id = product_variants.product_id
      and p.vendor_id = (select auth.uid())
      and p.status in ('draft', 'pending', 'rejected')
  ))
  with check (exists (
    select 1 from public.products as p
    where p.id = product_variants.product_id
      and p.vendor_id = (select auth.uid())
      and p.status in ('draft', 'pending', 'rejected')
  ));

create or replace function public.sync_product_variant_totals()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_product_id uuid;
  v_active_count integer;
  v_stock bigint;
  v_price bigint;
begin
  if tg_op = 'DELETE' then
    v_product_id := old.product_id;
  else
    v_product_id := new.product_id;
  end if;

  select count(*)::integer, sum(stock_quantity)::bigint, min(price_kobo)
  into v_active_count, v_stock, v_price
  from public.product_variants
  where product_id = v_product_id and is_active;

  if v_active_count > 0 then
    update public.products
    set stock_quantity = v_stock::integer,
        price_kobo = v_price
    where id = v_product_id;
  elsif exists (
    select 1 from public.products
    where id = v_product_id and jsonb_array_length(option_groups) > 0
  ) then
    update public.products
    set stock_quantity = 0
    where id = v_product_id;
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger sync_product_variant_totals
  after insert or update or delete on public.product_variants
  for each row execute function public.sync_product_variant_totals();

revoke all on function public.sync_product_variant_totals() from public, anon, authenticated;

create or replace function public.save_vendor_product_options(
  p_product_id uuid,
  p_option_groups jsonb,
  p_attributes jsonb,
  p_variants jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_product public.products%rowtype;
  v_group jsonb;
  v_choice jsonb;
  v_variant jsonb;
  v_labels text[];
  v_group_count integer;
  v_combinations integer := 1;
  v_total_stock bigint;
begin
  if auth.uid() is null
    or coalesce(auth.jwt() -> 'user_metadata' ->> 'account_role', '') <> 'seller'
    or p_option_groups is null or jsonb_typeof(p_option_groups) <> 'array'
    or jsonb_array_length(p_option_groups) > 4
    or p_attributes is null or jsonb_typeof(p_attributes) <> 'array'
    or jsonb_array_length(p_attributes) > 30
    or p_variants is null or jsonb_typeof(p_variants) <> 'array'
    or jsonb_array_length(p_variants) > 100
  then
    raise exception 'invalid product options' using errcode = '22023';
  end if;

  select * into v_product
  from public.products
  where id = p_product_id and vendor_id = auth.uid()
  for update;
  if not found or v_product.status not in ('draft', 'pending', 'rejected') then
    raise exception 'product cannot be edited' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.vendor_profiles
    where user_id = auth.uid() and verification_status = 'approved'
  ) then
    raise exception 'approved vendor account required' using errcode = '42501';
  end if;
  if jsonb_array_length(p_option_groups) = 0 and jsonb_array_length(p_variants) > 0 then
    raise exception 'variants require option groups' using errcode = '22023';
  end if;
  if jsonb_array_length(p_option_groups) > 0 and jsonb_array_length(p_variants) = 0 then
    raise exception 'at least one available variant is required' using errcode = '22023';
  end if;
  if exists (
    select 1
    from jsonb_array_elements(p_option_groups) as groups(value)
    where coalesce(jsonb_typeof(value), '') <> 'object'
      or coalesce(jsonb_typeof(value -> 'name'), '') <> 'string'
      or char_length(btrim(value ->> 'name')) not between 1 and 40
      or coalesce(value ->> 'type', '') not in ('text', 'color')
      or case
        when jsonb_typeof(value -> 'choices') = 'array'
          then jsonb_array_length(value -> 'choices') not between 1 and 20
        else true
      end
  ) then
    raise exception 'invalid product option group' using errcode = '22023';
  end if;
  if (
    select count(distinct lower(btrim(value ->> 'name')))
    from jsonb_array_elements(p_option_groups) as groups(value)
  ) <> jsonb_array_length(p_option_groups) then
    raise exception 'product option names must be unique' using errcode = '22023';
  end if;

  for v_group in select value from jsonb_array_elements(p_option_groups)
  loop
    v_combinations := v_combinations * jsonb_array_length(v_group -> 'choices');
    if v_combinations > 100 then
      raise exception 'product options create too many combinations' using errcode = '22023';
    end if;
    v_labels := array[]::text[];
    for v_choice in select value from jsonb_array_elements(v_group -> 'choices')
    loop
      if coalesce(jsonb_typeof(v_choice), '') <> 'object'
        or coalesce(jsonb_typeof(v_choice -> 'label'), '') <> 'string'
        or char_length(btrim(v_choice ->> 'label')) not between 1 and 40
        or (
          v_group ->> 'type' = 'color'
          and coalesce(v_choice ->> 'color', '') !~ '^#[0-9a-fA-F]{6}$'
        )
      then
        raise exception 'invalid choice in product option group' using errcode = '22023';
      end if;
      if lower(btrim(v_choice ->> 'label')) = any(v_labels) then
        raise exception 'product option choices must be unique' using errcode = '22023';
      end if;
      v_labels := array_append(v_labels, lower(btrim(v_choice ->> 'label')));
    end loop;
  end loop;

  if exists (
    select 1
    from jsonb_array_elements(p_attributes) as attributes(value)
    where coalesce(jsonb_typeof(value), '') <> 'object'
      or coalesce(jsonb_typeof(value -> 'name'), '') <> 'string'
      or coalesce(jsonb_typeof(value -> 'value'), '') <> 'string'
      or char_length(btrim(value ->> 'name')) not between 1 and 50
      or char_length(btrim(value ->> 'value')) not between 1 and 200
  ) or (
    select count(distinct lower(btrim(value ->> 'name')))
    from jsonb_array_elements(p_attributes) as attributes(value)
  ) <> jsonb_array_length(p_attributes) then
    raise exception 'invalid product specifications' using errcode = '22023';
  end if;

  v_group_count := jsonb_array_length(p_option_groups);
  for v_variant in select value from jsonb_array_elements(p_variants)
  loop
    if coalesce(jsonb_typeof(v_variant), '') <> 'object'
      or coalesce((v_variant ->> 'price_kobo')::bigint, 0) <= 0
      or coalesce((v_variant ->> 'stock_quantity')::integer, -1) not between 0 and 999999
    then
      raise exception 'invalid product variant' using errcode = '22023';
    end if;
    if coalesce(jsonb_typeof(v_variant -> 'option_values'), '') <> 'object' then
      raise exception 'invalid product variant' using errcode = '22023';
    end if;
    if jsonb_object_length(v_variant -> 'option_values') <> v_group_count then
      raise exception 'invalid product variant' using errcode = '22023';
    end if;
    for v_group in select value from jsonb_array_elements(p_option_groups)
    loop
      if coalesce(jsonb_typeof(v_variant -> 'option_values' -> (v_group ->> 'name')), '') <> 'string'
        or not exists (
          select 1
          from jsonb_array_elements(v_group -> 'choices') as choices(value)
          where value ->> 'label' = v_variant -> 'option_values' ->> (v_group ->> 'name')
        )
      then
        raise exception 'variant choice does not match product options' using errcode = '22023';
      end if;
    end loop;
  end loop;

  if exists (
    select value -> 'option_values'
    from jsonb_array_elements(p_variants)
    group by value -> 'option_values'
    having count(*) > 1
  ) then
    raise exception 'variant combinations must be unique' using errcode = '22023';
  end if;
  if exists (
    select lower(btrim(value ->> 'sku'))
    from jsonb_array_elements(p_variants)
    where nullif(btrim(value ->> 'sku'), '') is not null
    group by lower(btrim(value ->> 'sku'))
    having count(*) > 1
  ) then
    raise exception 'variant SKUs must be unique' using errcode = '22023';
  end if;
  select coalesce(sum((value ->> 'stock_quantity')::bigint), 0)
  into v_total_stock
  from jsonb_array_elements(p_variants);
  if v_total_stock > 999999 then
    raise exception 'total variant stock exceeds the product limit' using errcode = '22023';
  end if;

  update public.products
  set option_groups = p_option_groups,
      attributes = p_attributes
  where id = p_product_id;

  update public.product_variants as pv
  set is_active = false
  where pv.product_id = p_product_id
    and pv.is_active
    and not exists (
      select 1
      from jsonb_array_elements(p_variants) as submitted(value)
      where submitted.value -> 'option_values' = pv.option_values
    );
  for v_variant in select value from jsonb_array_elements(p_variants)
  loop
    insert into public.product_variants (
      product_id, sku, option_values, price_kobo, stock_quantity,
      unit_weight_kg, unit_length_cm, unit_width_cm, unit_height_cm
    )
    values (
      p_product_id,
      nullif(btrim(v_variant ->> 'sku'), ''),
      v_variant -> 'option_values',
      (v_variant ->> 'price_kobo')::bigint,
      (v_variant ->> 'stock_quantity')::integer,
      nullif(v_variant ->> 'unit_weight_kg', '')::numeric,
      nullif(v_variant ->> 'unit_length_cm', '')::numeric,
      nullif(v_variant ->> 'unit_width_cm', '')::numeric,
      nullif(v_variant ->> 'unit_height_cm', '')::numeric
    )
    on conflict (product_id, option_values) do update
    set sku = excluded.sku,
        price_kobo = excluded.price_kobo,
        stock_quantity = excluded.stock_quantity,
        is_active = true,
        unit_weight_kg = excluded.unit_weight_kg,
        unit_length_cm = excluded.unit_length_cm,
        unit_width_cm = excluded.unit_width_cm,
        unit_height_cm = excluded.unit_height_cm;
  end loop;
end;
$$;

revoke all on function public.save_vendor_product_options(uuid, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.save_vendor_product_options(uuid, jsonb, jsonb, jsonb) to authenticated;

create or replace function public.snapshot_order_item_shipping_measurements()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.product_id is not null and new.variant_id is not null then
    select
      coalesce(v.unit_weight_kg, p.unit_weight_kg),
      coalesce(v.unit_length_cm, p.unit_length_cm),
      coalesce(v.unit_width_cm, p.unit_width_cm),
      coalesce(v.unit_height_cm, p.unit_height_cm)
    into new.unit_weight_kg, new.unit_length_cm, new.unit_width_cm, new.unit_height_cm
    from public.products as p
    join public.product_variants as v on v.product_id = p.id
    where p.id = new.product_id and v.id = new.variant_id;
  elsif new.product_id is not null then
    select p.unit_weight_kg, p.unit_length_cm, p.unit_width_cm, p.unit_height_cm
    into new.unit_weight_kg, new.unit_length_cm, new.unit_width_cm, new.unit_height_cm
    from public.products as p
    where p.id = new.product_id;
  end if;
  return new;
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
  v_variant public.product_variants%rowtype;
  v_quantity integer;
  v_total_quantity bigint;
  v_variant_id uuid;
  v_color text;
  v_size text;
  v_selected_options jsonb;
  v_unit_price bigint;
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
      select 1 from auth.users as u
      where u.id = auth.uid() and u.email_confirmed_at is not null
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
    select value ->> 'product_id',
      nullif(value ->> 'variant_id', ''),
      nullif(btrim(value ->> 'color'), ''),
      nullif(btrim(value ->> 'size'), '')
    from jsonb_array_elements(p_items)
    group by value ->> 'product_id',
      nullif(value ->> 'variant_id', ''),
      nullif(btrim(value ->> 'color'), ''),
      nullif(btrim(value ->> 'size'), '')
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
    select value from jsonb_array_elements(p_items)
    order by (value ->> 'product_id')::uuid
  loop
    if v_item ->> 'product_id' is null or v_item ->> 'quantity' is null then
      raise exception 'invalid cart item' using errcode = '22023';
    end if;
    v_quantity := (v_item ->> 'quantity')::integer;
    v_variant_id := nullif(v_item ->> 'variant_id', '')::uuid;
    v_color := nullif(btrim(v_item ->> 'color'), '');
    v_size := nullif(btrim(v_item ->> 'size'), '');
    if v_quantity < 1 or v_quantity > 100
      or (v_color is not null and char_length(v_color) > 40)
      or (v_size is not null and char_length(v_size) > 40)
    then
      raise exception 'invalid product selection or quantity' using errcode = '22023';
    end if;

    select sum((value ->> 'quantity')::integer)
    into v_total_quantity
    from jsonb_array_elements(p_items)
    where value ->> 'product_id' = v_item ->> 'product_id'
      and nullif(value ->> 'variant_id', '') is not distinct from nullif(v_item ->> 'variant_id', '');

    select p.id, p.name, p.price_kobo, p.stock_quantity, p.vendor_id,
      p.color_options, p.size_options, p.option_groups
    into v_product
    from public.products as p
    join public.vendor_profiles as v on v.user_id = p.vendor_id
    where p.id = (v_item ->> 'product_id')::uuid
      and p.status = 'live'
      and v.verification_status = 'approved'
    for update of p;

    if not found then
      raise exception 'product unavailable or out of stock' using errcode = 'P0002';
    end if;

    if v_variant_id is not null then
      select * into v_variant
      from public.product_variants as pv
      where pv.id = v_variant_id and pv.product_id = v_product.id and pv.is_active
      for update;
      if not found or v_variant.stock_quantity < v_total_quantity then
        raise exception 'selected variant unavailable or out of stock' using errcode = 'P0002';
      end if;
      v_selected_options := v_variant.option_values;
      v_unit_price := v_variant.price_kobo;
      if v_color is not null or v_size is not null then
        raise exception 'legacy and variant selections cannot be combined' using errcode = '22023';
      end if;
    else
      if exists (select 1 from public.product_variants where product_id = v_product.id and is_active)
        or jsonb_array_length(v_product.option_groups) > 0
      then
        raise exception 'select an available product variant' using errcode = 'P0002';
      end if;
      if v_product.stock_quantity < v_total_quantity
        or (cardinality(v_product.color_options) > 0
          and (v_color is null or not (v_color = any(v_product.color_options))))
        or (cardinality(v_product.color_options) = 0 and v_color is not null)
        or (cardinality(v_product.size_options) > 0
          and (v_size is null or not (v_size = any(v_product.size_options))))
        or (cardinality(v_product.size_options) = 0 and v_size is not null)
      then
        raise exception 'product unavailable or selected options are no longer available' using errcode = 'P0002';
      end if;
      v_selected_options := jsonb_strip_nulls(jsonb_build_object('color', v_color, 'size', v_size));
      v_unit_price := v_product.price_kobo;
    end if;

    v_line_total := v_unit_price * v_quantity;
    v_commission := (v_line_total * v_commission_bps) / 10000;
    v_vendor_subtotal := v_line_total - v_commission;

    insert into public.order_items (
      order_id, product_id, variant_id, vendor_id, product_name,
      unit_price_kobo, quantity, line_total_kobo,
      vendor_subtotal_kobo, commission_kobo, selected_options
    )
    values (
      v_order_id, v_product.id, v_variant_id, v_product.vendor_id, v_product.name,
      v_unit_price, v_quantity, v_line_total,
      v_vendor_subtotal, v_commission, v_selected_options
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
  v_variant_stock integer;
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
  if auth.role() is distinct from 'service_role' then
    raise exception 'verified payment confirmation is restricted to the server' using errcode = '42501';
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
    select oi.product_id, oi.variant_id, sum(oi.quantity)::integer as quantity
    from public.order_items as oi
    where oi.order_id = v_order.id
    group by oi.product_id, oi.variant_id
    order by oi.product_id, oi.variant_id
  loop
    select p.stock_quantity, p.status, v.verification_status
    into v_stock, v_product_status, v_vendor_status
    from public.products as p
    left join public.vendor_profiles as v on v.user_id = p.vendor_id
    where p.id = v_item.product_id
    for update of p;

    if not found or v_product_status <> 'live' or v_vendor_status is distinct from 'approved' then
      v_stock_conflict := true;
      exit;
    end if;
    if v_item.variant_id is not null then
      select stock_quantity into v_variant_stock
      from public.product_variants
      where id = v_item.variant_id and product_id = v_item.product_id and is_active
      for update;
      if not found or v_variant_stock < v_item.quantity then
        v_stock_conflict := true;
        exit;
      end if;
    elsif v_stock < v_item.quantity then
      v_stock_conflict := true;
      exit;
    end if;
  end loop;

  if not v_stock_conflict then
    for v_item in
      select oi.product_id, oi.variant_id, sum(oi.quantity)::integer as quantity
      from public.order_items as oi
      where oi.order_id = v_order.id
      group by oi.product_id, oi.variant_id
      order by oi.product_id, oi.variant_id
    loop
      if v_item.variant_id is not null then
        update public.product_variants
        set stock_quantity = stock_quantity - v_item.quantity
        where id = v_item.variant_id;
      else
        update public.products
        set stock_quantity = stock_quantity - v_item.quantity
        where id = v_item.product_id;
      end if;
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

revoke all on function public.create_checkout_order(jsonb, jsonb, text) from public, anon, authenticated;
grant execute on function public.create_checkout_order(jsonb, jsonb, text) to authenticated;
revoke all on function public.confirm_paystack_payment(text, bigint, text) from public, anon, authenticated;
grant execute on function public.confirm_paystack_payment(text, bigint, text) to service_role;

create or replace function public.restock_order_variants_on_refund()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.payment_status = 'paid'
    and new.payment_status = 'refunded'
    and old.stock_conflict = false
  then
    update public.product_variants as pv
    set stock_quantity = pv.stock_quantity + refunded.quantity
    from (
      select oi.variant_id, sum(oi.quantity)::integer as quantity
      from public.order_items as oi
      where oi.order_id = new.id and oi.variant_id is not null
      group by oi.variant_id
    ) as refunded
    where pv.id = refunded.variant_id;
  end if;
  return new;
end;
$$;

create trigger restock_order_variants_on_refund
  after update of payment_status on public.orders
  for each row execute function public.restock_order_variants_on_refund();

revoke all on function public.restock_order_variants_on_refund() from public, anon, authenticated;

create or replace function public.restock_returned_variants()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.request_type = 'return'
    and old.status = 'approved'
    and new.status = 'refund_pending'
  then
    update public.product_variants as pv
    set stock_quantity = pv.stock_quantity + returned.quantity
    from (
      select oi.variant_id, sum(ri.quantity)::integer as quantity
      from public.customer_order_request_items as ri
      join public.order_items as oi on oi.id = ri.order_item_id
      where ri.request_id = new.id and oi.variant_id is not null
      group by oi.variant_id
    ) as returned
    where pv.id = returned.variant_id;
  end if;
  return new;
end;
$$;

create trigger restock_returned_variants
  after update of status on public.customer_order_requests
  for each row execute function public.restock_returned_variants();

revoke all on function public.restock_returned_variants() from public, anon, authenticated;

create or replace function public.update_vendor_product_stock(
  p_product_id uuid,
  p_stock_quantity integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or auth.role() is distinct from 'authenticated' then
    raise exception 'sign in as a vendor to update stock' using errcode = '42501';
  end if;
  if p_stock_quantity is null or p_stock_quantity not between 0 and 999999 then
    raise exception 'stock quantity must be between 0 and 999999' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.vendor_profiles
    where user_id = auth.uid() and verification_status = 'approved'
  ) then
    raise exception 'approved vendor account required' using errcode = '42501';
  end if;
  if exists (
    select 1 from public.product_variants
    where product_id = p_product_id and is_active
  ) then
    raise exception 'manage stock on each product variant' using errcode = '22023';
  end if;

  update public.products
  set stock_quantity = p_stock_quantity
  where id = p_product_id
    and vendor_id = auth.uid()
    and status in ('draft', 'pending', 'live', 'rejected');
  if not found then
    raise exception 'product not found or cannot be updated' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.update_vendor_product_stock(uuid, integer) from public, anon, authenticated;
grant execute on function public.update_vendor_product_stock(uuid, integer) to authenticated;

notify pgrst, 'reload schema';

commit;
