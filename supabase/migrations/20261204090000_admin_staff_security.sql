-- Phase 1 staff management, live admin-role checks, and least-privilege address access.
-- This migration is forward-only. It does not modify checkout or payment functions.

begin;

-- The old foundation explicitly treated role-less admins as super admins.
-- Persist that established role before switching missing/invalid roles to deny.
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)
  || jsonb_build_object('admin_role', 'super_admin')
where raw_app_meta_data ->> 'role' = 'admin'
  and raw_app_meta_data ->> 'admin_role' is null;

create or replace function public.admin_current_staff_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when u.raw_app_meta_data ->> 'role' = 'admin'
      and u.email_confirmed_at is not null
      and coalesce(u.raw_app_meta_data ->> 'suspended', 'false') in ('false', 'true')
      and coalesce(u.raw_app_meta_data ->> 'suspended', 'false') = 'false'
      and u.raw_app_meta_data ->> 'admin_role' in (
        'super_admin', 'operations', 'finance', 'vendor_manager',
        'catalog_manager', 'customer_support', 'moderator', 'support'
      )
    then u.raw_app_meta_data ->> 'admin_role'
    else null
  end
  from auth.users as u
  where u.id = auth.uid();
$$;

create or replace function public.admin_is_active()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.admin_current_staff_role() is not null;
$$;

create or replace function public.admin_get_current_staff_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select public.admin_current_staff_role();
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.admin_is_active();
$$;

create or replace function public.admin_has_role(variadic allowed text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.admin_current_staff_role() = any(allowed), false);
$$;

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
        'orders.read', 'orders.address.read', 'finance.read', 'vendor_earnings.read',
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

revoke all on function public.admin_current_staff_role() from public, anon, authenticated;
revoke all on function public.admin_is_active() from public, anon, authenticated;
revoke all on function public.admin_get_current_staff_role() from public, anon, authenticated;
revoke all on function public.is_admin() from public, anon, authenticated;
revoke all on function public.admin_has_role(text[]) from public, anon, authenticated;
revoke all on function public.admin_has_permission(text) from public, anon, authenticated;
grant execute on function public.admin_is_active() to authenticated;
grant execute on function public.admin_get_current_staff_role() to authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.admin_has_role(text[]) to authenticated;
grant execute on function public.admin_has_permission(text) to authenticated;

drop policy if exists "Admins can read user directory" on public.admin_user_directory;
create policy "Admins can read user directory"
  on public.admin_user_directory
  for select
  to authenticated
  using (public.admin_has_permission('customers.directory.read'));

revoke select on table public.admin_user_directory from authenticated;
grant select (
  id, email, first_name, last_name, account_type, account_role,
  email_confirmed_at, created_at
) on public.admin_user_directory to authenticated;

drop policy if exists "Admins can read marketplace orders" on public.orders;
create policy "Admins can read marketplace orders"
  on public.orders
  for select
  to authenticated
  using (public.admin_has_permission('orders.read'));

drop policy if exists "Admins can read marketplace order items" on public.order_items;
create policy "Admins can read marketplace order items"
  on public.order_items
  for select
  to authenticated
  using (public.admin_has_permission('orders.read'));

drop policy if exists "Shipment staff can read shipment metadata" on public.shipments;
create policy "Shipment staff can read shipment metadata"
  on public.shipments for select to authenticated
  using (public.admin_has_permission('shipments.read'));

drop policy if exists "Shipment staff can read shipment items" on public.shipment_items;
create policy "Shipment staff can read shipment items"
  on public.shipment_items for select to authenticated
  using (public.admin_has_permission('shipments.read'));

drop policy if exists "Shipment staff can read shipment events" on public.shipment_events;
create policy "Shipment staff can read shipment events"
  on public.shipment_events for select to authenticated
  using (public.admin_has_permission('shipments.read'));

revoke select on table public.orders from authenticated;
revoke select (delivery_address) on public.orders from authenticated;
grant select (
  id, buyer_id, status, subtotal_kobo, commission_kobo, total_kobo, currency,
  paystack_reference, paid_at, created_at, updated_at, payment_status,
  payment_verified_at, stock_conflict, payment_failure_reason
) on public.orders to authenticated;

revoke select (pickup_address, delivery_address) on public.shipments from authenticated;

create or replace function public.admin_get_order_delivery_address(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_address jsonb;
begin
  if not public.admin_has_permission('orders.read')
    or not public.admin_has_permission('orders.address.read')
  then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  select o.delivery_address
  into v_address
  from public.orders as o
  where o.id = p_order_id;

  if not found then
    raise exception 'order not found' using errcode = 'P0002';
  end if;

  insert into public.admin_audit_log (
    actor_id, actor_email, action, entity_type, entity_id, details
  )
  values (
    auth.uid(), auth.jwt() ->> 'email', 'order.address.read',
    'order', p_order_id::text, '{}'::jsonb
  );

  return v_address;
end;
$$;

revoke all on function public.admin_get_order_delivery_address(uuid) from public, anon, authenticated;
grant execute on function public.admin_get_order_delivery_address(uuid) to authenticated;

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
  if not public.admin_has_permission('shipments.read') then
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

revoke all on function public.admin_list_shipments(text, text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.admin_list_shipments(text, text, text, integer, integer) to authenticated;

create or replace function public.admin_list_staff(
  p_search text default null,
  p_role text default null,
  p_status text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_search text := lower(btrim(coalesce(p_search, '')));
  v_result jsonb;
begin
  if not public.admin_has_permission('staff.read') then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if char_length(v_search) > 100
    or (p_role is not null and p_role not in (
      'super_admin', 'operations', 'finance', 'vendor_manager',
      'catalog_manager', 'customer_support', 'moderator', 'support'
    ))
    or (p_status is not null and p_status not in ('active', 'suspended', 'pending_invite'))
  then
    raise exception 'invalid staff filters' using errcode = '22023';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', staff.id,
    'email', staff.email,
    'role', staff.raw_app_meta_data ->> 'admin_role',
    'suspended', coalesce(staff.raw_app_meta_data ->> 'suspended', 'false') <> 'false',
    'created_at', staff.created_at,
    'email_confirmed_at', staff.email_confirmed_at,
    'last_sign_in_at', staff.last_sign_in_at,
    'status', case
      when coalesce(staff.raw_app_meta_data ->> 'suspended', 'false') <> 'false' then 'suspended'
      when staff.email_confirmed_at is null then 'pending_invite'
      else 'active'
    end
  ) order by staff.created_at desc, staff.id), '[]'::jsonb)
  into v_result
  from auth.users as staff
  where staff.raw_app_meta_data ->> 'role' = 'admin'
    and staff.raw_app_meta_data ->> 'admin_role' in (
      'super_admin', 'operations', 'finance', 'vendor_manager',
      'catalog_manager', 'customer_support', 'moderator', 'support'
    )
    and (p_role is null or staff.raw_app_meta_data ->> 'admin_role' = p_role)
    and (v_search = '' or position(v_search in lower(coalesce(staff.email, ''))) > 0)
    and (p_status is null or case
      when coalesce(staff.raw_app_meta_data ->> 'suspended', 'false') <> 'false' then 'suspended'
      when staff.email_confirmed_at is null then 'pending_invite'
      else 'active'
    end = p_status);

  return v_result;
end;
$$;

create or replace function public.admin_get_staff_member(p_staff_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  if not public.admin_has_permission('staff.read') then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'id', staff.id,
    'email', staff.email,
    'role', staff.raw_app_meta_data ->> 'admin_role',
    'suspended', coalesce(staff.raw_app_meta_data ->> 'suspended', 'false') <> 'false',
    'created_at', staff.created_at,
    'email_confirmed_at', staff.email_confirmed_at,
    'last_sign_in_at', staff.last_sign_in_at,
    'status', case
      when coalesce(staff.raw_app_meta_data ->> 'suspended', 'false') <> 'false' then 'suspended'
      when staff.email_confirmed_at is null then 'pending_invite'
      else 'active'
    end
  )
  into v_result
  from auth.users as staff
  where staff.id = p_staff_id
    and staff.raw_app_meta_data ->> 'role' = 'admin'
    and staff.raw_app_meta_data ->> 'admin_role' in (
      'super_admin', 'operations', 'finance', 'vendor_manager',
      'catalog_manager', 'customer_support', 'moderator', 'support'
    );

  if v_result is null then
    raise exception 'staff member not found' using errcode = 'P0002';
  end if;
  return v_result;
end;
$$;

create or replace function public.admin_assign_staff_role(p_staff_id uuid, p_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_target auth.users%rowtype;
  v_previous_role text;
  v_was_admin boolean;
  v_active_super_admins bigint;
begin
  if not public.admin_has_permission('staff.manage') then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if p_staff_id is null or p_staff_id = auth.uid() then
    raise exception 'staff cannot change their own role' using errcode = '42501';
  end if;
  if p_role is null or p_role not in (
    'super_admin', 'operations', 'finance', 'vendor_manager',
    'catalog_manager', 'customer_support'
  ) then
    raise exception 'invalid staff role' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(1129270852);
  select * into v_target from auth.users where id = p_staff_id for update;
  if not found then
    raise exception 'staff member not found' using errcode = 'P0002';
  end if;

  v_was_admin := v_target.raw_app_meta_data ->> 'role' = 'admin';
  v_previous_role := case when v_was_admin then v_target.raw_app_meta_data ->> 'admin_role' else null end;
  if coalesce(v_target.raw_app_meta_data ->> 'suspended', 'false') <> 'false' then
    raise exception 'reactivate suspended staff before changing their role' using errcode = '22023';
  end if;

  if v_was_admin and v_previous_role = 'super_admin' and p_role <> 'super_admin' then
    select count(*) into v_active_super_admins
    from auth.users
    where raw_app_meta_data ->> 'role' = 'admin'
      and raw_app_meta_data ->> 'admin_role' = 'super_admin'
      and email_confirmed_at is not null
      and coalesce(raw_app_meta_data ->> 'suspended', 'false') = 'false';
    if v_active_super_admins <= 1 then
      raise exception 'cannot demote the last active super admin' using errcode = '23514';
    end if;
  end if;

  update auth.users
  set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)
    || jsonb_build_object('role', 'admin', 'admin_role', p_role)
  where id = p_staff_id;

  insert into public.admin_audit_log (
    actor_id, actor_email, action, entity_type, entity_id, details
  )
  values (
    auth.uid(), auth.jwt() ->> 'email',
    case when v_was_admin then 'staff.role.updated' else 'staff.invited' end,
    'staff', p_staff_id::text,
    jsonb_build_object('previous_role', v_previous_role, 'role', p_role)
  );
end;
$$;

create or replace function public.admin_suspend_staff(p_staff_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_target auth.users%rowtype;
  v_role text;
  v_active_super_admins bigint;
begin
  if not public.admin_has_permission('staff.manage') then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if p_staff_id is null or p_staff_id = auth.uid() then
    raise exception 'staff cannot suspend themselves' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(1129270852);
  select * into v_target from auth.users where id = p_staff_id for update;
  if not found or v_target.raw_app_meta_data ->> 'role' <> 'admin' then
    raise exception 'staff member not found' using errcode = 'P0002';
  end if;
  if coalesce(v_target.raw_app_meta_data ->> 'suspended', 'false') <> 'false' then
    raise exception 'staff member is already suspended' using errcode = '22023';
  end if;

  v_role := v_target.raw_app_meta_data ->> 'admin_role';
  if v_role = 'super_admin' then
    select count(*) into v_active_super_admins
    from auth.users
    where raw_app_meta_data ->> 'role' = 'admin'
      and raw_app_meta_data ->> 'admin_role' = 'super_admin'
      and email_confirmed_at is not null
      and coalesce(raw_app_meta_data ->> 'suspended', 'false') = 'false';
    if v_active_super_admins <= 1 then
      raise exception 'cannot suspend the last active super admin' using errcode = '23514';
    end if;
  end if;

  update auth.users
  set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)
    || jsonb_build_object('suspended', true)
  where id = p_staff_id;

  insert into public.admin_audit_log (
    actor_id, actor_email, action, entity_type, entity_id, details
  )
  values (
    auth.uid(), auth.jwt() ->> 'email', 'staff.suspended',
    'staff', p_staff_id::text, jsonb_build_object('role', v_role)
  );
end;
$$;

create or replace function public.admin_reactivate_staff(p_staff_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_target auth.users%rowtype;
begin
  if not public.admin_has_permission('staff.manage') then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if p_staff_id is null or p_staff_id = auth.uid() then
    raise exception 'staff cannot reactivate themselves' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(1129270852);
  select * into v_target from auth.users where id = p_staff_id for update;
  if not found or v_target.raw_app_meta_data ->> 'role' <> 'admin' then
    raise exception 'staff member not found' using errcode = 'P0002';
  end if;
  if coalesce(v_target.raw_app_meta_data ->> 'suspended', 'false') = 'false' then
    raise exception 'staff member is already active' using errcode = '22023';
  end if;

  update auth.users
  set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) - 'suspended'
  where id = p_staff_id;

  insert into public.admin_audit_log (
    actor_id, actor_email, action, entity_type, entity_id, details
  )
  values (
    auth.uid(), auth.jwt() ->> 'email', 'staff.reactivated',
    'staff', p_staff_id::text, jsonb_build_object('role', v_target.raw_app_meta_data ->> 'admin_role')
  );
end;
$$;

revoke all on function public.admin_list_staff(text, text, text) from public, anon, authenticated;
revoke all on function public.admin_get_staff_member(uuid) from public, anon, authenticated;
revoke all on function public.admin_assign_staff_role(uuid, text) from public, anon, authenticated;
revoke all on function public.admin_suspend_staff(uuid) from public, anon, authenticated;
revoke all on function public.admin_reactivate_staff(uuid) from public, anon, authenticated;
grant execute on function public.admin_list_staff(text, text, text) to authenticated;
grant execute on function public.admin_get_staff_member(uuid) to authenticated;
grant execute on function public.admin_assign_staff_role(uuid, text) to authenticated;
grant execute on function public.admin_suspend_staff(uuid) to authenticated;
grant execute on function public.admin_reactivate_staff(uuid) to authenticated;

create or replace function public.admin_get_shipment(p_shipment_id uuid)
returns jsonb
language plpgsql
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

revoke all on function public.admin_get_shipment(uuid) from public, anon, authenticated;
grant execute on function public.admin_get_shipment(uuid) to authenticated;

drop policy if exists "Admins can read vendor profiles" on public.vendor_profiles;
create policy "Admins can read vendor profiles"
  on public.vendor_profiles for select to authenticated
  using (public.admin_has_permission('vendors.read'));

drop policy if exists "Admins can read vendor documents" on storage.objects;
create policy "Admins can read vendor documents"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'vendor-verification-documents'
    and public.admin_has_permission('vendors.review')
  );

drop policy if exists "Admins can read all products" on public.products;
create policy "Admins can read all products"
  on public.products for select to authenticated
  using (public.admin_has_permission('products.read'));

drop policy if exists "Admins can read all categories" on public.categories;
create policy "Admins can read all categories"
  on public.categories for select to authenticated
  using (public.admin_has_permission('products.read'));

drop policy if exists "Admins can read all product images" on public.product_images;
create policy "Admins can read all product images"
  on public.product_images for select to authenticated
  using (public.admin_has_permission('products.read'));

create or replace function public.record_admin_action(
  p_action text,
  p_entity_type text,
  p_entity_id text default null,
  p_details jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  safe_details jsonb;
begin
  if auth.uid() is null or not (
    (p_action in ('vendor.approved', 'vendor.rejected') and public.admin_has_permission('vendors.review'))
    or (p_action in ('product.live', 'product.rejected') and public.admin_has_permission('products.review'))
    or (p_action in ('category.create', 'category.update') and public.admin_has_permission('categories.manage'))
  ) then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  if p_action is null or p_entity_type is null or p_entity_id is null
    or char_length(p_entity_id) <> 36
    or p_entity_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    or not (
      (p_action in ('vendor.approved', 'vendor.rejected') and p_entity_type = 'vendor_profile')
      or (p_action in ('product.live', 'product.rejected') and p_entity_type = 'product')
      or (p_action in ('category.create', 'category.update') and p_entity_type = 'category')
    )
  then
    raise exception 'invalid audit event' using errcode = '22023';
  end if;

  if p_details is null or jsonb_typeof(p_details) is distinct from 'object' then
    raise exception 'invalid audit details' using errcode = '22023';
  end if;

  if p_entity_type in ('vendor_profile', 'product') then
    if not (p_details ? 'previous_status')
      or not (p_details ? 'note')
      or exists (
        select 1 from jsonb_object_keys(p_details) as detail_key(key)
        where detail_key.key not in ('previous_status', 'note')
      )
      or jsonb_typeof(p_details -> 'previous_status') is distinct from 'string'
      or jsonb_typeof(p_details -> 'note') not in ('string', 'null')
      or (jsonb_typeof(p_details -> 'note') = 'string' and char_length(p_details ->> 'note') > 1000)
    then
      raise exception 'invalid audit details' using errcode = '22023';
    end if;
    if (p_entity_type = 'vendor_profile' and p_details ->> 'previous_status' not in ('pending', 'approved', 'rejected'))
      or (p_entity_type = 'product' and p_details ->> 'previous_status' <> 'pending')
    then
      raise exception 'invalid previous status' using errcode = '22023';
    end if;
    safe_details := jsonb_build_object('previous_status', p_details ->> 'previous_status');
  else
    if not (p_details ?& array['name', 'slug', 'is_active'])
      or exists (
        select 1 from jsonb_object_keys(p_details) as detail_key(key)
        where detail_key.key not in ('name', 'slug', 'is_active')
      )
      or jsonb_typeof(p_details -> 'name') is distinct from 'string'
      or char_length(btrim(p_details ->> 'name')) not between 2 and 80
      or jsonb_typeof(p_details -> 'slug') is distinct from 'string'
      or char_length(p_details ->> 'slug') > 80
      or p_details ->> 'slug' !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
      or jsonb_typeof(p_details -> 'is_active') is distinct from 'boolean'
    then
      raise exception 'invalid audit details' using errcode = '22023';
    end if;
    safe_details := jsonb_build_object('is_active', p_details -> 'is_active');
  end if;

  insert into public.admin_audit_log (
    actor_id, actor_email, action, entity_type, entity_id, details
  )
  values (
    auth.uid(), auth.jwt() ->> 'email', p_action, p_entity_type, p_entity_id, safe_details
  );
end;
$$;

create or replace function public.review_vendor(
  p_vendor_id uuid,
  p_decision text,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  previous_status text;
  clean_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if not public.admin_has_permission('vendors.review') then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if p_decision not in ('approved', 'rejected') then
    raise exception 'invalid decision' using errcode = '22023';
  end if;
  if p_decision = 'rejected' and clean_note is null then
    raise exception 'a reason is required to reject a vendor' using errcode = '22023';
  end if;

  select verification_status into previous_status
  from public.vendor_profiles where user_id = p_vendor_id for update;
  if not found then
    raise exception 'vendor not found' using errcode = 'P0002';
  end if;

  update public.vendor_profiles
  set verification_status = p_decision, reviewed_by = auth.uid(),
      reviewed_at = now(), review_note = clean_note
  where user_id = p_vendor_id;

  perform public.record_admin_action(
    'vendor.' || p_decision, 'vendor_profile', p_vendor_id::text,
    jsonb_build_object('previous_status', previous_status, 'note', clean_note)
  );
end;
$$;

create or replace function public.review_product(
  p_product_id uuid,
  p_decision text,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  previous_status text;
  clean_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if not public.admin_has_permission('products.review') then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if p_decision not in ('live', 'rejected') then
    raise exception 'invalid decision' using errcode = '22023';
  end if;
  if p_decision = 'rejected' and clean_note is null then
    raise exception 'a reason is required to reject a product' using errcode = '22023';
  end if;

  select status into previous_status
  from public.products where id = p_product_id for update;
  if not found then
    raise exception 'product not found' using errcode = 'P0002';
  end if;
  if previous_status <> 'pending' then
    raise exception 'only pending products can be reviewed' using errcode = '22023';
  end if;

  update public.products
  set status = p_decision, reviewed_by = auth.uid(),
      reviewed_at = now(), review_note = clean_note
  where id = p_product_id;

  perform public.record_admin_action(
    'product.' || p_decision, 'product', p_product_id::text,
    jsonb_build_object('previous_status', previous_status, 'note', clean_note)
  );
end;
$$;

create or replace function public.save_category(
  p_name text,
  p_slug text,
  p_is_active boolean default true,
  p_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  category_id uuid;
begin
  if not public.admin_has_permission('categories.manage') then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  if p_id is null then
    insert into public.categories (name, slug, is_active)
    values (btrim(p_name), p_slug, coalesce(p_is_active, true))
    returning id into category_id;
  else
    update public.categories
    set name = btrim(p_name), slug = p_slug, is_active = coalesce(p_is_active, true)
    where id = p_id
    returning id into category_id;
    if category_id is null then
      raise exception 'category not found' using errcode = 'P0002';
    end if;
  end if;

  perform public.record_admin_action(
    case when p_id is null then 'category.create' else 'category.update' end,
    'category', category_id::text,
    jsonb_build_object('name', btrim(p_name), 'slug', p_slug, 'is_active', coalesce(p_is_active, true))
  );
  return category_id;
end;
$$;

revoke all on function public.record_admin_action(text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.record_admin_action(text, text, text, jsonb) to authenticated;
revoke all on function public.review_vendor(uuid, text, text) from public, anon, authenticated;
grant execute on function public.review_vendor(uuid, text, text) to authenticated;
revoke all on function public.review_product(uuid, text, text) from public, anon, authenticated;
grant execute on function public.review_product(uuid, text, text) to authenticated;
revoke all on function public.save_category(text, text, boolean, uuid) from public, anon, authenticated;
grant execute on function public.save_category(text, text, boolean, uuid) to authenticated;

notify pgrst, 'reload schema';

commit;
