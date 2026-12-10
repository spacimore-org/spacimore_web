begin;

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references auth.users (id) on delete cascade,
  notification_type text not null check (notification_type in (
    'order_paid',
    'vendor_new_order',
    'shipment_update',
    'vendor_status',
    'product_status',
    'staff_order_attention',
    'staff_vendor_review',
    'staff_product_review',
    'staff_shipment_exception'
  )),
  title text not null check (char_length(btrim(title)) between 1 and 160),
  body text not null check (char_length(btrim(body)) between 1 and 500),
  href text not null check (href like '/%' and href not like '//%' and char_length(href) <= 500),
  dedupe_key text not null check (char_length(dedupe_key) between 1 and 200),
  created_at timestamptz not null default now(),
  read_at timestamptz,
  constraint notifications_recipient_dedupe_unique unique (recipient_id, dedupe_key)
);

create index if not exists notifications_recipient_created_idx
  on public.notifications (recipient_id, created_at desc);
create index if not exists notifications_unread_recipient_idx
  on public.notifications (recipient_id, created_at desc)
  where read_at is null;

alter table public.notifications enable row level security;
revoke all on public.notifications from public, anon, authenticated;
grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

drop policy if exists "Users can read their notifications" on public.notifications;
create policy "Users can read their notifications"
  on public.notifications for select to authenticated
  using ((select auth.uid()) = recipient_id);

drop policy if exists "Users can mark their notifications read" on public.notifications;
create policy "Users can mark their notifications read"
  on public.notifications for update to authenticated
  using ((select auth.uid()) = recipient_id)
  with check ((select auth.uid()) = recipient_id);

create or replace function public.insert_notification(
  p_recipient_id uuid,
  p_type text,
  p_title text,
  p_body text,
  p_href text,
  p_dedupe_key text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.notifications (
    recipient_id, notification_type, title, body, href, dedupe_key
  )
  values (
    p_recipient_id, p_type, p_title, p_body, p_href, p_dedupe_key
  )
  on conflict (recipient_id, dedupe_key) do nothing;
end;
$$;

create or replace function public.notify_staff(
  p_roles text[],
  p_type text,
  p_title text,
  p_body text,
  p_href text,
  p_dedupe_key text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  staff_user record;
begin
  for staff_user in
    select u.id
    from auth.users as u
    where coalesce(u.raw_app_meta_data ->> 'role', '') = 'admin'
      and u.email_confirmed_at is not null
      and coalesce(u.raw_app_meta_data ->> 'suspended', 'false') = 'false'
      and coalesce(u.raw_app_meta_data ->> 'admin_role', 'super_admin') = any (p_roles)
  loop
    perform public.insert_notification(
      staff_user.id, p_type, p_title, p_body, p_href,
      p_dedupe_key || ':' || staff_user.id::text
    );
  end loop;
end;
$$;

create or replace function public.notify_order_events()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  vendor_record record;
  order_label text := upper(left(replace(new.id::text, '-', ''), 8));
begin
  if old.payment_status is distinct from new.payment_status
    and new.payment_status = 'paid'
  then
    perform public.insert_notification(
      new.buyer_id,
      'order_paid',
      'Payment confirmed',
      'Your payment for order #' || order_label || ' was confirmed.',
      '/dashboard/account/orders/' || new.id::text,
      'order-paid:' || new.id::text
    );

    for vendor_record in
      select distinct oi.vendor_id
      from public.order_items as oi
      where oi.order_id = new.id
        and oi.vendor_id is not null
    loop
      perform public.insert_notification(
        vendor_record.vendor_id,
        'vendor_new_order',
        'New paid order',
        'Order #' || order_label || ' includes items from your store.',
        '/vendor/orders/' || new.id::text,
        'vendor-order-paid:' || new.id::text
      );
    end loop;

    perform public.notify_staff(
      array['super_admin', 'operations'],
      'staff_order_attention',
      'Paid order needs fulfillment',
      'Order #' || order_label || ' is ready for fulfillment.',
      '/dashboard/fulfillment',
      'order-paid:' || new.id::text
    );
  end if;

  if new.stock_conflict is true and old.stock_conflict is distinct from true then
    perform public.notify_staff(
      array['super_admin', 'operations'],
      'staff_order_attention',
      'Paid order has a stock conflict',
      'Review order #' || order_label || ' before fulfillment.',
      '/dashboard/orders',
      'order-stock-conflict:' || new.id::text
    );
  end if;

  return new;
end;
$$;

drop trigger if exists notifications_order_events on public.orders;
create trigger notifications_order_events
  after update of payment_status, stock_conflict on public.orders
  for each row execute function public.notify_order_events();

create or replace function public.notify_shipment_events()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  shipment_record record;
  order_label text;
  readable_status text := replace(new.status, '_', ' ');
begin
  select s.order_id, s.vendor_id, o.buyer_id
  into shipment_record
  from public.shipments as s
  join public.orders as o on o.id = s.order_id
  where s.id = new.shipment_id;

  if not found then
    raise exception 'shipment order not found' using errcode = 'P0002';
  end if;

  order_label := upper(left(replace(shipment_record.order_id::text, '-', ''), 8));

  if new.status in ('picked_up', 'in_transit', 'delivered', 'delivery_failed', 'returned') then
    perform public.insert_notification(
      shipment_record.buyer_id,
      'shipment_update',
      'Delivery update',
      'Order #' || order_label || ' shipment is ' || readable_status || '.',
      '/dashboard/account/orders/' || shipment_record.order_id::text,
      'shipment-event:' || new.id::text
    );
  end if;

  if new.status = 'delivery_failed' then
    perform public.notify_staff(
      array['super_admin', 'operations', 'support', 'customer_support'],
      'staff_shipment_exception',
      'Delivery needs attention',
      'Order #' || order_label || ' shipment delivery failed.',
      '/dashboard/shipments',
      'shipment-exception:' || new.id::text
    );
  end if;

  return new;
end;
$$;

drop trigger if exists notifications_shipment_events on public.shipment_events;
create trigger notifications_shipment_events
  after insert on public.shipment_events
  for each row execute function public.notify_shipment_events();

create or replace function public.notify_vendor_profile_events()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.verification_status = 'pending' then
      perform public.notify_staff(
        array['super_admin', 'vendor_manager', 'moderator'],
        'staff_vendor_review',
        'Vendor application needs review',
        'A new vendor application is waiting for review.',
        '/dashboard/vendors?status=pending',
        'vendor-review:' || new.user_id::text
      );
    end if;
    return new;
  end if;

  if old.verification_status is distinct from new.verification_status then
    if new.verification_status = 'pending' then
      perform public.notify_staff(
        array['super_admin', 'vendor_manager', 'moderator'],
        'staff_vendor_review',
        'Vendor application needs review',
        'A vendor application is waiting for review.',
        '/dashboard/vendors?status=pending',
        'vendor-review:' || new.user_id::text || ':' || gen_random_uuid()::text
      );
    elsif new.verification_status in ('approved', 'rejected')
    then
      perform public.insert_notification(
        new.user_id,
        'vendor_status',
        case when new.verification_status = 'approved'
          then 'Seller account approved'
          else 'Seller application needs attention'
        end,
        case when new.verification_status = 'approved'
          then 'Your seller account has been approved.'
          else 'Your seller application was not approved. Review your seller dashboard for next steps.'
        end,
        '/vendor/dashboard',
          'vendor-status:' || new.user_id::text || ':' || gen_random_uuid()::text
      );
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists notifications_vendor_profile_insert on public.vendor_profiles;
create trigger notifications_vendor_profile_insert
  after insert on public.vendor_profiles
  for each row execute function public.notify_vendor_profile_events();

drop trigger if exists notifications_vendor_profile_update on public.vendor_profiles;
create trigger notifications_vendor_profile_update
  after update of verification_status on public.vendor_profiles
  for each row execute function public.notify_vendor_profile_events();

create or replace function public.notify_product_events()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.status = 'pending' then
      perform public.notify_staff(
        array['super_admin', 'catalog_manager', 'moderator'],
        'staff_product_review',
        'Product needs review',
        'A vendor product is waiting for approval.',
        '/dashboard/products?status=pending',
        'product-review:' || new.id::text
      );
    end if;
    return new;
  end if;

  if old.status is distinct from new.status then
    if new.status = 'pending' then
      perform public.notify_staff(
        array['super_admin', 'catalog_manager', 'moderator'],
        'staff_product_review',
        'Product needs review',
        'A vendor product is waiting for approval.',
        '/dashboard/products?status=pending',
        'product-review:' || new.id::text || ':' || gen_random_uuid()::text
      );
    elsif old.status = 'pending' and new.status in ('live', 'rejected') then
      perform public.insert_notification(
        new.vendor_id,
        'product_status',
        case when new.status = 'live' then 'Product approved' else 'Product not approved' end,
        case when new.status = 'live'
          then 'Your product "' || new.name || '" is now live in the marketplace.'
          else 'Your product "' || new.name || '" was not approved. Review your seller dashboard for next steps.'
        end,
        '/vendor/products/manage?status=' || new.status,
        'product-status:' || new.id::text || ':' || new.status
      );
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists notifications_product_insert on public.products;
create trigger notifications_product_insert
  after insert on public.products
  for each row execute function public.notify_product_events();

drop trigger if exists notifications_product_update on public.products;
create trigger notifications_product_update
  after update of status on public.products
  for each row execute function public.notify_product_events();

revoke all on function public.insert_notification(uuid, text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.notify_staff(text[], text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.notify_order_events() from public, anon, authenticated;
revoke all on function public.notify_shipment_events() from public, anon, authenticated;
revoke all on function public.notify_vendor_profile_events() from public, anon, authenticated;
revoke all on function public.notify_product_events() from public, anon, authenticated;

notify pgrst, 'reload schema';

commit;
