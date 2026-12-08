begin;

create or replace function public.admin_list_orders_needing_fulfillment()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_orders jsonb;
begin
  if not public.admin_has_permission('shipments.manage') then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', rows.id,
    'status', rows.status,
    'total_kobo', rows.total_kobo,
    'delivery_fee_kobo', rows.delivery_fee_kobo,
    'currency', rows.currency,
    'created_at', rows.created_at,
    'item_count', rows.item_count,
    'vendor_count', rows.vendor_count
  ) order by rows.created_at desc), '[]'::jsonb)
  into v_orders
  from (
    select
      o.id,
      o.status,
      o.total_kobo,
      o.delivery_fee_kobo,
      o.currency,
      o.created_at,
      count(oi.id)::integer as item_count,
      count(distinct oi.vendor_id)::integer as vendor_count
    from public.orders as o
    join public.order_items as oi on oi.order_id = o.id
    where o.payment_status = 'paid'
      and not o.stock_conflict
      and o.status not in ('cancelled', 'refunded', 'shipped', 'delivered')
      and exists (
        select 1
        from public.order_items as missing_items
        where missing_items.order_id = o.id
          and not exists (
            select 1 from public.shipment_items as si
            where si.order_item_id = missing_items.id
          )
      )
    group by o.id
    order by o.created_at desc
    limit 100
  ) as rows;

  return v_orders;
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
  v_can_read_address boolean := public.admin_has_permission('shipments.address.read');
begin
  if not public.admin_has_permission('shipments.manage') then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'id', o.id,
    'status', o.status,
    'payment_status', o.payment_status,
    'stock_conflict', o.stock_conflict,
    'subtotal_kobo', o.subtotal_kobo,
    'delivery_fee_kobo', o.delivery_fee_kobo,
    'total_kobo', o.total_kobo,
    'currency', o.currency,
    'delivery_address', case when v_can_read_address then o.delivery_address else null end,
    'can_create', o.payment_status = 'paid'
      and not o.stock_conflict
      and o.status not in ('cancelled', 'refunded', 'shipped', 'delivered')
      and exists (select 1 from public.order_items as oi where oi.order_id = o.id)
      and not exists (
        select 1
        from public.order_items as oi
        left join public.vendor_profiles as v on v.user_id = oi.vendor_id
        where oi.order_id = o.id and (oi.vendor_id is null or v.user_id is null)
      ),
    'created_at', o.created_at
  )
  into v_order
  from public.orders as o
  where o.id = p_order_id;

  if v_order is null then
    raise exception 'order not found' using errcode = 'P0002';
  end if;

  if v_can_read_address then
    insert into public.admin_audit_log (
      actor_id, actor_email, action, entity_type, entity_id, details
    )
    values (
      auth.uid(), auth.jwt() ->> 'email', 'order.delivery_address.read',
      'order', p_order_id::text, '{}'::jsonb
    );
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
      count(*)::integer as item_count,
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

create or replace function public.admin_get_shipment(p_shipment_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_shipment jsonb;
  v_can_read_addresses boolean := public.admin_has_permission('shipments.address.read');
  v_can_read_audit boolean := public.admin_has_permission('audit.read');
begin
  if not public.admin_has_permission('shipments.read') then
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
    'carrier_tracking_number', s.carrier_tracking_number,
    'tracking_url', s.tracking_url,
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

  if v_can_read_addresses then
    insert into public.admin_audit_log (
      actor_id, actor_email, action, entity_type, entity_id, details
    )
    values (
      auth.uid(), auth.jwt() ->> 'email', 'shipment.address.read',
      'shipment', p_shipment_id::text, '{}'::jsonb
    );
  end if;

  return v_shipment;
end;
$$;

create or replace function public.mark_order_processing_after_shipment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.orders
  set status = 'processing'
  where id = new.order_id
    and payment_status = 'paid'
    and status = 'paid';
  return new;
end;
$$;

drop trigger if exists mark_order_processing_after_shipment on public.shipments;
create trigger mark_order_processing_after_shipment
  after insert on public.shipments
  for each row execute function public.mark_order_processing_after_shipment();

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
  v_order_id uuid;
  v_previous_status text;
  v_description text := nullif(btrim(coalesce(p_description, '')), '');
begin
  if not public.admin_has_permission('shipments.manage') then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if p_next_status is null or p_next_status not in (
    'awaiting_vendor', 'ready_for_pickup', 'assigned', 'picked_up',
    'in_transit', 'delivered', 'delivery_failed', 'returned'
  ) or char_length(coalesce(p_description, '')) > 500
  then
    raise exception 'invalid shipment status update' using errcode = '22023';
  end if;

  select order_id, status into v_order_id, v_previous_status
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

  if p_next_status in ('picked_up', 'in_transit') then
    update public.orders
    set status = 'shipped'
    where id = v_order_id
      and payment_status = 'paid'
      and status not in ('cancelled', 'refunded', 'delivered');
  elsif p_next_status = 'delivered'
    and not exists (
      select 1 from public.shipments
      where order_id = v_order_id and status <> 'delivered'
    )
  then
    update public.orders
    set status = 'delivered'
    where id = v_order_id
      and payment_status = 'paid'
      and status not in ('cancelled', 'refunded');
  end if;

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

create or replace function public.admin_update_shipment_tracking(
  p_shipment_id uuid,
  p_carrier_tracking_number text,
  p_tracking_url text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
  v_tracking_number text := nullif(btrim(coalesce(p_carrier_tracking_number, '')), '');
  v_tracking_url text := nullif(btrim(coalesce(p_tracking_url, '')), '');
begin
  if not public.admin_has_permission('shipments.manage') then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if char_length(coalesce(p_carrier_tracking_number, '')) > 120
    or char_length(coalesce(p_tracking_url, '')) > 2048
    or (v_tracking_url is not null and v_tracking_url !~* '^https://[^/?#[:space:]]+([/?#][^[:space:]]*)?$')
  then
    raise exception 'invalid tracking information' using errcode = '22023';
  end if;

  select status into v_status
  from public.shipments
  where id = p_shipment_id
  for update;

  if not found then
    raise exception 'shipment not found' using errcode = 'P0002';
  end if;
  if v_status in ('delivered', 'returned') then
    raise exception 'tracking information cannot be changed after shipment completion' using errcode = '22023';
  end if;

  update public.shipments
  set carrier_tracking_number = v_tracking_number,
      tracking_url = v_tracking_url
  where id = p_shipment_id;

  insert into public.admin_audit_log (actor_id, actor_email, action, entity_type, entity_id, details)
  values (
    auth.uid(),
    auth.jwt() ->> 'email',
    'shipment.tracking_updated',
    'shipment',
    p_shipment_id::text,
    jsonb_build_object(
      'carrier_tracking_number_set', v_tracking_number is not null,
      'tracking_url_set', v_tracking_url is not null
    )
  );
end;
$$;

create or replace function public.admin_update_shipment_eta(
  p_shipment_id uuid,
  p_estimated_delivery_date date
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
begin
  if not public.admin_has_permission('shipments.manage') then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  select status into v_status
  from public.shipments
  where id = p_shipment_id
  for update;

  if not found then
    raise exception 'shipment not found' using errcode = 'P0002';
  end if;
  if v_status in ('delivered', 'returned') then
    raise exception 'estimated delivery cannot be changed after shipment completion' using errcode = '22023';
  end if;

  update public.shipments
  set estimated_delivery_date = p_estimated_delivery_date
  where id = p_shipment_id;

  insert into public.admin_audit_log (actor_id, actor_email, action, entity_type, entity_id, details)
  values (
    auth.uid(),
    auth.jwt() ->> 'email',
    'shipment.eta_updated',
    'shipment',
    p_shipment_id::text,
    jsonb_build_object('estimated_delivery_date', p_estimated_delivery_date)
  );
end;
$$;

revoke all on function public.admin_list_orders_needing_fulfillment() from public, anon, authenticated;
grant execute on function public.admin_list_orders_needing_fulfillment() to authenticated;

revoke all on function public.admin_get_order_shipment_plan(uuid) from public, anon, authenticated;
grant execute on function public.admin_get_order_shipment_plan(uuid) to authenticated;

revoke all on function public.mark_order_processing_after_shipment() from public, anon, authenticated;
revoke all on function public.admin_update_shipment_status(uuid, text, text) from public, anon, authenticated;
grant execute on function public.admin_update_shipment_status(uuid, text, text) to authenticated;

revoke all on function public.admin_update_shipment_tracking(uuid, text, text) from public, anon, authenticated;
grant execute on function public.admin_update_shipment_tracking(uuid, text, text) to authenticated;

revoke all on function public.admin_update_shipment_eta(uuid, date) from public, anon, authenticated;
grant execute on function public.admin_update_shipment_eta(uuid, date) to authenticated;

notify pgrst, 'reload schema';

commit;
