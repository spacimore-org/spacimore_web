create table if not exists public.voucher_campaigns (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  discount_type text not null check (discount_type in ('fixed', 'percentage')),
  discount_value integer not null check (discount_value > 0),
  minimum_subtotal_kobo bigint not null default 0 check (minimum_subtotal_kobo >= 0),
  maximum_discount_kobo bigint,
  total_usage_limit integer,
  per_customer_limit integer not null default 1 check (per_customer_limit > 0),
  starts_at timestamptz not null default now(),
  expires_at timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.voucher_usage (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.voucher_campaigns (id) on delete restrict,
  customer_id uuid not null references auth.users (id) on delete cascade,
  order_id uuid references public.orders (id) on delete set null,
  status text not null check (status in ('reserved', 'used', 'cancelled')) default 'reserved',
  discount_kobo bigint not null check (discount_kobo >= 0),
  created_at timestamptz not null default now(),
  used_at timestamptz,
  cancelled_at timestamptz
);

create unique index if not exists voucher_usage_active_order_idx
  on public.voucher_usage (order_id)
  where order_id is not null and status in ('reserved', 'used');

create index if not exists voucher_usage_campaign_status_idx
  on public.voucher_usage (campaign_id, status);
create index if not exists voucher_usage_customer_idx
  on public.voucher_usage (customer_id, created_at desc);

alter table public.voucher_campaigns enable row level security;
alter table public.voucher_usage enable row level security;

revoke all on table public.voucher_campaigns, public.voucher_usage from anon, authenticated;
grant select on table public.voucher_usage to authenticated;

drop policy if exists "Customers can read their voucher usage" on public.voucher_usage;
create policy "Customers can read their voucher usage"
  on public.voucher_usage for select to authenticated
  using (customer_id = (select auth.uid()));

alter table public.orders
  add column if not exists voucher_code text,
  add column if not exists voucher_discount_kobo bigint not null default 0
    check (voucher_discount_kobo >= 0);

create or replace function public.validate_customer_voucher(
  p_code text,
  p_subtotal_kobo bigint
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_campaign public.voucher_campaigns%rowtype;
  v_discount bigint;
  v_used_count integer;
  v_code text := upper(btrim(coalesce(p_code, '')));
begin
  if auth.uid() is null then
    raise exception 'sign in required' using errcode = '42501';
  end if;
  if v_code = '' or p_subtotal_kobo is null or p_subtotal_kobo < 0 then
    raise exception 'invalid voucher request' using errcode = '22023';
  end if;

  select * into v_campaign
  from public.voucher_campaigns
  where upper(code) = v_code
  for update;

  if not found or not v_campaign.is_active then
    raise exception 'voucher is invalid or inactive' using errcode = 'P0002';
  end if;
  if v_campaign.starts_at > now() or (v_campaign.expires_at is not null and v_campaign.expires_at < now()) then
    raise exception 'voucher is not currently available' using errcode = '22023';
  end if;
  if p_subtotal_kobo < v_campaign.minimum_subtotal_kobo then
    raise exception 'voucher minimum spend not met' using errcode = '22023';
  end if;

  select count(*) into v_used_count
  from public.voucher_usage
  where campaign_id = v_campaign.id
    and status in ('reserved', 'used');
  if v_campaign.total_usage_limit is not null and v_used_count >= v_campaign.total_usage_limit then
    raise exception 'voucher usage limit reached' using errcode = '22023';
  end if;

  select count(*) into v_used_count
  from public.voucher_usage
  where campaign_id = v_campaign.id
    and customer_id = auth.uid()
    and status in ('reserved', 'used');
  if v_used_count >= v_campaign.per_customer_limit then
    raise exception 'voucher has already been used' using errcode = '22023';
  end if;

  if v_campaign.discount_type = 'fixed' then
    v_discount := least(v_campaign.discount_value, p_subtotal_kobo);
  else
    v_discount := (p_subtotal_kobo * v_campaign.discount_value) / 10000;
    if v_campaign.maximum_discount_kobo is not null then
      v_discount := least(v_discount, v_campaign.maximum_discount_kobo);
    end if;
  end if;

  return jsonb_build_object(
    'code', v_campaign.code,
    'discount_type', v_campaign.discount_type,
    'discount_value', v_campaign.discount_value,
    'discount_kobo', v_discount
  );
end;
$$;

create or replace function public.apply_customer_voucher(
  p_order_id uuid,
  p_code text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_campaign public.voucher_campaigns%rowtype;
  v_discount bigint;
  v_used_count integer;
  v_code text := upper(btrim(coalesce(p_code, '')));
begin
  if auth.uid() is null then
    raise exception 'sign in required' using errcode = '42501';
  end if;
  select * into v_order
  from public.orders
  where id = p_order_id and buyer_id = auth.uid()
  for update;
  if not found or v_order.payment_status <> 'pending' then
    raise exception 'order is not available for voucher use' using errcode = 'P0002';
  end if;
  if v_code = '' then
    raise exception 'voucher code is required' using errcode = '22023';
  end if;

  select * into v_campaign
  from public.voucher_campaigns
  where upper(code) = v_code
  for update;
  if not found or not v_campaign.is_active then
    raise exception 'voucher is invalid or inactive' using errcode = 'P0002';
  end if;
  if v_campaign.starts_at > now() or (v_campaign.expires_at is not null and v_campaign.expires_at < now()) then
    raise exception 'voucher is not currently available' using errcode = '22023';
  end if;
  if v_order.subtotal_kobo < v_campaign.minimum_subtotal_kobo then
    raise exception 'voucher minimum spend not met' using errcode = '22023';
  end if;

  select count(*) into v_used_count
  from public.voucher_usage
  where campaign_id = v_campaign.id and status in ('reserved', 'used');
  if v_campaign.total_usage_limit is not null and v_used_count >= v_campaign.total_usage_limit then
    raise exception 'voucher usage limit reached' using errcode = '22023';
  end if;

  select count(*) into v_used_count
  from public.voucher_usage
  where campaign_id = v_campaign.id
    and customer_id = auth.uid()
    and status in ('reserved', 'used');
  if v_used_count >= v_campaign.per_customer_limit then
    raise exception 'voucher has already been used' using errcode = '22023';
  end if;

  if v_campaign.discount_type = 'fixed' then
    v_discount := least(v_campaign.discount_value, v_order.subtotal_kobo);
  else
    v_discount := (v_order.subtotal_kobo * v_campaign.discount_value) / 10000;
    if v_campaign.maximum_discount_kobo is not null then
      v_discount := least(v_discount, v_campaign.maximum_discount_kobo);
    end if;
  end if;

  update public.orders
  set voucher_code = v_campaign.code,
      voucher_discount_kobo = v_discount,
      total_kobo = greatest(v_order.subtotal_kobo + v_order.delivery_fee_kobo - v_discount, 0)
  where id = v_order.id;

  insert into public.voucher_usage (
    campaign_id, customer_id, order_id, status, discount_kobo
  )
  values (
    v_campaign.id, auth.uid(), v_order.id, 'reserved', v_discount
  )
  on conflict (order_id) where order_id is not null and status in ('reserved', 'used')
  do update set
    campaign_id = excluded.campaign_id,
    discount_kobo = excluded.discount_kobo,
    status = 'reserved';

  return jsonb_build_object(
    'code', v_campaign.code,
    'discount_kobo', v_discount,
    'total_kobo', greatest(v_order.subtotal_kobo + v_order.delivery_fee_kobo - v_discount, 0)
  );
end;
$$;

create or replace function public.remove_customer_voucher(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
begin
  select * into v_order
  from public.orders
  where id = p_order_id and buyer_id = auth.uid()
  for update;
  if not found or v_order.payment_status <> 'pending' then
    raise exception 'order is not available for voucher changes' using errcode = 'P0002';
  end if;

  update public.voucher_usage
  set status = 'cancelled', cancelled_at = now()
  where order_id = p_order_id and status = 'reserved';

  update public.orders
  set voucher_code = null,
      voucher_discount_kobo = 0,
      total_kobo = subtotal_kobo + delivery_fee_kobo
  where id = p_order_id;
end;
$$;

create or replace function public.get_customer_vouchers()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(row_to_json(result) order by result.created_at desc), '[]'::jsonb)
  from (
    select u.id, c.code, c.discount_type, c.discount_value,
      u.status, u.discount_kobo, u.created_at, u.used_at, u.cancelled_at
    from public.voucher_usage u
    join public.voucher_campaigns c on c.id = u.campaign_id
    where u.customer_id = auth.uid()
  ) result;
$$;

create or replace function public.admin_create_voucher(
  p_code text,
  p_discount_type text,
  p_discount_value integer,
  p_minimum_subtotal_kobo bigint default 0,
  p_maximum_discount_kobo bigint default null,
  p_total_usage_limit integer default null,
  p_per_customer_limit integer default 1,
  p_starts_at timestamptz default now(),
  p_expires_at timestamptz default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not public.admin_has_permission('dashboard.ecommerce.read') then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if p_code is null or upper(btrim(p_code)) !~ '^[A-Z0-9][A-Z0-9_-]{2,31}$' then
    raise exception 'invalid voucher code' using errcode = '22023';
  end if;
  if p_discount_type not in ('fixed', 'percentage') or p_discount_value <= 0 then
    raise exception 'invalid voucher discount' using errcode = '22023';
  end if;
  if p_discount_type = 'fixed' and p_discount_value > 9007199254740991 then
    raise exception 'invalid fixed voucher discount' using errcode = '22023';
  end if;
  if p_discount_type = 'percentage' and p_discount_value > 10000 then
    raise exception 'percentage discount cannot exceed 100 percent' using errcode = '22023';
  end if;
  if p_minimum_subtotal_kobo < 0
    or (p_maximum_discount_kobo is not null and p_maximum_discount_kobo < 0)
    or (p_total_usage_limit is not null and p_total_usage_limit < 1)
    or p_per_customer_limit < 1
    or (p_expires_at is not null and p_expires_at <= p_starts_at)
  then
    raise exception 'invalid voucher limits' using errcode = '22023';
  end if;

  insert into public.voucher_campaigns (
    code, discount_type, discount_value, minimum_subtotal_kobo,
    maximum_discount_kobo, total_usage_limit, per_customer_limit,
    starts_at, expires_at
  )
  values (
    upper(btrim(p_code)), p_discount_type, p_discount_value, p_minimum_subtotal_kobo,
    p_maximum_discount_kobo, p_total_usage_limit, p_per_customer_limit,
    p_starts_at, p_expires_at
  )
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.admin_set_voucher_active(p_id uuid, p_is_active boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.admin_has_permission('dashboard.ecommerce.read') then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  update public.voucher_campaigns set is_active = p_is_active, updated_at = now() where id = p_id;
  if not found then raise exception 'voucher not found' using errcode = 'P0002'; end if;
end;
$$;

create or replace function public.admin_list_vouchers()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(row_to_json(result) order by result.created_at desc), '[]'::jsonb)
  from (
    select c.*, coalesce((
      select count(*) from public.voucher_usage u
      where u.campaign_id = c.id and u.status in ('reserved', 'used')
    ), 0)::integer as active_usage_count
    from public.voucher_campaigns c
  ) result
  where public.admin_has_permission('dashboard.ecommerce.read');
$$;

revoke all on function public.validate_customer_voucher(text, bigint) from public, anon;
revoke all on function public.apply_customer_voucher(uuid, text) from public, anon;
revoke all on function public.remove_customer_voucher(uuid) from public, anon;
revoke all on function public.get_customer_vouchers() from public, anon;
revoke all on function public.admin_create_voucher(text, text, integer, bigint, bigint, integer, integer, timestamptz, timestamptz) from public, anon, authenticated;
revoke all on function public.admin_set_voucher_active(uuid, boolean) from public, anon, authenticated;
revoke all on function public.admin_list_vouchers() from public, anon, authenticated;

grant execute on function public.validate_customer_voucher(text, bigint) to authenticated;
grant execute on function public.apply_customer_voucher(uuid, text) to authenticated;
grant execute on function public.remove_customer_voucher(uuid) to authenticated;
grant execute on function public.get_customer_vouchers() to authenticated;
grant execute on function public.admin_create_voucher(text, text, integer, bigint, bigint, integer, integer, timestamptz, timestamptz) to authenticated;
grant execute on function public.admin_set_voucher_active(uuid, boolean) to authenticated;
grant execute on function public.admin_list_vouchers() to authenticated;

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
  v_order public.orders%rowtype;
begin
  select * into v_order
  from public.orders
  where paystack_reference = p_reference
  for update;
  if not found then raise exception 'order not found' using errcode = 'P0002'; end if;
  if auth.role() <> 'service_role' and auth.uid() is distinct from v_order.buyer_id then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  update public.voucher_usage
  set status = 'cancelled', cancelled_at = now()
  where order_id = v_order.id and status = 'reserved';
  update public.orders
  set payment_status = 'failed',
      payment_failure_reason = left(coalesce(nullif(btrim(p_reason), ''), 'Payment was not completed.'), 200)
  where id = v_order.id and payment_status = 'pending';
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
  if not found then raise exception 'order not found' using errcode = 'P0002'; end if;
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
    from public.order_items oi
    where oi.order_id = v_order.id
    group by oi.product_id, oi.variant_id
  loop
    select p.stock_quantity, p.status, v.verification_status
    into v_stock, v_product_status, v_vendor_status
    from public.products p
    left join public.vendor_profiles v on v.user_id = p.vendor_id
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
      if not found or v_variant_stock < v_item.quantity then v_stock_conflict := true; exit; end if;
    elsif v_stock < v_item.quantity then
      v_stock_conflict := true;
      exit;
    end if;
  end loop;

  if not v_stock_conflict then
    for v_item in
      select oi.product_id, oi.variant_id, sum(oi.quantity)::integer as quantity
      from public.order_items oi
      where oi.order_id = v_order.id
      group by oi.product_id, oi.variant_id
    loop
      if v_item.variant_id is not null then
        update public.product_variants set stock_quantity = stock_quantity - v_item.quantity where id = v_item.variant_id;
      else
        update public.products set stock_quantity = stock_quantity - v_item.quantity where id = v_item.product_id;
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

  update public.voucher_usage
  set status = 'used', used_at = now()
  where order_id = v_order.id and status = 'reserved';

  return jsonb_build_object('payment_status', 'paid', 'stock_conflict', v_stock_conflict);
end;
$$;

notify pgrst, 'reload schema';
