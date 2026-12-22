begin;

create or replace function public.admin_get_commission_reports(
  p_date_from date default null,
  p_date_to date default null,
  p_scope_type text default null,
  p_scope_id uuid default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
  v_max_safe_integer numeric := 9007199254740991;
begin
  if auth.uid() is null or not public.admin_has_permission('commission_reports.read') then
    raise exception 'not authorized to read commission reports' using errcode = '42501';
  end if;

  if (p_date_from is not null and not pg_catalog.isfinite(p_date_from))
    or (p_date_to is not null and not pg_catalog.isfinite(p_date_to))
    or (p_date_from is not null and p_date_to is not null and p_date_from > p_date_to)
    or (p_scope_type is not null and p_scope_type not in ('default', 'category', 'subcategory', 'vendor'))
    or (p_scope_id is not null and (p_scope_type is null or p_scope_type = 'default'))
  then
    raise exception 'invalid commission report filters' using errcode = '22023';
  end if;

  with returned_quantities as materialized (
    select
      request_item.order_item_id,
      sum(request_item.quantity)::numeric as quantity
    from public.customer_order_requests as request
    join public.customer_order_request_items as request_item
      on request_item.request_id = request.id
    where request.request_type = 'return'
      and request.status = 'completed'
    group by request_item.order_item_id
  ),
  report_items as materialized (
    select
      order_item.id as order_item_id,
      order_item.order_id,
      order_item.product_id,
      order_item.vendor_id,
      order_item.commission_kobo::numeric as gross_commission_kobo,
      least(
        order_item.commission_kobo::numeric,
        greatest(
          order_item.unit_price_kobo::numeric * coalesce(returned.quantity, 0)
            - pg_catalog.floor(
              order_item.vendor_subtotal_kobo::numeric
                * coalesce(returned.quantity, 0)
                / order_item.quantity
            ),
          0
        )
      ) as refunded_commission_kobo,
      greatest(
        order_item.commission_kobo::numeric
          - least(
            order_item.commission_kobo::numeric,
            greatest(
              order_item.unit_price_kobo::numeric * coalesce(returned.quantity, 0)
                - pg_catalog.floor(
                  order_item.vendor_subtotal_kobo::numeric
                    * coalesce(returned.quantity, 0)
                    / order_item.quantity
                ),
              0
            )
          ),
        0
      ) as net_commission_kobo,
      orders.created_at,
      coalesce(order_item.commission_scope_type, 'default') as rule_scope_type,
      rule.scope_id as rule_scope_id,
      case coalesce(order_item.commission_scope_type, 'default')
        when 'default' then case
          when order_item.commission_rule_id is null then 'Default / legacy snapshot'
          else 'Default'
        end
        when 'category' then coalesce(rule_category.name, 'Category unavailable')
        when 'subcategory' then coalesce(rule_subcategory.name, 'Subcategory unavailable')
        when 'vendor' then coalesce(
          nullif(rule_vendor.store_name, ''),
          nullif(rule_vendor.business_name, ''),
          'Vendor unavailable'
        )
      end as rule_scope_display_name,
      product.category_id,
      category.name as category_name,
      product.subcategory_id,
      subcategory.name as subcategory_name,
      vendor.store_name,
      vendor.business_name,
      vendor.is_platform_store
    from public.order_items as order_item
    join public.orders as orders
      on orders.id = order_item.order_id
    left join returned_quantities as returned
      on returned.order_item_id = order_item.id
    left join public.commission_rules as rule
      on rule.id = order_item.commission_rule_id
    left join public.products as product
      on product.id = order_item.product_id
    left join public.categories as category
      on category.id = product.category_id
    left join public.categories as subcategory
      on subcategory.id = product.subcategory_id
    left join public.vendor_profiles as vendor
      on vendor.user_id = order_item.vendor_id
    left join public.categories as rule_category
      on rule.scope_type = 'category'
      and rule_category.id = rule.scope_id
    left join public.categories as rule_subcategory
      on rule.scope_type = 'subcategory'
      and rule_subcategory.id = rule.scope_id
    left join public.vendor_profiles as rule_vendor
      on rule.scope_type = 'vendor'
      and rule_vendor.user_id = rule.scope_id
    where orders.payment_status in ('paid', 'partially_refunded')
      and (p_date_from is null or orders.created_at >= (p_date_from::timestamp at time zone 'UTC'))
      and (p_date_to is null or orders.created_at < ((p_date_to + 1)::timestamp at time zone 'UTC'))
      and (p_scope_type is null or coalesce(order_item.commission_scope_type, 'default') = p_scope_type)
      and (p_scope_id is null or rule.scope_id = p_scope_id)
  ),
  totals as (
    select
      coalesce(sum(gross_commission_kobo), 0) as gross_commission_kobo,
      coalesce(sum(refunded_commission_kobo), 0) as refunded_commission_kobo,
      coalesce(sum(net_commission_kobo), 0) as net_commission_kobo
    from report_items
  ),
  daily_totals as (
    select
      (created_at at time zone 'UTC')::date as commission_date,
      sum(gross_commission_kobo) as gross_commission_kobo,
      sum(refunded_commission_kobo) as refunded_commission_kobo,
      sum(net_commission_kobo) as net_commission_kobo
    from report_items
    group by (created_at at time zone 'UTC')::date
  ),
  category_totals as (
    select
      category_id,
      coalesce(category_name, 'Uncategorized') as category_name,
      sum(gross_commission_kobo) as gross_commission_kobo,
      sum(refunded_commission_kobo) as refunded_commission_kobo,
      sum(net_commission_kobo) as net_commission_kobo
    from report_items
    group by category_id, category_name
  ),
  subcategory_totals as (
    select
      category_id,
      coalesce(category_name, 'Uncategorized') as category_name,
      subcategory_id,
      coalesce(subcategory_name, 'Unclassified') as subcategory_name,
      sum(gross_commission_kobo) as gross_commission_kobo,
      sum(refunded_commission_kobo) as refunded_commission_kobo,
      sum(net_commission_kobo) as net_commission_kobo
    from report_items
    group by category_id, category_name, subcategory_id, subcategory_name
  ),
  vendor_totals as (
    select
      vendor_id,
      coalesce(nullif(store_name, ''), nullif(business_name, ''), 'Vendor unavailable') as vendor_name,
      sum(gross_commission_kobo) as gross_commission_kobo,
      sum(refunded_commission_kobo) as refunded_commission_kobo,
      sum(net_commission_kobo) as net_commission_kobo
    from report_items
    where vendor_id is not null
      and not is_platform_store
    group by vendor_id, store_name, business_name
  ),
  rule_scope_totals as (
    select
      rule_scope_type,
      rule_scope_id,
      coalesce(rule_scope_display_name, 'Scope unavailable') as scope_display_name,
      sum(gross_commission_kobo) as gross_commission_kobo,
      sum(refunded_commission_kobo) as refunded_commission_kobo,
      sum(net_commission_kobo) as net_commission_kobo
    from report_items
    group by rule_scope_type, rule_scope_id, rule_scope_display_name
  )
  select pg_catalog.jsonb_build_object(
    'date_from', p_date_from,
    'date_to', p_date_to,
    'totals', pg_catalog.jsonb_build_object(
      'gross_commission_kobo', totals.gross_commission_kobo,
      'refunded_commission_kobo', totals.refunded_commission_kobo,
      'net_commission_kobo', totals.net_commission_kobo
    ),
    'by_day', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'date', daily.commission_date,
        'gross_commission_kobo', daily.gross_commission_kobo,
        'refunded_commission_kobo', daily.refunded_commission_kobo,
        'net_commission_kobo', daily.net_commission_kobo
      ) order by daily.commission_date)
      from daily_totals as daily
    ), '[]'::jsonb),
    'by_category', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'category_id', category.category_id,
        'category_name', category.category_name,
        'gross_commission_kobo', category.gross_commission_kobo,
        'refunded_commission_kobo', category.refunded_commission_kobo,
        'net_commission_kobo', category.net_commission_kobo
      ) order by category.category_name, category.category_id)
      from category_totals as category
    ), '[]'::jsonb),
    'by_subcategory', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'category_id', subcategory.category_id,
        'category_name', subcategory.category_name,
        'subcategory_id', subcategory.subcategory_id,
        'subcategory_name', subcategory.subcategory_name,
        'gross_commission_kobo', subcategory.gross_commission_kobo,
        'refunded_commission_kobo', subcategory.refunded_commission_kobo,
        'net_commission_kobo', subcategory.net_commission_kobo
      ) order by subcategory.category_name, subcategory.subcategory_name, subcategory.subcategory_id)
      from subcategory_totals as subcategory
    ), '[]'::jsonb),
    'by_vendor', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'vendor_id', vendor.vendor_id,
        'vendor_name', vendor.vendor_name,
        'gross_commission_kobo', vendor.gross_commission_kobo,
        'refunded_commission_kobo', vendor.refunded_commission_kobo,
        'net_commission_kobo', vendor.net_commission_kobo
      ) order by vendor.net_commission_kobo desc, vendor.vendor_name, vendor.vendor_id)
      from vendor_totals as vendor
    ), '[]'::jsonb),
    'by_rule_scope', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'scope_type', scope.rule_scope_type,
        'scope_id', scope.rule_scope_id,
        'scope_display_name', scope.scope_display_name,
        'gross_commission_kobo', scope.gross_commission_kobo,
        'refunded_commission_kobo', scope.refunded_commission_kobo,
        'net_commission_kobo', scope.net_commission_kobo
      ) order by scope.rule_scope_type, scope.scope_display_name, scope.rule_scope_id)
      from rule_scope_totals as scope
    ), '[]'::jsonb),
    'notes', pg_catalog.jsonb_build_object(
      'commission_basis', 'Persisted order_items.commission_kobo snapshots; current commission rules are never used to recalculate amounts.',
      'refund_basis', 'Completed returns only, using the existing proportional vendor-subtotal rounding convention.',
      'category_basis', 'Current product category assignments; historical category assignments are not snapshotted on order items.',
      'official_store_basis', 'Total and category/scope totals include official-store commission as the finance overview does; vendor breakdown excludes official stores.'
    )
  )
  into v_result
  from totals;

  if (v_result #>> '{totals,gross_commission_kobo}')::numeric > v_max_safe_integer
    or (v_result #>> '{totals,refunded_commission_kobo}')::numeric > v_max_safe_integer
    or (v_result #>> '{totals,net_commission_kobo}')::numeric > v_max_safe_integer
    or exists (
      select 1
      from jsonb_array_elements(v_result -> 'by_day') as row(value)
      where (row.value ->> 'gross_commission_kobo')::numeric > v_max_safe_integer
        or (row.value ->> 'refunded_commission_kobo')::numeric > v_max_safe_integer
        or (row.value ->> 'net_commission_kobo')::numeric > v_max_safe_integer
    )
    or exists (
      select 1
      from jsonb_array_elements(v_result -> 'by_category') as row(value)
      where (row.value ->> 'gross_commission_kobo')::numeric > v_max_safe_integer
        or (row.value ->> 'refunded_commission_kobo')::numeric > v_max_safe_integer
        or (row.value ->> 'net_commission_kobo')::numeric > v_max_safe_integer
    )
    or exists (
      select 1
      from jsonb_array_elements(v_result -> 'by_subcategory') as row(value)
      where (row.value ->> 'gross_commission_kobo')::numeric > v_max_safe_integer
        or (row.value ->> 'refunded_commission_kobo')::numeric > v_max_safe_integer
        or (row.value ->> 'net_commission_kobo')::numeric > v_max_safe_integer
    )
    or exists (
      select 1
      from jsonb_array_elements(v_result -> 'by_vendor') as row(value)
      where (row.value ->> 'gross_commission_kobo')::numeric > v_max_safe_integer
        or (row.value ->> 'refunded_commission_kobo')::numeric > v_max_safe_integer
        or (row.value ->> 'net_commission_kobo')::numeric > v_max_safe_integer
    )
    or exists (
      select 1
      from jsonb_array_elements(v_result -> 'by_rule_scope') as row(value)
      where (row.value ->> 'gross_commission_kobo')::numeric > v_max_safe_integer
        or (row.value ->> 'refunded_commission_kobo')::numeric > v_max_safe_integer
        or (row.value ->> 'net_commission_kobo')::numeric > v_max_safe_integer
    )
  then
    raise exception 'commission report totals exceed the supported range' using errcode = '22003';
  end if;

  return v_result;
end;
$$;

revoke all on function public.admin_get_commission_reports(date, date, text, uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.admin_get_commission_reports(date, date, text, uuid)
  to authenticated;

notify pgrst, 'reload schema';
commit;
