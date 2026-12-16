-- Merchant warehousing, fulfilment, inbound stock processing and stock locations.
-- All monetary values remain in integer NGN kobo.

begin;

alter table public.merchant_subscriptions
  drop constraint if exists merchant_subscriptions_status_check;
alter table public.merchant_subscriptions
  add constraint merchant_subscriptions_status_check
  check (status in ('pending', 'active', 'past_due', 'expired', 'cancelled', 'failed'));

create table if not exists public.warehouse_hubs (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (char_length(btrim(code)) between 2 and 40),
  name text not null check (char_length(btrim(name)) between 2 and 160),
  address jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.merchant_warehouse_inventory (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.vendor_profiles (user_id) on delete cascade,
  product_id uuid references public.products (id) on delete set null,
  hub_id uuid references public.warehouse_hubs (id) on delete restrict,
  sku text not null,
  barcode text,
  quantity integer not null default 0 check (quantity >= 0),
  reserved_quantity integer not null default 0 check (reserved_quantity >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint merchant_warehouse_inventory_quantity_reserve_check
    check (reserved_quantity <= quantity),
  constraint merchant_warehouse_inventory_location_unique
    unique (vendor_id, sku, hub_id)
);

create table if not exists public.merchant_inbound_shipments (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.vendor_profiles (user_id) on delete cascade,
  reference_number text not null unique,
  status text not null default 'requested'
    check (status in ('requested', 'in_transit', 'received', 'qc_pending', 'processing', 'completed', 'cancelled')),
  declared_weight_kg numeric(12,3) check (declared_weight_kg is null or declared_weight_kg >= 0),
  verified_weight_kg numeric(12,3) check (verified_weight_kg is null or verified_weight_kg >= 0),
  notes text,
  received_by uuid references auth.users (id) on delete set null,
  received_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.merchant_inbound_items (
  id uuid primary key default gen_random_uuid(),
  inbound_shipment_id uuid not null references public.merchant_inbound_shipments (id) on delete cascade,
  product_id uuid references public.products (id) on delete set null,
  sku text not null,
  expected_quantity integer not null check (expected_quantity >= 0),
  received_quantity integer not null default 0 check (received_quantity >= 0),
  accepted_quantity integer not null default 0 check (accepted_quantity >= 0),
  rejected_quantity integer not null default 0 check (rejected_quantity >= 0),
  damaged_quantity integer not null default 0 check (damaged_quantity >= 0),
  barcode text,
  qc_status text not null default 'pending'
    check (qc_status in ('pending', 'passed', 'failed', 'partial')),
  qc_notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.merchant_inbound_events (
  id uuid primary key default gen_random_uuid(),
  inbound_shipment_id uuid not null references public.merchant_inbound_shipments (id) on delete cascade,
  status text not null,
  description text not null check (char_length(description) between 1 and 1000),
  actor_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.merchant_fulfilment_jobs (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.vendor_profiles (user_id) on delete cascade,
  order_id uuid not null references public.orders (id) on delete restrict,
  shipment_id uuid references public.shipments (id) on delete set null,
  hub_id uuid references public.warehouse_hubs (id) on delete restrict,
  status text not null default 'awaiting_picking'
    check (status in (
      'awaiting_picking', 'picking', 'packed', 'ready_for_dispatch',
      'dispatched', 'completed', 'cancelled'
    )),
  picking_started_at timestamptz,
  packed_at timestamptz,
  ready_at timestamptz,
  dispatched_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint merchant_fulfilment_job_order_unique unique (vendor_id, order_id)
);

create table if not exists public.merchant_fulfilment_activity (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.merchant_fulfilment_jobs (id) on delete cascade,
  status text not null,
  description text not null check (char_length(description) between 1 and 1000),
  actor_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.merchant_stock_transfers (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.vendor_profiles (user_id) on delete cascade,
  source_hub_id uuid not null references public.warehouse_hubs (id) on delete restrict,
  destination_hub_id uuid not null references public.warehouse_hubs (id) on delete restrict,
  status text not null default 'draft'
    check (status in ('draft', 'in_transit', 'received', 'cancelled')),
  reference_number text not null unique,
  dispatched_at timestamptz,
  received_at timestamptz,
  received_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint merchant_stock_transfer_hubs_check
    check (source_hub_id <> destination_hub_id)
);

create table if not exists public.merchant_stock_transfer_items (
  id uuid primary key default gen_random_uuid(),
  transfer_id uuid not null references public.merchant_stock_transfers (id) on delete cascade,
  inventory_id uuid not null references public.merchant_warehouse_inventory (id) on delete restrict,
  sku text not null,
  quantity integer not null check (quantity > 0),
  created_at timestamptz not null default now()
);

create table if not exists public.merchant_stock_movements (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.vendor_profiles (user_id) on delete cascade,
  inventory_id uuid references public.merchant_warehouse_inventory (id) on delete set null,
  hub_id uuid references public.warehouse_hubs (id) on delete set null,
  sku text not null,
  movement_type text not null
    check (movement_type in (
      'inbound_received', 'inbound_rejected', 'inventory_adjustment',
      'transfer_out', 'transfer_in', 'fulfilment_reserved', 'fulfilment_completed'
    )),
  quantity_delta integer not null,
  reference_type text,
  reference_id uuid,
  notes text,
  actor_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.merchant_operational_pricing (
  id uuid primary key default gen_random_uuid(),
  setting_key text not null unique,
  amount_kobo bigint not null check (amount_kobo >= 0),
  currency text not null default 'NGN' check (currency = 'NGN'),
  confirmed boolean not null default false,
  effective_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into public.merchant_operational_pricing
  (setting_key, amount_kobo, currency, confirmed)
values ('premium_inbound_processing_per_kg_kobo', 198000, 'NGN', true)
on conflict (setting_key) do nothing;

create table if not exists public.merchant_operational_charges (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.vendor_profiles (user_id) on delete cascade,
  inbound_shipment_id uuid references public.merchant_inbound_shipments (id) on delete set null,
  charge_type text not null check (charge_type in ('inbound_processing')),
  billable_weight_kg numeric(12,3) not null check (billable_weight_kg >= 0),
  rate_kobo_per_kg bigint not null check (rate_kobo_per_kg >= 0),
  amount_kobo bigint not null check (amount_kobo >= 0),
  currency text not null default 'NGN' check (currency = 'NGN'),
  status text not null default 'preview'
    check (status in ('preview', 'pending', 'paid', 'waived', 'cancelled')),
  confirmed_by uuid references auth.users (id) on delete set null,
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists merchant_inventory_vendor_hub_idx
  on public.merchant_warehouse_inventory (vendor_id, hub_id);
create index if not exists merchant_inventory_sku_idx
  on public.merchant_warehouse_inventory (vendor_id, sku);
create index if not exists merchant_inbound_vendor_status_idx
  on public.merchant_inbound_shipments (vendor_id, status, created_at desc);
create index if not exists merchant_fulfilment_vendor_status_idx
  on public.merchant_fulfilment_jobs (vendor_id, status, created_at desc);
create index if not exists merchant_stock_transfer_vendor_status_idx
  on public.merchant_stock_transfers (vendor_id, status, created_at desc);
create index if not exists merchant_stock_movement_vendor_created_idx
  on public.merchant_stock_movements (vendor_id, created_at desc);
create unique index if not exists merchant_operational_charge_inbound_unique
  on public.merchant_operational_charges (vendor_id, inbound_shipment_id, charge_type)
  where inbound_shipment_id is not null;

alter table public.warehouse_hubs enable row level security;
alter table public.merchant_warehouse_inventory enable row level security;
alter table public.merchant_inbound_shipments enable row level security;
alter table public.merchant_inbound_items enable row level security;
alter table public.merchant_inbound_events enable row level security;
alter table public.merchant_fulfilment_jobs enable row level security;
alter table public.merchant_fulfilment_activity enable row level security;
alter table public.merchant_stock_transfers enable row level security;
alter table public.merchant_stock_transfer_items enable row level security;
alter table public.merchant_stock_movements enable row level security;
alter table public.merchant_operational_pricing enable row level security;
alter table public.merchant_operational_charges enable row level security;

revoke all on table
  public.warehouse_hubs,
  public.merchant_warehouse_inventory,
  public.merchant_inbound_shipments,
  public.merchant_inbound_items,
  public.merchant_inbound_events,
  public.merchant_fulfilment_jobs,
  public.merchant_fulfilment_activity,
  public.merchant_stock_transfers,
  public.merchant_stock_transfer_items,
  public.merchant_stock_movements,
  public.merchant_operational_pricing,
  public.merchant_operational_charges
  from anon, authenticated;

grant select on public.warehouse_hubs to authenticated;
grant select on public.merchant_warehouse_inventory to authenticated;
grant select on public.merchant_inbound_shipments to authenticated;
grant select on public.merchant_inbound_items to authenticated;
grant select on public.merchant_inbound_events to authenticated;
grant select on public.merchant_fulfilment_jobs to authenticated;
grant select on public.merchant_fulfilment_activity to authenticated;
grant select on public.merchant_stock_transfers to authenticated;
grant select on public.merchant_stock_transfer_items to authenticated;
grant select on public.merchant_stock_movements to authenticated;
grant select on public.merchant_operational_charges to authenticated;

drop policy if exists "Warehouse hubs are readable by authenticated staff and merchants" on public.warehouse_hubs;
create policy "Warehouse hubs are readable by authenticated staff and merchants"
  on public.warehouse_hubs for select to authenticated
  using (is_active and (public.admin_has_permission('warehousing.read') or public.admin_has_permission('shipments.read')));

drop policy if exists "Merchants read their warehouse inventory" on public.merchant_warehouse_inventory;
create policy "Merchants read their warehouse inventory"
  on public.merchant_warehouse_inventory for select to authenticated
  using (vendor_id = (select auth.uid()) or public.admin_has_permission('warehousing.read'));

drop policy if exists "Merchants read their inbound shipments" on public.merchant_inbound_shipments;
create policy "Merchants read their inbound shipments"
  on public.merchant_inbound_shipments for select to authenticated
  using (vendor_id = (select auth.uid()) or public.admin_has_permission('warehousing.read'));

drop policy if exists "Merchants read their inbound items" on public.merchant_inbound_items;
create policy "Merchants read their inbound items"
  on public.merchant_inbound_items for select to authenticated
  using (
    exists (
      select 1 from public.merchant_inbound_shipments s
      where s.id = inbound_shipment_id
        and (s.vendor_id = (select auth.uid()) or public.admin_has_permission('warehousing.read'))
    )
  );

drop policy if exists "Merchants read their inbound events" on public.merchant_inbound_events;
create policy "Merchants read their inbound events"
  on public.merchant_inbound_events for select to authenticated
  using (
    exists (
      select 1 from public.merchant_inbound_shipments s
      where s.id = inbound_shipment_id
        and (s.vendor_id = (select auth.uid()) or public.admin_has_permission('warehousing.read'))
    )
  );

drop policy if exists "Merchants read their fulfilment jobs" on public.merchant_fulfilment_jobs;
create policy "Merchants read their fulfilment jobs"
  on public.merchant_fulfilment_jobs for select to authenticated
  using (vendor_id = (select auth.uid()) or public.admin_has_permission('warehousing.read'));

drop policy if exists "Merchants read their fulfilment activity" on public.merchant_fulfilment_activity;
create policy "Merchants read their fulfilment activity"
  on public.merchant_fulfilment_activity for select to authenticated
  using (
    exists (
      select 1 from public.merchant_fulfilment_jobs j
      where j.id = job_id
        and (j.vendor_id = (select auth.uid()) or public.admin_has_permission('warehousing.read'))
    )
  );

drop policy if exists "Merchants read their stock transfers" on public.merchant_stock_transfers;
create policy "Merchants read their stock transfers"
  on public.merchant_stock_transfers for select to authenticated
  using (vendor_id = (select auth.uid()) or public.admin_has_permission('warehousing.read'));

drop policy if exists "Merchants read their transfer items" on public.merchant_stock_transfer_items;
create policy "Merchants read their transfer items"
  on public.merchant_stock_transfer_items for select to authenticated
  using (
    exists (
      select 1 from public.merchant_stock_transfers t
      where t.id = transfer_id
        and (t.vendor_id = (select auth.uid()) or public.admin_has_permission('warehousing.read'))
    )
  );

drop policy if exists "Merchants read their stock movements" on public.merchant_stock_movements;
create policy "Merchants read their stock movements"
  on public.merchant_stock_movements for select to authenticated
  using (vendor_id = (select auth.uid()) or public.admin_has_permission('warehousing.read'));

drop policy if exists "Merchants read their operational charges" on public.merchant_operational_charges;
create policy "Merchants read their operational charges"
  on public.merchant_operational_charges for select to authenticated
  using (vendor_id = (select auth.uid()) or public.admin_has_permission('warehousing.read'));

create or replace function public.admin_has_permission(p_permission text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  with resolved_staff_role as (
    select public.admin_current_staff_role() as role
  )
  select coalesce(
    case
      when p_permission in (
        'vendors.read', 'vendors.review', 'users.read', 'customers.directory.read',
        'customers.manage', 'customers.enforce', 'products.read', 'products.review',
        'orders.read', 'orders.requests.review', 'orders.returns.receive', 'orders.refunds.record',
        'orders.address.read', 'finance.read', 'vendor_earnings.read',
        'shipments.read', 'shipments.manage', 'shipments.address.read',
        'delivery_partners.manage', 'categories.manage', 'audit.read', 'staff.read', 'staff.manage',
        'warehousing.read', 'warehousing.manage', 'warehousing.pricing.manage'
      ) and role = 'super_admin' then true
      when p_permission in ('staff.read', 'staff.manage', 'audit.read', 'customers.manage', 'customers.enforce') then false
      when p_permission in ('customers.directory.read', 'users.read') then role in ('customer_support', 'support')
      when p_permission = 'orders.read' then role in ('operations', 'customer_support', 'support')
      when p_permission = 'orders.address.read' then role = 'operations'
      when p_permission = 'shipments.read' then role in ('operations', 'customer_support', 'support')
      when p_permission = 'shipments.address.read' then role = 'operations'
      when p_permission in ('shipments.manage', 'delivery_partners.manage') then role = 'operations'
      when p_permission in ('warehousing.read', 'warehousing.manage', 'warehousing.pricing.manage') then role = 'operations'
      when p_permission in ('finance.read', 'vendor_earnings.read') then role = 'finance'
      when p_permission in ('vendors.read', 'vendors.review') then role in ('vendor_manager', 'moderator', 'support')
      when p_permission in ('products.read') then role in ('catalog_manager', 'moderator', 'support')
      when p_permission in ('products.review', 'categories.manage') then role in ('catalog_manager', 'moderator')
      else false
    end,
    false
  )
  from resolved_staff_role;
$$;

revoke all on function public.admin_has_permission(text) from public, anon, authenticated;
grant execute on function public.admin_has_permission(text) to authenticated;

drop policy if exists "Warehouse hubs are readable by authenticated staff and merchants" on public.warehouse_hubs;
create policy "Warehouse hubs are readable by authenticated staff and merchants"
  on public.warehouse_hubs for select to authenticated
  using (is_active);

create or replace function public.merchant_get_active_tier()
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_tier text;
begin
  if auth.uid() is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;

  select plan_key
  into v_tier
  from public.merchant_subscriptions
  where vendor_id = auth.uid() and status = 'active'
  order by activated_at desc nulls last, created_at desc
  limit 1;

  return v_tier;
end;
$$;

create or replace function public.merchant_create_inbound_shipment(
  p_declared_weight_kg numeric,
  p_notes text,
  p_items jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tier text;
  v_id uuid;
  v_reference text;
  v_item jsonb;
begin
  if auth.uid() is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;
  v_tier := public.merchant_get_active_tier();
  if v_tier <> 'premium' then
    raise exception 'SFS Premium Merchant tier required' using errcode = '42501';
  end if;
  if p_declared_weight_kg is null or p_declared_weight_kg < 0 or p_declared_weight_kg > 100000
    or p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) < 1
  then
    raise exception 'invalid inbound shipment details' using errcode = '22023';
  end if;

  v_reference := 'SFS-IN-' || to_char(now(), 'YYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  insert into public.merchant_inbound_shipments (
    vendor_id, reference_number, status, declared_weight_kg, notes
  ) values (
    auth.uid(), v_reference, 'requested', p_declared_weight_kg,
    nullif(btrim(coalesce(p_notes, '')), '')
  ) returning id into v_id;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    if not (v_item ? 'sku')
      or char_length(btrim(coalesce(v_item->>'sku', ''))) not between 1 and 120
      or coalesce((v_item->>'quantity')::integer, 0) < 1
      or coalesce((v_item->>'quantity')::integer, 0) > 1000000
    then
      raise exception 'invalid inbound shipment item' using errcode = '22023';
    end if;

    insert into public.merchant_inbound_items (
      inbound_shipment_id, product_id, sku, expected_quantity
    ) values (
      v_id,
      nullif(v_item->>'product_id', '')::uuid,
      btrim(v_item->>'sku'),
      (v_item->>'quantity')::integer
    );
  end loop;

  insert into public.merchant_inbound_events (
    inbound_shipment_id, status, description, actor_id
  ) values (
    v_id, 'requested', 'Merchant submitted the inbound stock request.', auth.uid()
  );

  return jsonb_build_object('id', v_id, 'reference_number', v_reference);
end;
$$;

create or replace function public.merchant_preview_inbound_processing_charge(
  p_verified_weight_kg numeric
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_rate bigint;
  v_confirmed boolean;
  v_amount bigint;
begin
  if auth.uid() is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;
  if public.merchant_get_active_tier() <> 'premium' then
    raise exception 'SFS Premium Merchant tier required' using errcode = '42501';
  end if;
  if p_verified_weight_kg is null or p_verified_weight_kg < 0 or p_verified_weight_kg > 100000 then
    raise exception 'invalid verified weight' using errcode = '22023';
  end if;

  select amount_kobo, confirmed
  into v_rate, v_confirmed
  from public.merchant_operational_pricing
  where setting_key = 'premium_inbound_processing_per_kg_kobo';

  if v_rate is null or v_confirmed is not true then
    return jsonb_build_object(
      'confirmed', false,
      'rate_kobo_per_kg', null,
      'billable_weight_kg', p_verified_weight_kg,
      'amount_kobo', null,
      'currency', 'NGN'
    );
  end if;

  v_amount := round(p_verified_weight_kg * v_rate);
  return jsonb_build_object(
    'confirmed', true,
    'rate_kobo_per_kg', v_rate,
    'billable_weight_kg', p_verified_weight_kg,
    'amount_kobo', v_amount,
    'currency', 'NGN'
  );
end;
$$;

create or replace function public.merchant_get_warehousing_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_tier text;
  v_inventory_total bigint;
  v_pending_inbound bigint;
  v_awaiting_fulfilment bigint;
  v_processing_fulfilment bigint;
  v_completed_fulfilment bigint;
  v_outstanding_charges bigint;
begin
  if auth.uid() is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;
  v_tier := public.merchant_get_active_tier();

  select coalesce(sum(quantity - reserved_quantity), 0)
  into v_inventory_total
  from public.merchant_warehouse_inventory
  where vendor_id = auth.uid();

  select count(*) into v_pending_inbound
  from public.merchant_inbound_shipments
  where vendor_id = auth.uid()
    and status not in ('completed', 'cancelled');

  select count(*) into v_awaiting_fulfilment
  from public.merchant_fulfilment_jobs
  where vendor_id = auth.uid()
    and status = 'awaiting_picking';

  select count(*) into v_processing_fulfilment
  from public.merchant_fulfilment_jobs
  where vendor_id = auth.uid()
    and status in ('picking', 'packed', 'ready_for_dispatch', 'dispatched');

  select count(*) into v_completed_fulfilment
  from public.merchant_fulfilment_jobs
  where vendor_id = auth.uid()
    and status = 'completed';

  select coalesce(sum(amount_kobo), 0)
  into v_outstanding_charges
  from public.merchant_operational_charges
  where vendor_id = auth.uid()
    and status in ('preview', 'pending');

  return jsonb_build_object(
    'tier', v_tier,
    'stored_inventory', v_inventory_total,
    'pending_inbound_shipments', v_pending_inbound,
    'orders_awaiting_fulfilment', v_awaiting_fulfilment,
    'orders_in_fulfilment', v_processing_fulfilment,
    'completed_fulfilment', v_completed_fulfilment,
    'outstanding_operational_charges_kobo', v_outstanding_charges
  );
end;
$$;

create or replace function public.admin_list_merchant_warehousing()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.admin_has_permission('warehousing.read') then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'merchants', coalesce((
      select jsonb_agg(jsonb_build_object(
        'vendor_id', s.vendor_id,
        'plan_key', s.plan_key,
        'status', s.status
      ) order by s.updated_at desc)
      from public.merchant_subscriptions s
      where s.status = 'active'
    ), '[]'::jsonb),
    'hubs', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', h.id, 'code', h.code, 'name', h.name, 'is_active', h.is_active
      ) order by h.name)
      from public.warehouse_hubs h
    ), '[]'::jsonb),
    'inbound', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', i.id, 'vendor_id', i.vendor_id, 'reference_number', i.reference_number,
        'status', i.status, 'declared_weight_kg', i.declared_weight_kg,
        'verified_weight_kg', i.verified_weight_kg, 'created_at', i.created_at
      ) order by i.created_at desc)
      from public.merchant_inbound_shipments i
    ), '[]'::jsonb),
    'fulfilment', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', j.id, 'vendor_id', j.vendor_id, 'order_id', j.order_id,
        'status', j.status, 'hub_id', j.hub_id, 'created_at', j.created_at
      ) order by j.created_at desc)
      from public.merchant_fulfilment_jobs j
    ), '[]'::jsonb),
    'transfers', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', t.id, 'vendor_id', t.vendor_id, 'reference_number', t.reference_number,
        'status', t.status, 'source_hub_id', t.source_hub_id,
        'destination_hub_id', t.destination_hub_id, 'created_at', t.created_at
      ) order by t.created_at desc)
      from public.merchant_stock_transfers t
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function public.admin_receive_merchant_inbound(
  p_inbound_id uuid,
  p_verified_weight_kg numeric
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inbound public.merchant_inbound_shipments%rowtype;
begin
  if not public.admin_has_permission('warehousing.manage') then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if p_verified_weight_kg is null or p_verified_weight_kg < 0 or p_verified_weight_kg > 100000 then
    raise exception 'invalid verified weight' using errcode = '22023';
  end if;

  select * into v_inbound
  from public.merchant_inbound_shipments
  where id = p_inbound_id
  for update;
  if not found then
    raise exception 'inbound shipment not found' using errcode = 'P0002';
  end if;

  update public.merchant_inbound_shipments
  set status = 'qc_pending',
      verified_weight_kg = p_verified_weight_kg,
      received_by = auth.uid(),
      received_at = coalesce(received_at, now()),
      updated_at = now()
  where id = p_inbound_id;

  insert into public.merchant_inbound_events (
    inbound_shipment_id, status, description, actor_id
  ) values (
    p_inbound_id, 'qc_pending',
    'Stock received and verified. Quality-control inspection is pending.',
    auth.uid()
  );
end;
$$;

create or replace function public.admin_update_merchant_inbound_item(
  p_item_id uuid,
  p_received_quantity integer,
  p_accepted_quantity integer,
  p_rejected_quantity integer,
  p_damaged_quantity integer,
  p_barcode text,
  p_qc_notes text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_received integer;
  v_status text;
begin
  if not public.admin_has_permission('warehousing.manage') then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if p_received_quantity < 0 or p_accepted_quantity < 0 or p_rejected_quantity < 0
    or p_damaged_quantity < 0 or p_accepted_quantity + p_rejected_quantity + p_damaged_quantity <> p_received_quantity
  then
    raise exception 'QC quantities must reconcile to received quantity' using errcode = '22023';
  end if;

  v_status := case
    when p_rejected_quantity = 0 and p_damaged_quantity = 0 then 'passed'
    when p_accepted_quantity = 0 then 'failed'
    else 'partial'
  end;

  update public.merchant_inbound_items
  set received_quantity = p_received_quantity,
      accepted_quantity = p_accepted_quantity,
      rejected_quantity = p_rejected_quantity,
      damaged_quantity = p_damaged_quantity,
      barcode = nullif(btrim(coalesce(p_barcode, '')), ''),
      qc_status = v_status,
      qc_notes = nullif(btrim(coalesce(p_qc_notes, '')), '')
  where id = p_item_id;
  if not found then
    raise exception 'inbound item not found' using errcode = 'P0002';
  end if;
end;
$$;

create or replace function public.admin_allocate_merchant_inbound_item(
  p_item_id uuid,
  p_hub_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item public.merchant_inbound_items%rowtype;
  v_inbound public.merchant_inbound_shipments%rowtype;
  v_inventory_id uuid;
begin
  if not public.admin_has_permission('warehousing.manage') then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  select * into v_item from public.merchant_inbound_items where id = p_item_id for update;
  if not found then raise exception 'inbound item not found' using errcode = 'P0002'; end if;
  select * into v_inbound
  from public.merchant_inbound_shipments
  where id = v_item.inbound_shipment_id
  for update;

  if not exists (select 1 from public.warehouse_hubs where id = p_hub_id and is_active) then
    raise exception 'hub not found or inactive' using errcode = 'P0002';
  end if;
  if v_item.accepted_quantity < 1 then
    raise exception 'only accepted inventory can be allocated' using errcode = '22023';
  end if;

  insert into public.merchant_warehouse_inventory (
    vendor_id, product_id, hub_id, sku, barcode, quantity
  ) values (
    v_inbound.vendor_id, v_item.product_id, p_hub_id,
    v_item.sku, v_item.barcode, v_item.accepted_quantity
  )
  on conflict (vendor_id, sku, hub_id)
  do update set
    barcode = coalesce(excluded.barcode, public.merchant_warehouse_inventory.barcode),
    quantity = public.merchant_warehouse_inventory.quantity + excluded.quantity,
    updated_at = now()
  returning id into v_inventory_id;

  insert into public.merchant_stock_movements (
    vendor_id, inventory_id, hub_id, sku, movement_type,
    quantity_delta, reference_type, reference_id, notes, actor_id
  ) values (
    v_inbound.vendor_id, v_inventory_id, p_hub_id, v_item.sku,
    'inbound_received', v_item.accepted_quantity,
    'merchant_inbound_shipment', v_inbound.id,
    'Accepted inbound stock allocated to hub.', auth.uid()
  );

  update public.merchant_inbound_shipments
  set status = 'processing', updated_at = now()
  where id = v_inbound.id;
end;
$$;

create or replace function public.admin_update_merchant_fulfilment_status(
  p_job_id uuid,
  p_status text,
  p_description text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_job public.merchant_fulfilment_jobs%rowtype;
begin
  if not public.admin_has_permission('warehousing.manage') then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if p_status not in (
    'awaiting_picking', 'picking', 'packed', 'ready_for_dispatch',
    'dispatched', 'completed', 'cancelled'
  ) then
    raise exception 'invalid fulfilment status' using errcode = '22023';
  end if;

  select * into v_job
  from public.merchant_fulfilment_jobs
  where id = p_job_id
  for update;
  if not found then raise exception 'fulfilment job not found' using errcode = 'P0002'; end if;

  update public.merchant_fulfilment_jobs
  set status = p_status,
      picking_started_at = case when p_status = 'picking' then coalesce(picking_started_at, now()) else picking_started_at end,
      packed_at = case when p_status = 'packed' then coalesce(packed_at, now()) else packed_at end,
      ready_at = case when p_status = 'ready_for_dispatch' then coalesce(ready_at, now()) else ready_at end,
      dispatched_at = case when p_status = 'dispatched' then coalesce(dispatched_at, now()) else dispatched_at end,
      completed_at = case when p_status = 'completed' then coalesce(completed_at, now()) else completed_at end,
      updated_at = now()
  where id = p_job_id;

  insert into public.merchant_fulfilment_activity (
    job_id, status, description, actor_id
  ) values (
    p_job_id, p_status,
    coalesce(nullif(btrim(coalesce(p_description, '')), ''), 'Fulfilment status updated.'),
    auth.uid()
  );
end;
$$;

revoke all on function public.merchant_get_active_tier() from public, anon, authenticated;
revoke all on function public.merchant_create_inbound_shipment(numeric, text, jsonb) from public, anon, authenticated;
revoke all on function public.merchant_preview_inbound_processing_charge(numeric) from public, anon, authenticated;
revoke all on function public.merchant_get_warehousing_overview() from public, anon, authenticated;
revoke all on function public.admin_list_merchant_warehousing() from public, anon, authenticated;
revoke all on function public.admin_receive_merchant_inbound(uuid, numeric) from public, anon, authenticated;
revoke all on function public.admin_update_merchant_inbound_item(uuid, integer, integer, integer, integer, text, text) from public, anon, authenticated;
revoke all on function public.admin_allocate_merchant_inbound_item(uuid, uuid) from public, anon, authenticated;
revoke all on function public.admin_update_merchant_fulfilment_status(uuid, text, text) from public, anon, authenticated;

grant execute on function public.merchant_get_active_tier() to authenticated;
grant execute on function public.merchant_create_inbound_shipment(numeric, text, jsonb) to authenticated;
grant execute on function public.merchant_preview_inbound_processing_charge(numeric) to authenticated;
grant execute on function public.merchant_get_warehousing_overview() to authenticated;
grant execute on function public.admin_list_merchant_warehousing() to authenticated;
grant execute on function public.admin_receive_merchant_inbound(uuid, numeric) to authenticated;
grant execute on function public.admin_update_merchant_inbound_item(uuid, integer, integer, integer, integer, text, text) to authenticated;
grant execute on function public.admin_allocate_merchant_inbound_item(uuid, uuid) to authenticated;
grant execute on function public.admin_update_merchant_fulfilment_status(uuid, text, text) to authenticated;

create or replace function public.admin_confirm_merchant_inbound_charge(
  p_inbound_id uuid
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inbound public.merchant_inbound_shipments%rowtype;
  v_rate bigint;
  v_confirmed boolean;
  v_amount bigint;
  v_charge_id uuid;
begin
  if not public.admin_has_permission('warehousing.manage') then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  select * into v_inbound
  from public.merchant_inbound_shipments
  where id = p_inbound_id
  for update;
  if not found then raise exception 'inbound shipment not found' using errcode = 'P0002'; end if;
  if v_inbound.verified_weight_kg is null then
    raise exception 'verified weight is required before charging' using errcode = '22023';
  end if;

  select amount_kobo, confirmed
  into v_rate, v_confirmed
  from public.merchant_operational_pricing
  where setting_key = 'premium_inbound_processing_per_kg_kobo';
  if v_rate is null or v_confirmed is not true then
    raise exception 'inbound processing pricing is not confirmed' using errcode = '22023';
  end if;

  v_amount := round(v_inbound.verified_weight_kg * v_rate);
  insert into public.merchant_operational_charges (
    vendor_id, inbound_shipment_id, charge_type, billable_weight_kg,
    rate_kobo_per_kg, amount_kobo, currency, status, confirmed_by, confirmed_at
  ) values (
    v_inbound.vendor_id, v_inbound.id, 'inbound_processing',
    v_inbound.verified_weight_kg, v_rate, v_amount, 'NGN',
    'pending', auth.uid(), now()
  )
  on conflict (vendor_id, inbound_shipment_id, charge_type)
  do update set
    billable_weight_kg = excluded.billable_weight_kg,
    rate_kobo_per_kg = excluded.rate_kobo_per_kg,
    amount_kobo = excluded.amount_kobo,
    status = 'pending',
    confirmed_by = auth.uid(),
    confirmed_at = now(),
    updated_at = now()
  returning id into v_charge_id;

  return v_amount;
end;
$$;

create or replace function public.admin_update_merchant_operational_pricing(
  p_setting_key text,
  p_amount_kobo bigint
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.admin_has_permission('warehousing.pricing.manage') then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if p_setting_key <> 'premium_inbound_processing_per_kg_kobo'
    or p_amount_kobo is null or p_amount_kobo < 0
  then
    raise exception 'invalid operational pricing' using errcode = '22023';
  end if;

  insert into public.merchant_operational_pricing (
    setting_key, amount_kobo, currency, confirmed, effective_at, updated_by
  ) values (
    p_setting_key, p_amount_kobo, 'NGN', true, now(), auth.uid()
  )
  on conflict (setting_key) do update
  set amount_kobo = excluded.amount_kobo,
      currency = 'NGN',
      confirmed = true,
      effective_at = now(),
      updated_by = auth.uid(),
      updated_at = now();
end;
$$;

create or replace function public.admin_create_merchant_fulfilment_job(
  p_vendor_id uuid,
  p_order_id uuid,
  p_hub_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_job_id uuid;
  v_tier text;
begin
  if not public.admin_has_permission('warehousing.manage') then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  select plan_key into v_tier
  from public.merchant_subscriptions
  where vendor_id = p_vendor_id and status = 'active'
  order by activated_at desc nulls last, created_at desc
  limit 1;
  if v_tier not in ('active', 'full', 'premium') then
    raise exception 'active hub fulfilment tier required' using errcode = '42501';
  end if;
  if p_hub_id is not null and not exists (
    select 1 from public.warehouse_hubs where id = p_hub_id and is_active
  ) then
    raise exception 'hub not found or inactive' using errcode = 'P0002';
  end if;

  insert into public.merchant_fulfilment_jobs (
    vendor_id, order_id, hub_id, status
  ) values (
    p_vendor_id, p_order_id, p_hub_id, 'awaiting_picking'
  )
  on conflict (vendor_id, order_id) do update
  set hub_id = coalesce(excluded.hub_id, public.merchant_fulfilment_jobs.hub_id),
      updated_at = now()
  returning id into v_job_id;

  insert into public.merchant_fulfilment_activity (
    job_id, status, description, actor_id
  ) values (
    v_job_id, 'awaiting_picking',
    'Fulfilment job queued for warehouse processing.', auth.uid()
  );
  return v_job_id;
end;
$$;

create or replace function public.admin_create_merchant_stock_transfer(
  p_vendor_id uuid,
  p_source_hub_id uuid,
  p_destination_hub_id uuid,
  p_items jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tier text;
  v_transfer_id uuid;
  v_reference text;
  v_item jsonb;
  v_inventory public.merchant_warehouse_inventory%rowtype;
begin
  if not public.admin_has_permission('warehousing.manage') then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  select plan_key into v_tier
  from public.merchant_subscriptions
  where vendor_id = p_vendor_id and status = 'active'
  order by activated_at desc nulls last, created_at desc
  limit 1;
  if v_tier <> 'full' and v_tier <> 'premium' then
    raise exception 'multi-hub tier required' using errcode = '42501';
  end if;
  if p_source_hub_id = p_destination_hub_id
    or p_items is null or jsonb_typeof(p_items) <> 'array'
    or jsonb_array_length(p_items) < 1
  then
    raise exception 'invalid stock transfer' using errcode = '22023';
  end if;

  v_reference := 'SFS-XFER-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
  insert into public.merchant_stock_transfers (
    vendor_id, source_hub_id, destination_hub_id, status, reference_number
  ) values (
    p_vendor_id, p_source_hub_id, p_destination_hub_id, 'draft', v_reference
  ) returning id into v_transfer_id;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    select * into v_inventory
    from public.merchant_warehouse_inventory
    where id = (v_item->>'inventory_id')::uuid
      and vendor_id = p_vendor_id
      and hub_id = p_source_hub_id
    for update;
    if not found then raise exception 'source inventory not found' using errcode = 'P0002'; end if;

    if coalesce((v_item->>'quantity')::integer, 0) < 1
      or coalesce((v_item->>'quantity')::integer, 0) > v_inventory.quantity - v_inventory.reserved_quantity
    then
      raise exception 'invalid transfer quantity' using errcode = '22023';
    end if;

    insert into public.merchant_stock_transfer_items (
      transfer_id, inventory_id, sku, quantity
    ) values (
      v_transfer_id, v_inventory.id, v_inventory.sku,
      (v_item->>'quantity')::integer
    );

    update public.merchant_warehouse_inventory
    set quantity = quantity - (v_item->>'quantity')::integer,
        updated_at = now()
    where id = v_inventory.id;

    insert into public.merchant_stock_movements (
      vendor_id, inventory_id, hub_id, sku, movement_type,
      quantity_delta, reference_type, reference_id, notes, actor_id
    ) values (
      p_vendor_id, v_inventory.id, p_source_hub_id, v_inventory.sku,
      'transfer_out', -(v_item->>'quantity')::integer,
      'merchant_stock_transfer', v_transfer_id,
      'Stock dispatched to destination hub.', auth.uid()
    );
  end loop;

  update public.merchant_stock_transfers
  set status = 'in_transit', dispatched_at = now(), updated_at = now()
  where id = v_transfer_id;

  return jsonb_build_object('id', v_transfer_id, 'reference_number', v_reference);
end;
$$;

create or replace function public.admin_receive_merchant_stock_transfer(p_transfer_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_transfer public.merchant_stock_transfers%rowtype;
  v_item public.merchant_stock_transfer_items%rowtype;
  v_source public.merchant_warehouse_inventory%rowtype;
  v_destination_id uuid;
begin
  if not public.admin_has_permission('warehousing.manage') then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  select * into v_transfer
  from public.merchant_stock_transfers
  where id = p_transfer_id
  for update;
  if not found then raise exception 'stock transfer not found' using errcode = 'P0002'; end if;
  if v_transfer.status <> 'in_transit' then
    raise exception 'stock transfer is not awaiting receiving' using errcode = '22023';
  end if;

  for v_item in
    select * from public.merchant_stock_transfer_items where transfer_id = p_transfer_id
  loop
    select * into v_source
    from public.merchant_warehouse_inventory
    where id = v_item.inventory_id;

    insert into public.merchant_warehouse_inventory (
      vendor_id, product_id, hub_id, sku, barcode, quantity
    ) select
      v_transfer.vendor_id, v_source.product_id, v_transfer.destination_hub_id,
      v_item.sku, v_source.barcode, v_item.quantity
    on conflict (vendor_id, sku, hub_id)
    do update set
      quantity = public.merchant_warehouse_inventory.quantity + excluded.quantity,
      updated_at = now()
    returning id into v_destination_id;

    insert into public.merchant_stock_movements (
      vendor_id, inventory_id, hub_id, sku, movement_type,
      quantity_delta, reference_type, reference_id, notes, actor_id
    ) values (
      v_transfer.vendor_id, v_destination_id, v_transfer.destination_hub_id,
      v_item.sku, 'transfer_in', v_item.quantity,
      'merchant_stock_transfer', v_transfer.id,
      'Stock received at destination hub.', auth.uid()
    );
  end loop;

  update public.merchant_stock_transfers
  set status = 'received',
      received_at = now(),
      received_by = auth.uid(),
      updated_at = now()
  where id = p_transfer_id;
end;
$$;

revoke all on function public.admin_confirm_merchant_inbound_charge(uuid) from public, anon, authenticated;
revoke all on function public.admin_update_merchant_operational_pricing(text, bigint) from public, anon, authenticated;
revoke all on function public.admin_create_merchant_fulfilment_job(uuid, uuid, uuid) from public, anon, authenticated;
revoke all on function public.admin_create_merchant_stock_transfer(uuid, uuid, uuid, jsonb) from public, anon, authenticated;
revoke all on function public.admin_receive_merchant_stock_transfer(uuid) from public, anon, authenticated;

grant execute on function public.admin_confirm_merchant_inbound_charge(uuid) to authenticated;
grant execute on function public.admin_update_merchant_operational_pricing(text, bigint) to authenticated;
grant execute on function public.admin_create_merchant_fulfilment_job(uuid, uuid, uuid) to authenticated;
grant execute on function public.admin_create_merchant_stock_transfer(uuid, uuid, uuid, jsonb) to authenticated;
grant execute on function public.admin_receive_merchant_stock_transfer(uuid) to authenticated;

create or replace function public.set_merchant_subscription_provider_status(
  p_subscription_code text,
  p_status text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'subscription provider updates are restricted to the server'
      using errcode = '42501';
  end if;
  if p_status not in ('active', 'past_due', 'expired', 'cancelled') then
    raise exception 'invalid provider subscription status' using errcode = '22023';
  end if;
  update public.merchant_subscriptions
  set status = p_status,
      updated_at = now()
  where provider_subscription_code = p_subscription_code
    and status in ('active', 'past_due', 'expired');
end;
$$;

revoke all on function public.set_merchant_subscription_provider_status(text, text) from public, anon, authenticated;
grant execute on function public.set_merchant_subscription_provider_status(text, text) to service_role;

commit;
