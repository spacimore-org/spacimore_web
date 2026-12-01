create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references auth.users (id) on delete restrict,
  status text not null default 'pending'
    check (status in ('pending', 'paid', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded')),
  subtotal_kobo bigint not null check (subtotal_kobo >= 0),
  commission_kobo bigint not null default 0 check (commission_kobo >= 0),
  total_kobo bigint not null check (total_kobo >= 0),
  currency text not null default 'NGN',
  delivery_address jsonb not null,
  paystack_reference text unique,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  product_id uuid references public.products (id) on delete set null,
  vendor_id uuid references public.vendor_profiles (user_id) on delete set null,
  product_name text not null,
  unit_price_kobo bigint not null check (unit_price_kobo >= 0),
  quantity integer not null check (quantity > 0),
  line_total_kobo bigint not null check (line_total_kobo >= 0),
  vendor_subtotal_kobo bigint not null check (vendor_subtotal_kobo >= 0),
  commission_kobo bigint not null check (commission_kobo >= 0)
);

create table if not exists public.platform_settings (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);

insert into public.platform_settings (key, value)
values ('marketplace_commission_bps', '1000')
on conflict (key) do nothing;

create index if not exists orders_buyer_idx on public.orders (buyer_id, created_at desc);
create index if not exists order_items_order_idx on public.order_items (order_id);
create index if not exists order_items_vendor_idx on public.order_items (vendor_id);

alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.platform_settings enable row level security;

revoke all on public.orders, public.order_items, public.platform_settings from anon, authenticated;
grant select on public.orders to authenticated;
grant select on public.order_items to authenticated;

drop policy if exists "Customers can read their orders" on public.orders;
create policy "Customers can read their orders"
  on public.orders for select to authenticated
  using ((select auth.uid()) = buyer_id);

drop policy if exists "Customers can read their order items" on public.order_items;
create policy "Customers can read their order_items"
  on public.order_items for select to authenticated
  using (exists (
    select 1 from public.orders o
    where o.id = order_items.order_id and o.buyer_id = (select auth.uid())
  ));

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
  if auth.uid() is null then
    raise exception 'sign in required' using errcode = '42501';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'cart is empty' using errcode = '22023';
  end if;
  if p_delivery_address is null or jsonb_typeof(p_delivery_address) <> 'object' then
    raise exception 'delivery address is required' using errcode = '22023';
  end if;

  select value::bigint into v_commission_bps
  from public.platform_settings
  where key = 'marketplace_commission_bps';
  v_commission_bps := coalesce(v_commission_bps, 1000);

  insert into public.orders (
    buyer_id, subtotal_kobo, commission_kobo, total_kobo, delivery_address, paystack_reference
  )
  values (auth.uid(), 0, 0, 0, p_delivery_address, nullif(p_paystack_reference, ''))
  returning id into v_order_id;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    if v_item->>'product_id' is null or v_item->>'quantity' is null then
      raise exception 'invalid cart item' using errcode = '22023';
    end if;

    v_quantity := (v_item->>'quantity')::integer;
    if v_quantity < 1 or v_quantity > 100 then
      raise exception 'invalid quantity' using errcode = '22023';
    end if;

    select p.id, p.name, p.price_kobo, p.stock_quantity, p.vendor_id
    into v_product
    from public.products p
    join public.vendor_profiles v on v.user_id = p.vendor_id
    where p.id = (v_item->>'product_id')::uuid
      and p.status = 'live'
      and p.stock_quantity >= v_quantity
      and v.verification_status = 'approved';

    if v_product.id is null then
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

    update public.products
    set stock_quantity = stock_quantity - v_quantity
    where id = v_product.id
      and status = 'live';
  end loop;

  update public.orders
  set subtotal_kobo = v_subtotal,
      commission_kobo = v_total_commission,
      total_kobo = v_subtotal
  where id = v_order_id;

  return v_order_id;
end;
$$;

revoke all on function public.create_checkout_order(jsonb, jsonb, text) from public, anon;
grant execute on function public.create_checkout_order(jsonb, jsonb, text) to authenticated;
