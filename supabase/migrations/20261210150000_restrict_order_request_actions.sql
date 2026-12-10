begin;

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
        'orders.read', 'orders.requests.review', 'orders.returns.receive', 'orders.refunds.record', 'orders.address.read', 'finance.read', 'vendor_earnings.read',
        'shipments.read', 'shipments.manage', 'shipments.address.read',
        'delivery_partners.manage', 'categories.manage', 'audit.read', 'staff.read', 'staff.manage'
      ) and role = 'super_admin' then true
      when p_permission in ('staff.read', 'staff.manage', 'audit.read', 'customers.manage', 'customers.enforce') then false
      when p_permission in ('customers.directory.read', 'users.read') then role in ('customer_support', 'support')
      when p_permission = 'orders.read' then role in ('operations', 'customer_support', 'support')
      when p_permission = 'orders.address.read' then role = 'operations'
      when p_permission = 'shipments.read' then role in ('operations', 'customer_support', 'support')
      when p_permission = 'shipments.address.read' then role = 'operations'
      when p_permission in ('shipments.manage', 'delivery_partners.manage') then role = 'operations'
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

create or replace function public.admin_update_customer_order_request(
  p_request_id uuid,
  p_action text,
  p_note text default null,
  p_refund_reference text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request public.customer_order_requests%rowtype;
  v_order public.orders%rowtype;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_refund_reference text := nullif(btrim(coalesce(p_refund_reference, '')), '');
begin
  if p_action in ('approve', 'reject')
    and not public.admin_has_permission('orders.requests.review') then
    raise exception 'not authorized' using errcode = '42501';
  elsif p_action = 'items_received'
    and not public.admin_has_permission('orders.returns.receive') then
    raise exception 'not authorized' using errcode = '42501';
  elsif p_action = 'refund_recorded'
    and not public.admin_has_permission('orders.refunds.record') then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if p_action not in ('approve', 'reject', 'items_received', 'refund_recorded')
    or char_length(coalesce(p_note, '')) > 1000
    or char_length(coalesce(p_refund_reference, '')) > 120
  then
    raise exception 'invalid order request update' using errcode = '22023';
  end if;

  select * into v_request
  from public.customer_order_requests
  where id = p_request_id
  for update;
  if not found then
    raise exception 'order request not found' using errcode = 'P0002';
  end if;

  select * into v_order
  from public.orders
  where id = v_request.order_id
  for update;

  if p_action = 'approve' then
    if v_request.status <> 'requested'
      or v_order.payment_status not in ('paid', 'partially_refunded')
    then
      raise exception 'this request can no longer be approved' using errcode = '22023';
    end if;
    if v_request.request_type = 'cancellation' then
      if v_order.payment_status <> 'paid'
        or v_order.status not in ('paid', 'processing')
        or exists (
          select 1 from public.shipments as s
          where s.order_id = v_order.id
            and s.status in ('picked_up', 'in_transit', 'delivered', 'returned')
        )
      then
        raise exception 'the order has been dispatched and cannot be cancelled' using errcode = '22023';
      end if;
      update public.orders set status = 'cancelled', updated_at = now() where id = v_order.id;
      update public.customer_order_requests
      set status = 'refund_pending', resolution_note = v_note, updated_at = now()
      where id = p_request_id;
    else
      if v_order.status <> 'delivered' then
        raise exception 'the order is not eligible for a return' using errcode = '22023';
      end if;
      update public.customer_order_requests
      set status = 'approved', resolution_note = v_note, updated_at = now()
      where id = p_request_id;
    end if;
  elsif p_action = 'reject' then
    if v_request.status <> 'requested' then
      raise exception 'only new requests can be rejected' using errcode = '22023';
    end if;
    update public.customer_order_requests
    set status = 'rejected', resolution_note = v_note, updated_at = now()
    where id = p_request_id;
  elsif p_action = 'items_received' then
    if v_request.request_type <> 'return' or v_request.status <> 'approved' then
      raise exception 'only an approved return can be marked received' using errcode = '22023';
    end if;
    update public.products as p
    set stock_quantity = p.stock_quantity + returned.quantity
    from (
      select oi.product_id, sum(ri.quantity)::integer as quantity
      from public.customer_order_request_items as ri
      join public.order_items as oi on oi.id = ri.order_item_id
      where ri.request_id = p_request_id and oi.product_id is not null
      group by oi.product_id
    ) as returned
    where p.id = returned.product_id;
    update public.customer_order_requests
    set status = 'refund_pending', resolution_note = v_note, updated_at = now()
    where id = p_request_id;
  elsif p_action = 'refund_recorded' then
    if v_request.status <> 'refund_pending'
      or v_refund_reference is null
      or char_length(v_refund_reference) < 3
    then
      raise exception 'record a valid Paystack refund reference for a pending refund' using errcode = '22023';
    end if;
    update public.customer_order_requests
    set status = 'completed',
        refund_reference = v_refund_reference,
        resolution_note = coalesce(v_note, resolution_note),
        updated_at = now()
    where id = p_request_id;

    if v_request.request_type = 'cancellation' then
      if not v_order.stock_conflict then
        update public.products as p
        set stock_quantity = p.stock_quantity + cancelled.quantity
        from (
          select oi.product_id, sum(oi.quantity)::integer as quantity
          from public.order_items as oi
          where oi.order_id = v_order.id and oi.product_id is not null
          group by oi.product_id
        ) as cancelled
        where p.id = cancelled.product_id;
      end if;
      update public.orders
      set status = 'refunded', payment_status = 'refunded', updated_at = now()
      where id = v_order.id;
    else
      update public.orders
      set payment_status = case
        when payment_status = 'refunded' then 'refunded'
        else 'partially_refunded'
      end,
      updated_at = now()
      where id = v_order.id;
    end if;
  else
    raise exception 'unsupported order request action' using errcode = '22023';
  end if;

  insert into public.admin_audit_log (
    actor_id, actor_email, action, entity_type, entity_id, details
  )
  values (
    auth.uid(),
    auth.jwt() ->> 'email',
    'order.request.' || p_action,
    'order_request',
    p_request_id::text,
    jsonb_build_object('request_type', v_request.request_type, 'note', v_note)
  );
end;
$$;

commit;