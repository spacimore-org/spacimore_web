-- Depends on the marketplace order tables and the admin foundation role/audit helpers.

begin;

create table public.delivery_partners (
  id uuid primary key default gen_random_uuid(),
  company_name text not null check (char_length(btrim(company_name)) between 2 and 120),
  contact_person text not null check (char_length(btrim(contact_person)) between 2 and 120),
  phone text not null check (char_length(btrim(phone)) between 7 and 32),
  email text check (email is null or char_length(email) <= 254),
  service_coverage text not null check (char_length(btrim(service_coverage)) between 2 and 1000),
  is_active boolean not null default true,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.shipments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete restrict,
  vendor_id uuid not null references public.vendor_profiles (user_id) on delete restrict,
  tracking_number text not null unique,
  delivery_method text not null check (delivery_method in ('vendor', 'spacimore', 'third_party')),
  delivery_partner_id uuid references public.delivery_partners (id) on delete set null,
  status text not null default 'awaiting_vendor'
    check (status in (
      'awaiting_vendor',
      'ready_for_pickup',
      'assigned',
      'picked_up',
      'in_transit',
      'delivered',
      'delivery_failed',
      'returned'
    )),
  delivery_fee_kobo bigint not null default 0 check (delivery_fee_kobo >= 0),
  pickup_address jsonb,
  delivery_address jsonb not null,
  estimated_delivery_date date,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  delivered_at timestamptz,
  constraint shipments_order_vendor_unique unique (order_id, vendor_id),
  constraint shipments_partner_method_check check (
    delivery_partner_id is null or delivery_method = 'third_party'
  )
);

create table public.shipment_items (
  id uuid primary key default gen_random_uuid(),
  shipment_id uuid not null references public.shipments (id) on delete cascade,
  order_item_id uuid not null references public.order_items (id) on delete restrict,
  quantity integer not null check (quantity > 0),
  created_at timestamptz not null default now(),
  constraint shipment_items_order_item_unique unique (order_item_id)
);

create table public.shipment_events (
  id uuid primary key default gen_random_uuid(),
  shipment_id uuid not null references public.shipments (id) on delete cascade,
  status text not null check (status in (
    'awaiting_vendor',
    'ready_for_pickup',
    'assigned',
    'picked_up',
    'in_transit',
    'delivered',
    'delivery_failed',
    'returned'
  )),
  description text not null check (char_length(description) between 1 and 500),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create index shipments_order_created_idx on public.shipments (order_id, created_at desc);
create index shipments_status_created_idx on public.shipments (status, created_at desc);
create index shipments_vendor_created_idx on public.shipments (vendor_id, created_at desc);
create index shipment_items_shipment_idx on public.shipment_items (shipment_id);
create index shipment_events_shipment_created_idx on public.shipment_events (shipment_id, created_at desc);
create index delivery_partners_active_company_idx on public.delivery_partners (is_active, company_name);

create or replace function public.touch_shipment_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger touch_shipments_updated_at
  before update on public.shipments
  for each row execute function public.touch_shipment_updated_at();

create trigger touch_delivery_partners_updated_at
  before update on public.delivery_partners
  for each row execute function public.touch_shipment_updated_at();

alter table public.delivery_partners enable row level security;
alter table public.shipments enable row level security;
alter table public.shipment_items enable row level security;
alter table public.shipment_events enable row level security;

revoke all on table public.delivery_partners, public.shipments, public.shipment_items, public.shipment_events
  from public, anon, authenticated;

grant select (
  id, order_id, vendor_id, tracking_number, delivery_method, delivery_partner_id,
  status, delivery_fee_kobo, estimated_delivery_date, created_by, created_at, updated_at, delivered_at
) on public.shipments to authenticated;
grant select (id, shipment_id, order_item_id, quantity, created_at)
  on public.shipment_items to authenticated;
grant select (id, shipment_id, status, created_by, created_at)
  on public.shipment_events to authenticated;

drop policy if exists "Shipment staff can read shipment metadata" on public.shipments;
create policy "Shipment staff can read shipment metadata"
  on public.shipments for select to authenticated
  using (public.admin_has_role('super_admin', 'support', 'operations'));

drop policy if exists "Shipment staff can read shipment items" on public.shipment_items;
create policy "Shipment staff can read shipment items"
  on public.shipment_items for select to authenticated
  using (public.admin_has_role('super_admin', 'support', 'operations'));

drop policy if exists "Shipment staff can read shipment events" on public.shipment_events;
create policy "Shipment staff can read shipment events"
  on public.shipment_events for select to authenticated
  using (public.admin_has_role('super_admin', 'support', 'operations'));

drop policy if exists "Shipment managers can read delivery partners" on public.delivery_partners;
create policy "Shipment managers can read delivery partners"
  on public.delivery_partners for select to authenticated
  using (public.admin_has_role('super_admin', 'operations'));

create or replace function public.admin_list_shipments(
  p_search text default null,
  p_status text default null,
  p_delivery_method text default null,
  p_page integer default 1,
  p_page_size integer default 25
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_search text := lower(btrim(coalesce(p_search, '')));
  v_total bigint;
  v_shipments jsonb;
begin
  if not public.admin_has_role('super_admin', 'support', 'operations') then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if char_length(v_search) > 100
    or (p_status is not null and p_status not in (
      'awaiting_vendor', 'ready_for_pickup', 'assigned', 'picked_up',
      'in_transit', 'delivered', 'delivery_failed', 'returned'
    ))
    or (p_delivery_method is not null and p_delivery_method not in ('vendor', 'spacimore', 'third_party'))
    or p_page is null or p_page not between 1 and 100000
    or p_page_size is null or p_page_size not between 1 and 100
  then
    raise exception 'invalid shipment filters' using errcode = '22023';
  end if;

  select count(*) into v_total
  from public.shipments as s
  join public.orders as o on o.id = s.order_id
  join public.vendor_profiles as v on v.user_id = s.vendor_id
  where (p_status is null or s.status = p_status)
    and (p_delivery_method is null or s.delivery_method = p_delivery_method)
    and (
      v_search = ''
      or position(v_search in lower(s.tracking_number)) > 0
      or position(v_search in lower(s.order_id::text)) > 0
      or position(v_search in lower(coalesce(v.store_name, v.business_name, v.legal_full_name, ''))) > 0
    );

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', rows.id,
      'order_id', rows.order_id,
      'vendor_id', rows.vendor_id,
      'vendor_name', rows.vendor_name,
      'seller_type', rows.seller_type,
      'tracking_number', rows.tracking_number,
      'delivery_method', rows.delivery_method,
      'delivery_partner_id', rows.delivery_partner_id,
      'delivery_partner_name', rows.delivery_partner_name,
      'status', rows.status,
      'delivery_fee_kobo', rows.delivery_fee_kobo,
      'created_at', rows.created_at,
      'updated_at', rows.updated_at,
      'delivered_at', rows.delivered_at
    ) order by rows.created_at desc, rows.id
  ), '[]'::jsonb)
  into v_shipments
  from (
    select
      s.id,
      s.order_id,
      s.vendor_id,
      coalesce(nullif(v.store_name, ''), nullif(v.business_name, ''), v.legal_full_name) as vendor_name,
      v.seller_type,
      s.tracking_number,
      s.delivery_method,
      s.delivery_partner_id,
      dp.company_name as delivery_partner_name,
      s.status,
      s.delivery_fee_kobo,
      s.created_at,
      s.updated_at,
      s.delivered_at
    from public.shipments as s
    join public.orders as o on o.id = s.order_id
    join public.vendor_profiles as v on v.user_id = s.vendor_id
    left join public.delivery_partners as dp on dp.id = s.delivery_partner_id
    where (p_status is null or s.status = p_status)
      and (p_delivery_method is null or s.delivery_method = p_delivery_method)
      and (
        v_search = ''
        or position(v_search in lower(s.tracking_number)) > 0
        or position(v_search in lower(s.order_id::text)) > 0
        or position(v_search in lower(coalesce(v.store_name, v.business_name, v.legal_full_name, ''))) > 0
      )
    order by s.created_at desc, s.id
    limit p_page_size
    offset (p_page - 1) * p_page_size
  ) as rows;

  return jsonb_build_object('items', v_shipments, 'total_count', v_total, 'page', p_page, 'page_size', p_page_size);
end;
$$;

create or replace function public.admin_get_shipment(p_shipment_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_shipment jsonb;
  v_can_read_addresses boolean := public.admin_has_role('super_admin', 'operations');
  v_can_read_audit boolean := public.admin_has_role('super_admin');
begin
  if not public.admin_has_role('super_admin', 'support', 'operations') then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'id', s.id,
    'order_id', s.order_id,
    'vendor_id', s.vendor_id,
    'vendor_name', coalesce(nullif(v.store_name, ''), nullif(v.business_name, ''), v.legal_full_name),
    'seller_type', v.seller_type,
    'order_status', o.status,
    'payment_status', o.payment_status,
    'tracking_number', s.tracking_number,
    'delivery_method', s.delivery_method,
    'delivery_partner_id', s.delivery_partner_id,
    'delivery_partner_name', dp.company_name,
    'status', s.status,
    'delivery_fee_kobo', s.delivery_fee_kobo,
    'pickup_address', case when v_can_read_addresses then s.pickup_address else null end,
    'delivery_address', case when v_can_read_addresses then s.delivery_address else null end,
    'estimated_delivery_date', s.estimated_delivery_date,
    'created_by', s.created_by,
    'created_at', s.created_at,
    'updated_at', s.updated_at,
    'delivered_at', s.delivered_at,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'order_item_id', si.order_item_id,
        'product_name', oi.product_name,
        'quantity', si.quantity
      ) order by oi.product_name, si.order_item_id)
      from public.shipment_items as si
      join public.order_items as oi on oi.id = si.order_item_id
      where si.shipment_id = s.id
    ), '[]'::jsonb),
    'events', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', se.id,
        'status', se.status,
        'description', case when v_can_read_addresses then se.description else 'Status change recorded.' end,
        'created_by', se.created_by,
        'created_at', se.created_at
      ) order by se.created_at desc, se.id)
      from public.shipment_events as se
      where se.shipment_id = s.id
    ), '[]'::jsonb),
    'audit_history', case when v_can_read_audit then coalesce((
      select jsonb_agg(jsonb_build_object(
        'action', al.action,
        'actor_email', al.actor_email,
        'details', al.details,
        'created_at', al.created_at
      ) order by al.created_at desc, al.id)
      from public.admin_audit_log as al
      where al.entity_type = 'shipment' and al.entity_id = s.id::text
    ), '[]'::jsonb) else '[]'::jsonb end
  )
  into v_shipment
  from public.shipments as s
  join public.orders as o on o.id = s.order_id
  join public.vendor_profiles as v on v.user_id = s.vendor_id
  left join public.delivery_partners as dp on dp.id = s.delivery_partner_id
  where s.id = p_shipment_id;

  if v_shipment is null then
    raise exception 'shipment not found' using errcode = 'P0002';
  end if;
  return v_shipment;
end;
$$;

create or replace function public.admin_get_order_shipment_plan(p_order_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_order jsonb;
  v_vendors jsonb;
  v_unassigned_item_count bigint;
  v_partners jsonb;
begin
  if not public.admin_has_role('super_admin', 'operations') then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'id', o.id,
    'status', o.status,
    'payment_status', o.payment_status,
    'stock_conflict', o.stock_conflict,
    'can_create', o.payment_status = 'paid'
      and not o.stock_conflict
      and o.status not in ('cancelled', 'refunded', 'shipped', 'delivered'),
    'created_at', o.created_at
  )
  into v_order
  from public.orders as o
  where o.id = p_order_id;

  if v_order is null then
    raise exception 'order not found' using errcode = 'P0002';
  end if;

  select count(*) into v_unassigned_item_count
  from public.order_items as oi
  where oi.order_id = p_order_id and oi.vendor_id is null;

  select coalesce(jsonb_agg(jsonb_build_object(
    'vendor_id', vendors.vendor_id,
    'vendor_name', vendors.vendor_name,
    'seller_type', vendors.seller_type,
    'item_count', vendors.item_count,
    'items', vendors.items,
    'shipment_id', vendors.shipment_id,
    'shipment_status', vendors.shipment_status
  ) order by vendors.vendor_name, vendors.vendor_id), '[]'::jsonb)
  into v_vendors
  from (
    select
      oi.vendor_id,
      coalesce(nullif(v.store_name, ''), nullif(v.business_name, ''), v.legal_full_name, 'Vendor unavailable') as vendor_name,
      v.seller_type,
      count(*) as item_count,
      jsonb_agg(jsonb_build_object('product_name', oi.product_name, 'quantity', oi.quantity)
        order by oi.product_name, oi.id) as items,
      s.id as shipment_id,
      s.status as shipment_status
    from public.order_items as oi
    left join public.vendor_profiles as v on v.user_id = oi.vendor_id
    left join public.shipments as s on s.order_id = oi.order_id and s.vendor_id = oi.vendor_id
    where oi.order_id = p_order_id and oi.vendor_id is not null
    group by oi.vendor_id, v.store_name, v.business_name, v.legal_full_name, v.seller_type, s.id, s.status
  ) as vendors;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', dp.id,
    'company_name', dp.company_name
  ) order by dp.company_name), '[]'::jsonb)
  into v_partners
  from public.delivery_partners as dp
  where dp.is_active;

  return jsonb_build_object(
    'order', v_order,
    'vendors', v_vendors,
    'unassigned_item_count', v_unassigned_item_count,
    'delivery_partners', v_partners
  );
end;
$$;

create or replace function public.admin_create_shipments_for_order(
  p_order_id uuid,
  p_delivery_plans jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_plan jsonb;
  v_vendor_id uuid;
  v_partner_id uuid;
  v_method text;
  v_fee_kobo bigint;
  v_shipment_id uuid;
  v_new_shipment_id uuid;
  v_created_count integer := 0;
  v_plan_count integer;
  v_vendor_count integer;
  v_shipment_ids jsonb := '[]'::jsonb;
begin
  if not public.admin_has_role('super_admin', 'operations') then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if p_delivery_plans is null or jsonb_typeof(p_delivery_plans) is distinct from 'array'
    or jsonb_array_length(p_delivery_plans) not between 1 and 100
  then
    raise exception 'delivery plans are required' using errcode = '22023';
  end if;

  select * into v_order
  from public.orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'order not found' using errcode = 'P0002';
  end if;
  if v_order.payment_status is distinct from 'paid' then
    raise exception 'only successfully paid orders can be fulfilled' using errcode = '22023';
  end if;
  if v_order.stock_conflict then
    raise exception 'order has a stock conflict and requires review before fulfilment' using errcode = '22023';
  end if;
  if v_order.status in ('cancelled', 'refunded', 'shipped', 'delivered') then
    raise exception 'order status requires review before shipment creation' using errcode = '22023';
  end if;
  if not exists (select 1 from public.order_items where order_id = p_order_id) then
    raise exception 'order has no items' using errcode = '22023';
  end if;
  if exists (select 1 from public.order_items where order_id = p_order_id and vendor_id is null)
    or exists (
      select 1 from public.order_items as oi
      left join public.vendor_profiles as v on v.user_id = oi.vendor_id
      where oi.order_id = p_order_id and v.user_id is null
    )
  then
    raise exception 'one or more order items have no available vendor' using errcode = '22023';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_delivery_plans) as plans(value)
    where jsonb_typeof(plans.value) is distinct from 'object'
  ) then
    raise exception 'invalid vendor delivery plan' using errcode = '22023';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_delivery_plans) as plans(value)
    where jsonb_typeof(plans.value -> 'vendor_id') is distinct from 'string'
      or coalesce(plans.value ->> 'vendor_id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      or jsonb_typeof(plans.value -> 'delivery_method') is distinct from 'string'
      or coalesce(plans.value ->> 'delivery_method', '') not in ('vendor', 'spacimore', 'third_party')
      or jsonb_typeof(plans.value -> 'delivery_fee_kobo') is distinct from 'number'
      or case
        when coalesce(plans.value ->> 'delivery_fee_kobo', '') ~ '^[0-9]{1,16}$'
          then (plans.value ->> 'delivery_fee_kobo')::numeric > 9007199254740991
        else true
      end
      or (
        plans.value ? 'delivery_partner_id'
        and jsonb_typeof(plans.value -> 'delivery_partner_id') not in ('null', 'string')
      )
      or (
        jsonb_typeof(plans.value -> 'delivery_partner_id') = 'string'
        and coalesce(plans.value ->> 'delivery_partner_id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      )
      or exists (
        select 1
        from jsonb_object_keys(plans.value) as keys(key)
        where keys.key not in ('vendor_id', 'delivery_method', 'delivery_fee_kobo', 'delivery_partner_id')
      )
  )
  then
    raise exception 'invalid vendor delivery plan' using errcode = '22023';
  end if;

  select count(*) into v_plan_count from jsonb_array_elements(p_delivery_plans);
  select count(distinct vendor_id) into v_vendor_count
  from public.order_items where order_id = p_order_id;
  if v_plan_count <> v_vendor_count
    or exists (
      select 1
      from jsonb_array_elements(p_delivery_plans) as plans(value)
      group by plans.value ->> 'vendor_id'
      having count(*) > 1
    )
    or exists (
      select 1
      from jsonb_array_elements(p_delivery_plans) as plans(value)
      where not exists (
        select 1 from public.order_items as oi
        where oi.order_id = p_order_id and oi.vendor_id = (plans.value ->> 'vendor_id')::uuid
      )
    )
    or exists (
      select 1
      from public.order_items as oi
      where oi.order_id = p_order_id
        and not exists (
          select 1
          from jsonb_array_elements(p_delivery_plans) as plans(value)
          where (plans.value ->> 'vendor_id')::uuid = oi.vendor_id
        )
    )
  then
    raise exception 'provide exactly one delivery plan for every vendor' using errcode = '22023';
  end if;

  for v_plan in
    select value from jsonb_array_elements(p_delivery_plans) order by value ->> 'vendor_id'
  loop
    v_vendor_id := (v_plan ->> 'vendor_id')::uuid;
    v_method := v_plan ->> 'delivery_method';
    v_fee_kobo := (v_plan ->> 'delivery_fee_kobo')::bigint;
    v_partner_id := case
      when jsonb_typeof(v_plan -> 'delivery_partner_id') = 'string'
        then (v_plan ->> 'delivery_partner_id')::uuid
      else null
    end;

    if v_partner_id is not null and (
      v_method <> 'third_party'
      or not exists (
        select 1 from public.delivery_partners as dp
        where dp.id = v_partner_id and dp.is_active
      )
    ) then
      raise exception 'choose an active partner for third-party delivery' using errcode = '22023';
    end if;

    v_new_shipment_id := gen_random_uuid();
    insert into public.shipments (
      id, order_id, vendor_id, tracking_number, delivery_method,
      delivery_partner_id, status, delivery_fee_kobo, delivery_address, created_by
    )
    values (
      v_new_shipment_id,
      v_order.id,
      v_vendor_id,
      'SPM-' || upper(replace(v_new_shipment_id::text, '-', '')),
      v_method,
      v_partner_id,
      'awaiting_vendor',
      v_fee_kobo,
      v_order.delivery_address,
      auth.uid()
    )
    on conflict (order_id, vendor_id) do nothing
    returning id into v_new_shipment_id;

    if v_new_shipment_id is null then
      select id into v_shipment_id
      from public.shipments
      where order_id = v_order.id and vendor_id = v_vendor_id;
    else
      v_shipment_id := v_new_shipment_id;
      v_created_count := v_created_count + 1;
      insert into public.shipment_events (shipment_id, status, description, created_by)
      values (v_shipment_id, 'awaiting_vendor', 'Shipment created; awaiting vendor fulfilment.', auth.uid());
      insert into public.admin_audit_log (actor_id, actor_email, action, entity_type, entity_id, details)
      values (
        auth.uid(),
        auth.jwt() ->> 'email',
        'shipment.created',
        'shipment',
        v_shipment_id::text,
        jsonb_build_object('status', 'awaiting_vendor', 'delivery_method', v_method)
      );
    end if;

    insert into public.shipment_items (shipment_id, order_item_id, quantity)
    select v_shipment_id, oi.id, oi.quantity
    from public.order_items as oi
    where oi.order_id = v_order.id and oi.vendor_id = v_vendor_id
    on conflict (order_item_id) do nothing;

    if exists (
      select 1
      from public.order_items as oi
      left join public.shipment_items as si on si.order_item_id = oi.id
      where oi.order_id = v_order.id
        and oi.vendor_id = v_vendor_id
        and (si.id is null or si.shipment_id <> v_shipment_id or si.quantity <> oi.quantity)
    ) then
      raise exception 'order item is already assigned to another shipment' using errcode = '23505';
    end if;

    v_shipment_ids := v_shipment_ids || jsonb_build_array(v_shipment_id);
  end loop;

  return jsonb_build_object(
    'shipment_ids', v_shipment_ids,
    'created_count', v_created_count,
    'total_count', v_plan_count
  );
end;
$$;

create or replace function public.admin_update_shipment_status(
  p_shipment_id uuid,
  p_next_status text,
  p_description text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_previous_status text;
  v_description text := nullif(btrim(coalesce(p_description, '')), '');
begin
  if not public.admin_has_role('super_admin', 'operations') then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if p_next_status is null or p_next_status not in (
    'awaiting_vendor', 'ready_for_pickup', 'assigned', 'picked_up',
    'in_transit', 'delivered', 'delivery_failed', 'returned'
  ) or char_length(coalesce(p_description, '')) > 500
  then
    raise exception 'invalid shipment status update' using errcode = '22023';
  end if;

  select status into v_previous_status
  from public.shipments
  where id = p_shipment_id
  for update;

  if not found then
    raise exception 'shipment not found' using errcode = 'P0002';
  end if;
  if not (
    (v_previous_status = 'awaiting_vendor' and p_next_status in ('ready_for_pickup', 'assigned', 'in_transit'))
    or (v_previous_status = 'ready_for_pickup' and p_next_status in ('assigned', 'picked_up', 'in_transit', 'delivery_failed'))
    or (v_previous_status = 'assigned' and p_next_status in ('picked_up', 'delivery_failed'))
    or (v_previous_status = 'picked_up' and p_next_status in ('in_transit', 'delivery_failed'))
    or (v_previous_status = 'in_transit' and p_next_status in ('delivered', 'delivery_failed', 'returned'))
    or (v_previous_status = 'delivery_failed' and p_next_status in ('assigned', 'picked_up', 'in_transit', 'returned'))
  ) then
    raise exception 'invalid shipment status transition' using errcode = '22023';
  end if;

  update public.shipments
  set status = p_next_status,
      delivered_at = case when p_next_status = 'delivered' then now() else delivered_at end
  where id = p_shipment_id;

  insert into public.shipment_events (shipment_id, status, description, created_by)
  values (
    p_shipment_id,
    p_next_status,
    coalesce(v_description, 'Status changed from ' || v_previous_status || ' to ' || p_next_status || '.'),
    auth.uid()
  );
  insert into public.admin_audit_log (actor_id, actor_email, action, entity_type, entity_id, details)
  values (
    auth.uid(),
    auth.jwt() ->> 'email',
    'shipment.status_changed',
    'shipment',
    p_shipment_id::text,
    jsonb_build_object('previous_status', v_previous_status, 'status', p_next_status)
  );
end;
$$;

create or replace function public.admin_update_shipment_details(
  p_shipment_id uuid,
  p_delivery_method text,
  p_delivery_partner_id uuid,
  p_delivery_fee_kobo bigint,
  p_pickup_address text,
  p_estimated_delivery_date date
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
  v_previous_method text;
  v_previous_partner_id uuid;
  v_previous_fee_kobo bigint;
begin
  if not public.admin_has_role('super_admin', 'operations') then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if p_delivery_method is null or p_delivery_method not in ('vendor', 'spacimore', 'third_party')
    or p_delivery_fee_kobo is null
    or p_delivery_fee_kobo < 0
    or p_delivery_fee_kobo > 9007199254740991
    or char_length(coalesce(p_pickup_address, '')) > 1000
    or (p_delivery_partner_id is not null and p_delivery_method <> 'third_party')
  then
    raise exception 'invalid shipment details' using errcode = '22023';
  end if;
  select status, delivery_method, delivery_partner_id, delivery_fee_kobo
  into v_status, v_previous_method, v_previous_partner_id, v_previous_fee_kobo
  from public.shipments
  where id = p_shipment_id
  for update;
  if not found then
    raise exception 'shipment not found' using errcode = 'P0002';
  end if;
  if v_status not in ('awaiting_vendor', 'ready_for_pickup', 'assigned') then
    raise exception 'shipment details cannot be changed after pickup' using errcode = '22023';
  end if;
  if p_delivery_partner_id is not null and p_delivery_partner_id is distinct from v_previous_partner_id
    and not exists (
      select 1 from public.delivery_partners as dp
      where dp.id = p_delivery_partner_id and dp.is_active
    )
  then
    raise exception 'choose an active delivery partner' using errcode = '22023';
  end if;

  update public.shipments
  set delivery_method = p_delivery_method,
      delivery_partner_id = p_delivery_partner_id,
      delivery_fee_kobo = p_delivery_fee_kobo,
      pickup_address = case
        when nullif(btrim(coalesce(p_pickup_address, '')), '') is null then null
        else jsonb_build_object('address', btrim(p_pickup_address))
      end,
      estimated_delivery_date = p_estimated_delivery_date
  where id = p_shipment_id;

  insert into public.admin_audit_log (actor_id, actor_email, action, entity_type, entity_id, details)
  values (
    auth.uid(),
    auth.jwt() ->> 'email',
    'shipment.details_updated',
    'shipment',
    p_shipment_id::text,
    jsonb_build_object(
      'previous_delivery_method', v_previous_method,
      'delivery_method', p_delivery_method,
      'previous_delivery_partner_id', v_previous_partner_id,
      'delivery_partner_id', p_delivery_partner_id,
      'previous_delivery_fee_kobo', v_previous_fee_kobo,
      'delivery_fee_kobo', p_delivery_fee_kobo,
      'pickup_address_set', nullif(btrim(coalesce(p_pickup_address, '')), '') is not null,
      'estimated_delivery_date', p_estimated_delivery_date
    )
  );
end;
$$;

create or replace function public.admin_list_delivery_partners()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_partners jsonb;
begin
  if not public.admin_has_role('super_admin', 'operations') then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', dp.id,
    'company_name', dp.company_name,
    'contact_person', dp.contact_person,
    'phone', dp.phone,
    'email', dp.email,
    'service_coverage', dp.service_coverage,
    'is_active', dp.is_active,
    'created_at', dp.created_at,
    'updated_at', dp.updated_at
  ) order by dp.company_name), '[]'::jsonb)
  into v_partners
  from public.delivery_partners as dp;

  return v_partners;
end;
$$;

create or replace function public.admin_save_delivery_partner(
  p_partner_id uuid,
  p_company_name text,
  p_contact_person text,
  p_phone text,
  p_email text,
  p_service_coverage text,
  p_is_active boolean
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_partner_id uuid;
  v_action text;
begin
  if not public.admin_has_role('super_admin', 'operations') then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_company_name, ''))) not between 2 and 120
    or char_length(btrim(coalesce(p_contact_person, ''))) not between 2 and 120
    or char_length(btrim(coalesce(p_phone, ''))) not between 7 and 32
    or char_length(coalesce(p_email, '')) > 254
    or (nullif(btrim(coalesce(p_email, '')), '') is not null
      and btrim(p_email) !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')
    or char_length(btrim(coalesce(p_service_coverage, ''))) not between 2 and 1000
    or p_is_active is null
  then
    raise exception 'invalid delivery partner details' using errcode = '22023';
  end if;

  if p_partner_id is null then
    insert into public.delivery_partners (
      company_name, contact_person, phone, email, service_coverage, is_active, created_by
    )
    values (
      btrim(p_company_name), btrim(p_contact_person), btrim(p_phone),
      nullif(btrim(coalesce(p_email, '')), ''), btrim(p_service_coverage), p_is_active, auth.uid()
    )
    returning id into v_partner_id;
    v_action := 'delivery_partner.created';
  else
    update public.delivery_partners
    set company_name = btrim(p_company_name),
        contact_person = btrim(p_contact_person),
        phone = btrim(p_phone),
        email = nullif(btrim(coalesce(p_email, '')), ''),
        service_coverage = btrim(p_service_coverage),
        is_active = p_is_active
    where id = p_partner_id
    returning id into v_partner_id;
    if not found then
      raise exception 'delivery partner not found' using errcode = 'P0002';
    end if;
    v_action := 'delivery_partner.updated';
  end if;

  insert into public.admin_audit_log (actor_id, actor_email, action, entity_type, entity_id, details)
  values (
    auth.uid(),
    auth.jwt() ->> 'email',
    v_action,
    'delivery_partner',
    v_partner_id::text,
    jsonb_build_object('is_active', p_is_active)
  );
  return v_partner_id;
end;
$$;

revoke all on function public.touch_shipment_updated_at() from public, anon, authenticated;
revoke all on function public.admin_list_shipments(text, text, text, integer, integer) from public, anon, authenticated;
revoke all on function public.admin_get_shipment(uuid) from public, anon, authenticated;
revoke all on function public.admin_get_order_shipment_plan(uuid) from public, anon, authenticated;
revoke all on function public.admin_create_shipments_for_order(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.admin_update_shipment_status(uuid, text, text) from public, anon, authenticated;
revoke all on function public.admin_update_shipment_details(uuid, text, uuid, bigint, text, date)
  from public, anon, authenticated;
revoke all on function public.admin_list_delivery_partners() from public, anon, authenticated;
revoke all on function public.admin_save_delivery_partner(uuid, text, text, text, text, text, boolean)
  from public, anon, authenticated;

grant execute on function public.admin_list_shipments(text, text, text, integer, integer) to authenticated;
grant execute on function public.admin_get_shipment(uuid) to authenticated;
grant execute on function public.admin_get_order_shipment_plan(uuid) to authenticated;
grant execute on function public.admin_create_shipments_for_order(uuid, jsonb) to authenticated;
grant execute on function public.admin_update_shipment_status(uuid, text, text) to authenticated;
grant execute on function public.admin_update_shipment_details(uuid, text, uuid, bigint, text, date)
  to authenticated;
grant execute on function public.admin_list_delivery_partners() to authenticated;
grant execute on function public.admin_save_delivery_partner(uuid, text, text, text, text, text, boolean)
  to authenticated;

notify pgrst, 'reload schema';

commit;
