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
        'orders.read', 'orders.requests.review', 'orders.returns.receive', 'orders.refunds.record',
        'orders.address.read', 'finance.read', 'vendor_earnings.read',
        'shipments.read', 'shipments.manage', 'shipments.address.read',
        'delivery_partners.manage', 'categories.manage', 'audit.read', 'staff.read', 'staff.manage',
        'warehousing.read', 'warehousing.manage', 'warehousing.pricing.manage',
        'dashboard.ecommerce.read', 'dashboard.artisans.read', 'dashboard.storage.read',
        'dashboard.agents.read', 'dashboard.spacekoin.read', 'dashboard.rewards.read',
        'dashboard.communications.read', 'dashboard.business.read',
        'dashboard.system_settings.read', 'services.read'
      ) and role = 'super_admin' then true
      when p_permission in ('staff.read', 'staff.manage', 'audit.read', 'customers.manage', 'customers.enforce') then false
      when p_permission in ('customers.directory.read', 'users.read') then role in ('customer_support', 'support')
      when p_permission = 'orders.read' then role in ('operations', 'customer_support', 'support')
      when p_permission = 'orders.address.read' then role = 'operations'
      when p_permission = 'shipments.read' then role in ('operations', 'customer_support', 'support')
      when p_permission = 'shipments.address.read' then role = 'operations'
      when p_permission in ('shipments.manage', 'delivery_partners.manage') then role = 'operations'
      when p_permission in ('warehousing.read', 'warehousing.manage', 'warehousing.pricing.manage') then role = 'operations'
      when p_permission in ('finance.read', 'vendor_earnings.read', 'dashboard.spacekoin.read') then role = 'finance'
      when p_permission in ('vendors.read', 'vendors.review') then role in ('vendor_manager', 'moderator', 'support')
      when p_permission in ('products.read') then role in ('catalog_manager', 'moderator', 'support')
      when p_permission in ('products.review', 'categories.manage') then role in ('catalog_manager', 'moderator')
      when p_permission = 'dashboard.ecommerce.read' then role in ('operations', 'catalog_manager')
      when p_permission = 'dashboard.artisans.read' then role in ('vendor_manager', 'moderator')
      when p_permission = 'dashboard.storage.read' then role = 'operations'
      when p_permission in ('dashboard.rewards.read', 'dashboard.communications.read') then role in ('customer_support', 'support')
      when p_permission = 'services.read' then role in ('vendor_manager', 'customer_support', 'moderator', 'support')
      when p_permission in ('dashboard.agents.read', 'dashboard.business.read', 'dashboard.system_settings.read') then false
      else false
    end,
    false
  )
  from resolved_staff_role;
$$;

create or replace function public.admin_get_permissions()
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    array_agg(requested.permission order by requested.ordinality)
      filter (where public.admin_has_permission(requested.permission)),
    array[]::text[]
  )
  from unnest(array[
    'vendors.read',
    'vendors.review',
    'users.read',
    'products.read',
    'products.review',
    'orders.read',
    'orders.requests.review',
    'orders.returns.receive',
    'orders.refunds.record',
    'orders.address.read',
    'finance.read',
    'vendor_earnings.read',
    'shipments.read',
    'shipments.manage',
    'shipments.address.read',
    'delivery_partners.manage',
    'warehousing.read',
    'warehousing.manage',
    'warehousing.pricing.manage',
    'categories.manage',
    'audit.read',
    'staff.read',
    'staff.manage',
    'dashboard.ecommerce.read',
    'dashboard.artisans.read',
    'dashboard.storage.read',
    'dashboard.agents.read',
    'dashboard.spacekoin.read',
    'dashboard.rewards.read',
    'dashboard.communications.read',
    'dashboard.business.read',
    'dashboard.system_settings.read',
    'services.read'
  ]::text[]) with ordinality as requested(permission, ordinality);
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
    'catalog_manager', 'customer_support', 'moderator', 'support'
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

revoke all on function public.admin_has_permission(text) from public, anon, authenticated;
revoke all on function public.admin_get_permissions() from public, anon, authenticated;
revoke all on function public.admin_assign_staff_role(uuid, text) from public, anon, authenticated;
grant execute on function public.admin_has_permission(text) to authenticated;
grant execute on function public.admin_get_permissions() to authenticated;
grant execute on function public.admin_assign_staff_role(uuid, text) to authenticated;

notify pgrst, 'reload schema';

commit;
