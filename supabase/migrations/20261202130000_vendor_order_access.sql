create or replace function public.get_vendor_orders(p_order_id uuid default null)
returns table (
  order_id uuid,
  order_status text,
  payment_status text,
  created_at timestamptz,
  currency text,
  item_id uuid,
  product_id uuid,
  product_name text,
  unit_price_kobo bigint,
  quantity integer,
  line_total_kobo bigint,
  vendor_subtotal_kobo bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    o.id,
    o.status,
    o.payment_status,
    o.created_at,
    o.currency,
    oi.id,
    oi.product_id,
    oi.product_name,
    oi.unit_price_kobo,
    oi.quantity,
    oi.line_total_kobo,
    oi.vendor_subtotal_kobo
  from public.orders as o
  join public.order_items as oi on oi.order_id = o.id
  where auth.uid() is not null
    and oi.vendor_id = auth.uid()
    and (p_order_id is null or o.id = p_order_id)
  order by o.created_at desc, oi.id;
$$;

revoke all on function public.get_vendor_orders(uuid) from public, anon, authenticated;
grant execute on function public.get_vendor_orders(uuid) to authenticated;

notify pgrst, 'reload schema';
