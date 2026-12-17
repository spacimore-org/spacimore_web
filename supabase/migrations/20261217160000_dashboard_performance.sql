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
    'audit.read'
  ]::text[]) with ordinality as requested(permission, ordinality);
$$;

revoke all on function public.admin_get_permissions() from public, anon, authenticated;
grant execute on function public.admin_get_permissions() to authenticated;

create or replace function public.admin_get_marketplace_dashboard_counts()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with order_counts as (
    select
      count(*) as order_count,
      count(*) filter (
        where payment_status in ('paid', 'partially_refunded')
      ) as paid_order_count,
      count(*) filter (where status = 'pending') as pending_order_count,
      count(*) filter (
        where payment_status = 'paid'
          and (status in ('pending', 'paid') or stock_conflict = true)
      ) as fulfillment_attention_count,
      count(*) filter (where stock_conflict = true) as stock_conflict_count
    from public.orders
  ),
  vendor_counts as (
    select count(*) as vendor_application_count
    from public.vendor_profiles
    where verification_status = 'pending'
  ),
  customer_counts as (
    select count(*) as customer_count
    from public.admin_user_directory
    where account_role = 'buyer'
  ),
  product_counts as (
    select count(*) as pending_product_count
    from public.products
    where status = 'pending'
  )
  select jsonb_build_object(
    'orderCount', order_counts.order_count,
    'paidOrderCount', order_counts.paid_order_count,
    'pendingOrderCount', order_counts.pending_order_count,
    'fulfillmentAttentionCount', order_counts.fulfillment_attention_count,
    'stockConflictCount', order_counts.stock_conflict_count,
    'vendorAppCount', vendor_counts.vendor_application_count,
    'customerCount', customer_counts.customer_count,
    'productCount', product_counts.pending_product_count
  )
  from order_counts
  cross join vendor_counts
  cross join customer_counts
  cross join product_counts;
$$;

revoke all on function public.admin_get_marketplace_dashboard_counts() from public, anon, authenticated;
grant execute on function public.admin_get_marketplace_dashboard_counts() to authenticated;

create or replace function public.get_vendor_dashboard_summary()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with current_vendor as (
    select auth.uid() as user_id
  ),
  product_metrics as (
    select
      count(*) as total_products,
      count(*) filter (where status = 'live') as live_products,
      count(*) filter (where status = 'pending') as pending_products,
      count(*) filter (where status = 'rejected') as rejected_products,
      coalesce(sum(stock_quantity) filter (where status = 'live'), 0) as total_stock,
      count(*) filter (
        where status = 'live' and stock_quantity > 0 and stock_quantity <= 5
      ) as low_stock_products,
      count(*) filter (
        where status = 'live' and stock_quantity = 0
      ) as out_of_stock_products
    from public.products
    where vendor_id = (select user_id from current_vendor)
  ),
  vendor_items as (
    select
      orders.id as order_id,
      orders.status as order_status,
      orders.payment_status,
      orders.created_at,
      order_items.id as item_id,
      order_items.product_name,
      order_items.quantity,
      order_items.line_total_kobo,
      order_items.vendor_subtotal_kobo
    from public.orders as orders
    join public.order_items as order_items on order_items.order_id = orders.id
    where order_items.vendor_id = (select user_id from current_vendor)
      and (select user_id from current_vendor) is not null
  ),
  order_metrics as (
    select
      count(distinct order_id) as total_orders,
      coalesce(
        sum(line_total_kobo) filter (
          where payment_status in ('paid', 'partially_refunded')
            and order_status not in ('cancelled', 'refunded')
        ),
        0
      ) as gross_sales_kobo
    from vendor_items
  ),
  recent_order_ids as (
    select order_id, max(created_at) as created_at
    from vendor_items
    group by order_id
    order by max(created_at) desc, order_id desc
    limit 5
  ),
  recent_orders as (
    select
      vendor_items.order_id,
      vendor_items.order_status,
      vendor_items.payment_status,
      vendor_items.created_at,
      sum(vendor_items.vendor_subtotal_kobo) as vendor_subtotal_kobo,
      count(*) as item_count,
      jsonb_agg(
        vendor_items.product_name || ' ' || chr(215) || ' ' || vendor_items.quantity::text
        order by vendor_items.item_id
      ) as products
    from vendor_items
    join recent_order_ids using (order_id)
    group by
      vendor_items.order_id,
      vendor_items.order_status,
      vendor_items.payment_status,
      vendor_items.created_at
  )
  select jsonb_build_object(
    'products', (
      select jsonb_build_object(
        'totalProducts', total_products,
        'liveProducts', live_products,
        'pendingProducts', pending_products,
        'rejectedProducts', rejected_products,
        'totalStock', total_stock,
        'lowStockProducts', low_stock_products,
        'outOfStockProducts', out_of_stock_products
      )
      from product_metrics
    ),
    'totalOrders', order_metrics.total_orders,
    'grossSalesKobo', order_metrics.gross_sales_kobo,
    'recentOrders', (
      select coalesce(
        jsonb_agg(
          jsonb_build_object(
            'id', recent_orders.order_id,
            'status', recent_orders.order_status,
            'paymentStatus', recent_orders.payment_status,
            'createdAt', recent_orders.created_at,
            'vendorSubtotalKobo', recent_orders.vendor_subtotal_kobo,
            'itemCount', recent_orders.item_count,
            'products', recent_orders.products
          )
          order by recent_orders.created_at desc, recent_orders.order_id desc
        ),
        '[]'::jsonb
      )
      from recent_orders
    )
  )
  from order_metrics;
$$;

revoke all on function public.get_vendor_dashboard_summary() from public, anon, authenticated;
grant execute on function public.get_vendor_dashboard_summary() to authenticated;

notify pgrst, 'reload schema';
