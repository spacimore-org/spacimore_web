-- Requires the marketplace orders foundation and the admin foundation role helpers.

drop policy if exists "Admins can read marketplace orders" on public.orders;
create policy "Admins can read marketplace orders"
  on public.orders
  for select
  to authenticated
  using (public.admin_has_role('super_admin', 'support', 'operations'));

drop policy if exists "Admins can read marketplace order items" on public.order_items;
create policy "Admins can read marketplace order items"
  on public.order_items
  for select
  to authenticated
  using (public.admin_has_role('super_admin', 'support', 'operations'));

drop policy if exists "Admins can read user directory" on public.admin_user_directory;
create policy "Admins can read user directory"
  on public.admin_user_directory
  for select
  to authenticated
  using (
    public.admin_has_role('super_admin', 'support')
    or (
      public.admin_has_role('operations')
      and id in (select marketplace_orders.buyer_id from public.orders as marketplace_orders)
    )
  );
