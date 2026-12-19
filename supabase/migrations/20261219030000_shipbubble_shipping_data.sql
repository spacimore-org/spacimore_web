begin;

alter table public.products
  add column unit_weight_kg numeric(12, 3),
  add column unit_length_cm numeric(12, 3),
  add column unit_width_cm numeric(12, 3),
  add column unit_height_cm numeric(12, 3),
  add constraint products_shipping_measurements_check check (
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
  );

alter table public.order_items
  add column unit_weight_kg numeric(12, 3),
  add column unit_length_cm numeric(12, 3),
  add column unit_width_cm numeric(12, 3),
  add column unit_height_cm numeric(12, 3),
  add constraint order_items_shipping_measurements_check check (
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
  );

create or replace function public.snapshot_order_item_shipping_measurements()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.product_id is not null then
    select p.unit_weight_kg, p.unit_length_cm, p.unit_width_cm, p.unit_height_cm
    into new.unit_weight_kg, new.unit_length_cm, new.unit_width_cm, new.unit_height_cm
    from public.products as p
    where p.id = new.product_id;
  end if;
  return new;
end;
$$;

create trigger snapshot_order_item_shipping_measurements
  before insert on public.order_items
  for each row execute function public.snapshot_order_item_shipping_measurements();

revoke all on function public.snapshot_order_item_shipping_measurements() from public, anon, authenticated;

alter table public.shipments
  add column shipbubble_booking_state text not null default 'not_booked'
    check (shipbubble_booking_state in ('not_booked', 'booking', 'booked', 'failed', 'uncertain')),
  add column shipbubble_order_id text unique
    check (shipbubble_order_id is null or char_length(btrim(shipbubble_order_id)) between 1 and 120),
  add column shipbubble_status text
    check (shipbubble_status is null or char_length(shipbubble_status) <= 80),
  add column shipbubble_courier_id text
    check (shipbubble_courier_id is null or char_length(shipbubble_courier_id) <= 120),
  add column shipbubble_courier_name text
    check (shipbubble_courier_name is null or char_length(shipbubble_courier_name) <= 120),
  add column shipbubble_service_code text
    check (shipbubble_service_code is null or char_length(shipbubble_service_code) <= 120),
  add column shipbubble_waybill_url text
    check (shipbubble_waybill_url is null or (
      char_length(shipbubble_waybill_url) <= 2048
      and shipbubble_waybill_url ~* '^https://[^/?#[:space:]]+([/?#][^[:space:]]*)?$'
    )),
  add column shipbubble_package_dimension jsonb
    check (shipbubble_package_dimension is null or jsonb_typeof(shipbubble_package_dimension) = 'object'),
  add column shipbubble_category_id integer
    check (shipbubble_category_id is null or shipbubble_category_id > 0);

create table public.shipbubble_webhook_events (
  event_hash text primary key check (event_hash ~ '^[0-9a-f]{64}$'),
  shipbubble_order_id text not null,
  event_type text not null,
  received_at timestamptz not null default now()
);

alter table public.shipbubble_webhook_events enable row level security;
revoke all on table public.shipbubble_webhook_events from public, anon, authenticated;

create or replace function public.admin_get_shipbubble_booking_info(p_shipment_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_info jsonb;
begin
  if not public.admin_has_permission('shipments.manage') then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'booking_state', s.shipbubble_booking_state,
    'order_id', s.shipbubble_order_id,
    'status', s.shipbubble_status,
    'courier_name', s.shipbubble_courier_name,
    'service_code', s.shipbubble_service_code,
    'tracking_number', s.carrier_tracking_number,
    'tracking_url', s.tracking_url,
    'waybill_url', s.shipbubble_waybill_url,
    'fee_kobo', s.delivery_fee_kobo
  )
  into v_info
  from public.shipments as s
  where s.id = p_shipment_id;

  if v_info is null then
    raise exception 'shipment not found' using errcode = 'P0002';
  end if;
  return v_info;
end;
$$;

create or replace function public.admin_claim_shipbubble_booking(p_shipment_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_shipment public.shipments%rowtype;
begin
  if not public.admin_has_permission('shipments.manage') then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  select * into v_shipment
  from public.shipments
  where id = p_shipment_id
  for update;
  if not found then
    raise exception 'shipment not found' using errcode = 'P0002';
  end if;
  if v_shipment.shipbubble_booking_state not in ('not_booked', 'failed')
    or v_shipment.shipbubble_order_id is not null
    or v_shipment.status not in ('awaiting_vendor', 'ready_for_pickup', 'assigned')
    or not exists (
      select 1 from public.orders as o
      where o.id = v_shipment.order_id and o.payment_status = 'paid'
    )
  then
    return false;
  end if;

  update public.shipments
  set shipbubble_booking_state = 'booking'
  where id = p_shipment_id;

  insert into public.admin_audit_log (actor_id, actor_email, action, entity_type, entity_id, details)
  values (
    auth.uid(), auth.jwt() ->> 'email', 'shipment.shipbubble_booking_started',
    'shipment', p_shipment_id::text, '{}'::jsonb
  );
  return true;
end;
$$;

create or replace function public.admin_record_shipbubble_booking(
  p_shipment_id uuid,
  p_booking_state text,
  p_shipbubble_order_id text default null,
  p_shipbubble_status text default null,
  p_shipbubble_courier_id text default null,
  p_shipbubble_courier_name text default null,
  p_shipbubble_service_code text default null,
  p_carrier_tracking_number text default null,
  p_tracking_url text default null,
  p_waybill_url text default null,
  p_delivery_fee_kobo bigint default null,
  p_pickup_address text default null,
  p_estimated_delivery_date date default null,
  p_package_dimension jsonb default null,
  p_category_id integer default null,
  p_failure_reason text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_shipment public.shipments%rowtype;
  v_tracking_url text := nullif(btrim(coalesce(p_tracking_url, '')), '');
  v_waybill_url text := nullif(btrim(coalesce(p_waybill_url, '')), '');
  v_tracking_number text := nullif(btrim(coalesce(p_carrier_tracking_number, '')), '');
  v_pickup_address text := nullif(btrim(coalesce(p_pickup_address, '')), '');
begin
  if not public.admin_has_permission('shipments.manage') then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if p_booking_state not in ('booked', 'failed', 'uncertain')
    or char_length(coalesce(p_shipbubble_order_id, '')) > 120
    or char_length(coalesce(p_shipbubble_status, '')) > 80
    or char_length(coalesce(p_shipbubble_courier_id, '')) > 120
    or char_length(coalesce(p_shipbubble_courier_name, '')) > 120
    or char_length(coalesce(p_shipbubble_service_code, '')) > 120
    or char_length(coalesce(p_carrier_tracking_number, '')) > 120
    or char_length(coalesce(p_tracking_url, '')) > 2048
    or char_length(coalesce(p_waybill_url, '')) > 2048
    or char_length(coalesce(p_pickup_address, '')) > 1000
    or char_length(coalesce(p_failure_reason, '')) > 500
    or (p_delivery_fee_kobo is not null and (p_delivery_fee_kobo < 0 or p_delivery_fee_kobo > 9007199254740991))
    or (p_tracking_url is not null and p_tracking_url !~* '^https://[^/?#[:space:]]+([/?#][^[:space:]]*)?$')
    or (p_waybill_url is not null and p_waybill_url !~* '^https://[^/?#[:space:]]+([/?#][^[:space:]]*)?$')
    or (p_package_dimension is not null and jsonb_typeof(p_package_dimension) <> 'object')
    or (p_category_id is not null and p_category_id < 1)
  then
    raise exception 'invalid Shipbubble booking details' using errcode = '22023';
  end if;

  select * into v_shipment
  from public.shipments
  where id = p_shipment_id
  for update;
  if not found then
    raise exception 'shipment not found' using errcode = 'P0002';
  end if;
  if v_shipment.shipbubble_booking_state <> 'booking' then
    raise exception 'Shipbubble booking is not in progress' using errcode = '22023';
  end if;

  if p_booking_state = 'booked' then
    if nullif(btrim(coalesce(p_shipbubble_order_id, '')), '') is null
      or nullif(btrim(coalesce(p_shipbubble_courier_name, '')), '') is null
      or nullif(btrim(coalesce(p_shipbubble_service_code, '')), '') is null
      or p_delivery_fee_kobo is null
      or p_package_dimension is null
      or p_category_id is null
      or v_pickup_address is null
    then
      raise exception 'required Shipbubble booking details are missing' using errcode = '22023';
    end if;

    update public.shipments
    set shipbubble_booking_state = 'booked',
        shipbubble_order_id = btrim(p_shipbubble_order_id),
        shipbubble_status = nullif(btrim(coalesce(p_shipbubble_status, '')), ''),
        shipbubble_courier_id = nullif(btrim(coalesce(p_shipbubble_courier_id, '')), ''),
        shipbubble_courier_name = btrim(p_shipbubble_courier_name),
        shipbubble_service_code = btrim(p_shipbubble_service_code),
        shipbubble_waybill_url = v_waybill_url,
        shipbubble_package_dimension = p_package_dimension,
        shipbubble_category_id = p_category_id,
        delivery_method = 'third_party',
        delivery_fee_kobo = p_delivery_fee_kobo,
        pickup_address = jsonb_build_object('address', v_pickup_address),
        carrier_tracking_number = coalesce(v_tracking_number, carrier_tracking_number),
        tracking_url = coalesce(v_tracking_url, tracking_url),
        estimated_delivery_date = coalesce(p_estimated_delivery_date, estimated_delivery_date),
        status = case when status in ('awaiting_vendor', 'ready_for_pickup') then 'assigned' else status end
    where id = p_shipment_id;

    if v_shipment.status in ('awaiting_vendor', 'ready_for_pickup') then
      insert into public.shipment_events (shipment_id, status, description, created_by)
      values (p_shipment_id, 'assigned', 'Shipbubble label created for ' || btrim(p_shipbubble_courier_name) || '.', auth.uid());
    end if;

    insert into public.admin_audit_log (actor_id, actor_email, action, entity_type, entity_id, details)
    values (
      auth.uid(), auth.jwt() ->> 'email', 'shipment.shipbubble_booking_completed',
      'shipment', p_shipment_id::text,
      jsonb_build_object(
        'shipbubble_order_id', btrim(p_shipbubble_order_id),
        'courier_name', btrim(p_shipbubble_courier_name),
        'delivery_fee_kobo', p_delivery_fee_kobo
      )
    );
  else
    update public.shipments
    set shipbubble_booking_state = p_booking_state
    where id = p_shipment_id;

    insert into public.admin_audit_log (actor_id, actor_email, action, entity_type, entity_id, details)
    values (
      auth.uid(), auth.jwt() ->> 'email', 'shipment.shipbubble_booking_' || p_booking_state,
      'shipment', p_shipment_id::text,
      jsonb_build_object('reason', nullif(btrim(coalesce(p_failure_reason, '')), ''))
    );
  end if;
end;
$$;

create or replace function public.apply_shipbubble_webhook(
  p_event_hash text,
  p_event_type text,
  p_shipbubble_order_id text,
  p_shipbubble_status text,
  p_courier_tracking_number text default null,
  p_tracking_url text default null,
  p_waybill_url text default null,
  p_courier_name text default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_shipment public.shipments%rowtype;
  v_next_status text;
  v_tracking_url text := nullif(btrim(coalesce(p_tracking_url, '')), '');
  v_waybill_url text := nullif(btrim(coalesce(p_waybill_url, '')), '');
  v_tracking_number text := nullif(btrim(coalesce(p_courier_tracking_number, '')), '');
  v_status_rank integer;
  v_current_rank integer;
begin
  if auth.role() <> 'service_role' then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if p_event_hash !~ '^[0-9a-f]{64}$'
    or char_length(coalesce(p_event_type, '')) not between 1 and 80
    or char_length(coalesce(p_shipbubble_order_id, '')) not between 1 and 120
    or char_length(coalesce(p_shipbubble_status, '')) not between 1 and 80
    or char_length(coalesce(p_courier_tracking_number, '')) > 120
    or char_length(coalesce(p_tracking_url, '')) > 2048
    or char_length(coalesce(p_waybill_url, '')) > 2048
    or char_length(coalesce(p_courier_name, '')) > 120
    or (p_tracking_url is not null and p_tracking_url !~* '^https://[^/?#[:space:]]+([/?#][^[:space:]]*)?$')
    or (p_waybill_url is not null and p_waybill_url !~* '^https://[^/?#[:space:]]+([/?#][^[:space:]]*)?$')
  then
    raise exception 'invalid Shipbubble webhook data' using errcode = '22023';
  end if;

  select * into v_shipment
  from public.shipments
  where shipbubble_order_id = p_shipbubble_order_id
  for update;
  if not found then
    return 'missing';
  end if;

  insert into public.shipbubble_webhook_events (event_hash, shipbubble_order_id, event_type)
  values (p_event_hash, p_shipbubble_order_id, p_event_type)
  on conflict (event_hash) do nothing;
  if not found then
    return 'duplicate';
  end if;

  v_next_status := case lower(p_shipbubble_status)
    when 'pending' then 'assigned'
    when 'confirmed' then 'assigned'
    when 'picked_up' then 'picked_up'
    when 'in_transit' then 'in_transit'
    when 'completed' then 'delivered'
    when 'cancelled' then 'delivery_failed'
    else null
  end;
  v_status_rank := case v_next_status
    when 'assigned' then 1
    when 'ready_for_pickup' then 2
    when 'picked_up' then 3
    when 'in_transit' then 4
    when 'delivered' then 5
    when 'delivery_failed' then 5
    when 'returned' then 6
    else 0
  end;
  v_current_rank := case v_shipment.status
    when 'awaiting_vendor' then 0
    when 'assigned' then 1
    when 'ready_for_pickup' then 2
    when 'picked_up' then 3
    when 'in_transit' then 4
    when 'delivered' then 5
    when 'delivery_failed' then 5
    when 'returned' then 6
    else 0
  end;

  update public.shipments
  set shipbubble_status = p_shipbubble_status,
      carrier_tracking_number = coalesce(v_tracking_number, carrier_tracking_number),
      tracking_url = coalesce(v_tracking_url, tracking_url),
      shipbubble_waybill_url = coalesce(v_waybill_url, shipbubble_waybill_url),
      shipbubble_courier_name = coalesce(nullif(btrim(coalesce(p_courier_name, '')), ''), shipbubble_courier_name),
      status = case
        when v_next_status is not null and v_status_rank > v_current_rank then v_next_status
        else status
      end,
      delivered_at = case
        when v_next_status = 'delivered' and v_status_rank > v_current_rank then now()
        else delivered_at
      end
  where id = v_shipment.id;

  if v_next_status is not null and v_status_rank > v_current_rank then
    insert into public.shipment_events (shipment_id, status, description)
    values (
      v_shipment.id,
      v_next_status,
      'Shipbubble reported shipment status: ' || p_shipbubble_status || '.'
    );
    if v_next_status in ('picked_up', 'in_transit') then
      update public.orders
      set status = 'shipped'
      where id = v_shipment.order_id
        and payment_status = 'paid'
        and status not in ('cancelled', 'refunded', 'delivered');
    elsif v_next_status = 'delivered'
      and not exists (
        select 1 from public.shipments
        where order_id = v_shipment.order_id and status <> 'delivered'
      )
    then
      update public.orders
      set status = 'delivered'
      where id = v_shipment.order_id
        and payment_status = 'paid'
        and status not in ('cancelled', 'refunded');
    end if;
  end if;

  return 'applied';
end;
$$;

revoke all on function public.admin_claim_shipbubble_booking(uuid) from public, anon, authenticated;
grant execute on function public.admin_claim_shipbubble_booking(uuid) to authenticated;

revoke all on function public.admin_get_shipbubble_booking_info(uuid) from public, anon, authenticated;
grant execute on function public.admin_get_shipbubble_booking_info(uuid) to authenticated;

revoke all on function public.admin_record_shipbubble_booking(
  uuid, text, text, text, text, text, text, text, text, text, bigint, text, date, jsonb, integer, text
) from public, anon, authenticated;
grant execute on function public.admin_record_shipbubble_booking(
  uuid, text, text, text, text, text, text, text, text, text, bigint, text, date, jsonb, integer, text
) to authenticated;

revoke all on function public.apply_shipbubble_webhook(text, text, text, text, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.apply_shipbubble_webhook(text, text, text, text, text, text, text, text)
  to service_role;

notify pgrst, 'reload schema';

commit;
