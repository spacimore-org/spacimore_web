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
        'commission_rules.read', 'commission_rules.manage', 'commission_reports.read',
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
      when p_permission in (
        'finance.read', 'vendor_earnings.read',
        'commission_rules.read', 'commission_reports.read',
        'dashboard.spacekoin.read'
      ) then role = 'finance'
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
    'commission_rules.read',
    'commission_rules.manage',
    'commission_reports.read',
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

revoke all on function public.admin_has_permission(text) from public, anon, authenticated;
revoke all on function public.admin_get_permissions() from public, anon, authenticated;
grant execute on function public.admin_has_permission(text) to authenticated;
grant execute on function public.admin_get_permissions() to authenticated;

create or replace function public.admin_list_commission_rules(
  p_page integer default 1,
  p_page_size integer default 50,
  p_scope_type text default null,
  p_is_active boolean default null,
  p_effective_at timestamptz default null,
  p_search text default null,
  p_sort_by text default 'created_at',
  p_sort_direction text default 'desc'
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_offset bigint;
  v_search text;
  v_result jsonb;
begin
  if auth.uid() is null or not public.admin_has_permission('commission_rules.read') then
    raise exception 'not authorized to read commission rules' using errcode = '42501';
  end if;

  if p_page is null or p_page < 1
    or p_page_size is null or p_page_size < 1 or p_page_size > 100
    or (p_page::bigint - 1) * p_page_size > 100000000
    or (p_scope_type is not null and p_scope_type not in ('default', 'category', 'subcategory', 'vendor'))
    or (p_effective_at is not null and not pg_catalog.isfinite(p_effective_at))
    or (p_search is not null and char_length(p_search) > 100)
    or p_sort_by is null or p_sort_by not in ('scope_type', 'commission_bps', 'effective_start_at', 'created_at', 'version', 'is_active')
    or p_sort_direction is null or p_sort_direction not in ('asc', 'desc')
  then
    raise exception 'invalid commission rule listing filters' using errcode = '22023';
  end if;

  v_offset := (p_page::bigint - 1) * p_page_size;
  v_search := nullif(btrim(p_search), '');

  with filtered as materialized (
    select
      rule.id,
      rule.scope_type,
      rule.scope_id,
      case rule.scope_type
        when 'default' then 'Default'
        when 'category' then coalesce(category.name, 'Category unavailable')
        when 'subcategory' then coalesce(subcategory.name, 'Subcategory unavailable')
        when 'vendor' then coalesce(nullif(vendor.store_name, ''), nullif(vendor.business_name, ''), 'Vendor unavailable')
      end as scope_display_name,
      rule.commission_bps,
      rule.commission_bps::numeric / 100 as commission_percentage,
      rule.minimum_commission_kobo,
      rule.maximum_commission_kobo,
      rule.effective_start_at,
      rule.effective_end_at,
      rule.is_active,
      rule.version,
      rule.created_by,
      rule.created_at
    from public.commission_rules as rule
    left join public.categories as category
      on rule.scope_type = 'category'
      and category.id = rule.scope_id
      and category.parent_id is null
    left join public.categories as subcategory
      on rule.scope_type = 'subcategory'
      and subcategory.id = rule.scope_id
      and subcategory.parent_id is not null
    left join public.vendor_profiles as vendor
      on rule.scope_type = 'vendor'
      and vendor.user_id = rule.scope_id
    where (p_scope_type is null or rule.scope_type = p_scope_type)
      and (p_is_active is null or rule.is_active = p_is_active)
      and (p_effective_at is null or (
        rule.effective_start_at <= p_effective_at
        and (rule.effective_end_at is null or p_effective_at < rule.effective_end_at)
      ))
      and (
        v_search is null
        or pg_catalog.strpos(pg_catalog.lower(rule.id::text), pg_catalog.lower(v_search)) > 0
        or pg_catalog.strpos(pg_catalog.lower(rule.scope_type), pg_catalog.lower(v_search)) > 0
        or pg_catalog.strpos(pg_catalog.lower(coalesce(rule.scope_id::text, '')), pg_catalog.lower(v_search)) > 0
        or pg_catalog.strpos(pg_catalog.lower(case rule.scope_type
          when 'default' then 'Default'
          when 'category' then coalesce(category.name, 'Category unavailable')
          when 'subcategory' then coalesce(subcategory.name, 'Subcategory unavailable')
          when 'vendor' then coalesce(nullif(vendor.store_name, ''), nullif(vendor.business_name, ''), 'Vendor unavailable')
        end), pg_catalog.lower(v_search)) > 0
      )
  ),
  ordered as materialized (
    select
      filtered.*,
      pg_catalog.row_number() over (
        order by
          case when p_sort_by = 'scope_type' and p_sort_direction = 'asc' then filtered.scope_type end asc nulls last,
          case when p_sort_by = 'scope_type' and p_sort_direction = 'desc' then filtered.scope_type end desc nulls last,
          case when p_sort_by = 'commission_bps' and p_sort_direction = 'asc' then filtered.commission_bps end asc nulls last,
          case when p_sort_by = 'commission_bps' and p_sort_direction = 'desc' then filtered.commission_bps end desc nulls last,
          case when p_sort_by = 'effective_start_at' and p_sort_direction = 'asc' then filtered.effective_start_at end asc nulls last,
          case when p_sort_by = 'effective_start_at' and p_sort_direction = 'desc' then filtered.effective_start_at end desc nulls last,
          case when p_sort_by = 'created_at' and p_sort_direction = 'asc' then filtered.created_at end asc nulls last,
          case when p_sort_by = 'created_at' and p_sort_direction = 'desc' then filtered.created_at end desc nulls last,
          case when p_sort_by = 'version' and p_sort_direction = 'asc' then filtered.version end asc nulls last,
          case when p_sort_by = 'version' and p_sort_direction = 'desc' then filtered.version end desc nulls last,
          case when p_sort_by = 'is_active' and p_sort_direction = 'asc' then filtered.is_active end asc nulls last,
          case when p_sort_by = 'is_active' and p_sort_direction = 'desc' then filtered.is_active end desc nulls last,
          filtered.id
      ) as page_order
    from filtered
  ),
  paged as materialized (
    select *
    from ordered
    where page_order > v_offset
      and page_order <= v_offset + p_page_size
  ),
  totals as (
    select pg_catalog.count(*) as total_count from filtered
  )
  select pg_catalog.jsonb_build_object(
    'page', p_page,
    'page_size', p_page_size,
    'total_count', totals.total_count,
    'total_pages', pg_catalog.ceil(totals.total_count::numeric / p_page_size)::bigint,
    'rules', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', paged.id,
        'scope_type', paged.scope_type,
        'scope_id', paged.scope_id,
        'scope_display_name', paged.scope_display_name,
        'commission_bps', paged.commission_bps,
        'commission_percentage', paged.commission_percentage,
        'minimum_commission_kobo', paged.minimum_commission_kobo,
        'maximum_commission_kobo', paged.maximum_commission_kobo,
        'effective_start_at', paged.effective_start_at,
        'effective_end_at', paged.effective_end_at,
        'is_active', paged.is_active,
        'version', paged.version,
        'created_by', paged.created_by,
        'created_at', paged.created_at
      ) order by paged.page_order)
      from paged
    ), '[]'::jsonb)
  )
  into v_result
  from totals;

  return v_result;
end;
$$;

revoke all on function public.admin_list_commission_rules(integer, integer, text, boolean, timestamptz, text, text, text)
  from public, anon, authenticated, service_role;
grant execute on function public.admin_list_commission_rules(integer, integer, text, boolean, timestamptz, text, text, text)
  to authenticated;

create or replace function public.admin_create_commission_rule(
  p_scope_type text,
  p_scope_id uuid,
  p_commission_bps integer,
  p_minimum_commission_kobo bigint,
  p_maximum_commission_kobo bigint,
  p_effective_start_at timestamptz,
  p_effective_end_at timestamptz,
  p_change_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_change_reason text;
  v_version integer;
  v_rule public.commission_rules%rowtype;
begin
  if auth.uid() is null or not public.admin_has_permission('commission_rules.manage') then
    raise exception 'not authorized to manage commission rules' using errcode = '42501';
  end if;

  if p_scope_type is null
    or p_scope_type not in ('default', 'category', 'subcategory', 'vendor')
    or (p_scope_type = 'default' and p_scope_id is not null)
    or (p_scope_type <> 'default' and p_scope_id is null)
    or p_commission_bps is null or p_commission_bps not between 0 and 10000
    or p_minimum_commission_kobo is null
    or p_minimum_commission_kobo not between 0 and 9007199254740991
    or (p_maximum_commission_kobo is not null and (
      p_maximum_commission_kobo < p_minimum_commission_kobo
      or p_maximum_commission_kobo > 9007199254740991
    ))
    or p_effective_start_at is null
    or not pg_catalog.isfinite(p_effective_start_at)
    or p_effective_start_at <= transaction_timestamp()
    or (p_effective_end_at is not null and (
      not pg_catalog.isfinite(p_effective_end_at)
      or p_effective_end_at <= p_effective_start_at
    ))
  then
    raise exception 'invalid commission rule terms or effective period' using errcode = '22023';
  end if;

  v_change_reason := nullif(btrim(p_change_reason), '');
  if v_change_reason is null or char_length(v_change_reason) > 1000 then
    raise exception 'a commission rule change reason is required' using errcode = '22023';
  end if;

  if p_scope_type = 'category' and not exists (
    select 1 from public.categories as category
    where category.id = p_scope_id and category.parent_id is null
  ) then
    raise exception 'commission category scope must reference a top-level category' using errcode = '23503';
  elsif p_scope_type = 'subcategory' and not exists (
    select 1 from public.categories as category
    where category.id = p_scope_id and category.parent_id is not null
  ) then
    raise exception 'commission subcategory scope must reference a subcategory' using errcode = '23503';
  elsif p_scope_type = 'vendor' and not exists (
    select 1 from public.vendor_profiles as vendor where vendor.user_id = p_scope_id
  ) then
    raise exception 'commission vendor scope must reference a vendor profile' using errcode = '23503';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      p_scope_type || ':' || coalesce(p_scope_id::text, 'default'),
      0
    )
  );
  perform pg_catalog.set_config('app.commission_change_reason', v_change_reason, true);

  if exists (
    select 1
    from public.commission_rules as rule
    where rule.is_active
      and rule.scope_type = p_scope_type
      and rule.scope_id is not distinct from p_scope_id
      and rule.effective_start_at >= p_effective_start_at
      and pg_catalog.tstzrange(rule.effective_start_at, rule.effective_end_at, '[)')
        && pg_catalog.tstzrange(p_effective_start_at, p_effective_end_at, '[)')
  ) then
    raise exception 'active commission rules for the same scope cannot overlap' using errcode = '23P01';
  end if;

  update public.commission_rules as rule
  set effective_end_at = p_effective_start_at
  where rule.is_active
    and rule.scope_type = p_scope_type
    and rule.scope_id is not distinct from p_scope_id
    and rule.effective_start_at < p_effective_start_at
    and (rule.effective_end_at is null or rule.effective_end_at > p_effective_start_at);

  select coalesce(pg_catalog.max(rule.version), 0) + 1
  into v_version
  from public.commission_rules as rule
  where rule.scope_type = p_scope_type
    and rule.scope_id is not distinct from p_scope_id;

  insert into public.commission_rules (
    scope_type,
    scope_id,
    commission_bps,
    minimum_commission_kobo,
    maximum_commission_kobo,
    effective_start_at,
    effective_end_at,
    is_active,
    version
  )
  values (
    p_scope_type,
    p_scope_id,
    p_commission_bps,
    p_minimum_commission_kobo,
    p_maximum_commission_kobo,
    p_effective_start_at,
    p_effective_end_at,
    true,
    v_version
  )
  returning * into v_rule;

  return pg_catalog.jsonb_build_object(
    'id', v_rule.id,
    'scope_type', v_rule.scope_type,
    'scope_id', v_rule.scope_id,
    'commission_bps', v_rule.commission_bps,
    'minimum_commission_kobo', v_rule.minimum_commission_kobo,
    'maximum_commission_kobo', v_rule.maximum_commission_kobo,
    'effective_start_at', v_rule.effective_start_at,
    'effective_end_at', v_rule.effective_end_at,
    'is_active', v_rule.is_active,
    'version', v_rule.version,
    'created_by', v_rule.created_by,
    'created_at', v_rule.created_at
  );
end;
$$;

revoke all on function public.admin_create_commission_rule(text, uuid, integer, bigint, bigint, timestamptz, timestamptz, text)
  from public, anon, authenticated, service_role;
grant execute on function public.admin_create_commission_rule(text, uuid, integer, bigint, bigint, timestamptz, timestamptz, text)
  to authenticated;

create or replace function public.admin_deactivate_commission_rule(
  p_rule_id uuid,
  p_change_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_change_reason text;
  v_scope_type text;
  v_scope_id uuid;
begin
  if auth.uid() is null or not public.admin_has_permission('commission_rules.manage') then
    raise exception 'not authorized to manage commission rules' using errcode = '42501';
  end if;
  if p_rule_id is null then
    raise exception 'commission rule ID is required' using errcode = '22023';
  end if;

  v_change_reason := nullif(btrim(p_change_reason), '');
  if v_change_reason is null or char_length(v_change_reason) > 1000 then
    raise exception 'a commission rule change reason is required' using errcode = '22023';
  end if;

  select rule.scope_type, rule.scope_id
  into v_scope_type, v_scope_id
  from public.commission_rules as rule
  where rule.id = p_rule_id;
  if not found then
    raise exception 'commission rule not found or already inactive' using errcode = 'P0002';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      v_scope_type || ':' || coalesce(v_scope_id::text, 'default'),
      0
    )
  );
  perform pg_catalog.set_config('app.commission_change_reason', v_change_reason, true);

  update public.commission_rules
  set is_active = false
  where id = p_rule_id
    and is_active;

  if not found then
    raise exception 'commission rule not found or already inactive' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.admin_deactivate_commission_rule(uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function public.admin_deactivate_commission_rule(uuid, text)
  to authenticated;

create or replace function public.admin_list_commission_rule_history(
  p_rule_id uuid default null,
  p_page integer default 1,
  p_page_size integer default 50
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_offset bigint;
  v_result jsonb;
begin
  if auth.uid() is null or not public.admin_has_permission('commission_rules.read') then
    raise exception 'not authorized to read commission rule history' using errcode = '42501';
  end if;

  if p_page is null or p_page < 1
    or p_page_size is null or p_page_size < 1 or p_page_size > 100
    or (p_page::bigint - 1) * p_page_size > 100000000
  then
    raise exception 'invalid commission history pagination' using errcode = '22023';
  end if;
  v_offset := (p_page::bigint - 1) * p_page_size;

  with filtered as materialized (
    select
      history.id,
      history.rule_id,
      coalesce(
        nullif(history.new_values ->> 'version', '')::integer,
        nullif(history.previous_values ->> 'version', '')::integer
      ) as version,
      history.operation,
      history.previous_values,
      history.new_values,
      history.previous_effective_start_at,
      history.previous_effective_end_at,
      history.new_effective_start_at,
      history.new_effective_end_at,
      history.previous_is_active,
      history.new_is_active,
      history.actor_id,
      history.change_reason,
      history.created_at
    from public.commission_rule_history as history
    where p_rule_id is null or history.rule_id = p_rule_id
  ),
  paged as materialized (
    select *
    from filtered
    order by
      case when p_rule_id is not null then version end desc nulls last,
      created_at desc,
      id desc
    offset v_offset
    limit p_page_size
  )
  select pg_catalog.jsonb_build_object(
    'page', p_page,
    'page_size', p_page_size,
    'total_count', (select pg_catalog.count(*) from filtered),
    'total_pages', pg_catalog.ceil((select pg_catalog.count(*) from filtered)::numeric / p_page_size)::bigint,
    'entries', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', paged.id,
        'rule_id', paged.rule_id,
        'version', paged.version,
        'operation', paged.operation,
        'previous_values', paged.previous_values,
        'new_values', paged.new_values,
        'previous_effective_start_at', paged.previous_effective_start_at,
        'previous_effective_end_at', paged.previous_effective_end_at,
        'new_effective_start_at', paged.new_effective_start_at,
        'new_effective_end_at', paged.new_effective_end_at,
        'previous_is_active', paged.previous_is_active,
        'new_is_active', paged.new_is_active,
        'actor_id', paged.actor_id,
        'change_reason', paged.change_reason,
        'created_at', paged.created_at
      ) order by
        case when p_rule_id is not null then paged.version end desc nulls last,
        paged.created_at desc,
        paged.id desc)
      from paged
    ), '[]'::jsonb)
  )
  into v_result;

  return v_result;
end;
$$;

revoke all on function public.admin_list_commission_rule_history(uuid, integer, integer)
  from public, anon, authenticated, service_role;
grant execute on function public.admin_list_commission_rule_history(uuid, integer, integer)
  to authenticated;

notify pgrst, 'reload schema';
commit;
