alter table public.vendor_profiles
  drop constraint if exists vendor_business_details_required;

alter table public.vendor_profiles
  add column if not exists onboarding_status text not null default 'submitted'
    check (onboarding_status in ('draft', 'submitted', 'changes_requested'));

create or replace function public.notify_vendor_profile_events()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.verification_status = 'pending'
      and new.onboarding_status = 'submitted' then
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

  if old.onboarding_status is distinct from new.onboarding_status
    and new.onboarding_status = 'submitted'
    and new.verification_status = 'pending' then
    perform public.notify_staff(
      array['super_admin', 'vendor_manager', 'moderator'],
      'staff_vendor_review',
      'Vendor application needs review',
      'A vendor application is waiting for review.',
      '/dashboard/vendors?status=pending',
      'vendor-review:' || new.user_id::text || ':' || gen_random_uuid()::text
    );
  elsif old.verification_status is distinct from new.verification_status
    and new.verification_status in ('approved', 'rejected') then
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

  return new;
end;
$$;

drop trigger if exists notifications_vendor_profile_update on public.vendor_profiles;
create trigger notifications_vendor_profile_update
  after update of verification_status, onboarding_status on public.vendor_profiles
  for each row execute function public.notify_vendor_profile_events();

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
  application_status text;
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

  select verification_status, onboarding_status
  into previous_status, application_status
  from public.vendor_profiles
  where user_id = p_vendor_id
  for update;
  if not found then
    raise exception 'vendor not found' using errcode = 'P0002';
  end if;
  if application_status <> 'submitted' then
    raise exception 'vendor application is not ready for review' using errcode = '22023';
  end if;

  update public.vendor_profiles
  set verification_status = p_decision,
      onboarding_status = case when p_decision = 'rejected' then 'changes_requested' else 'submitted' end,
      reviewed_by = auth.uid(),
      reviewed_at = now(),
      review_note = clean_note
  where user_id = p_vendor_id;

  perform public.record_admin_action(
    'vendor.' || p_decision,
    'vendor_profile',
    p_vendor_id::text,
    jsonb_build_object('previous_status', previous_status, 'note', clean_note)
  );
end;
$$;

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
      count(*) filter (where payment_status in ('paid', 'partially_refunded')) as paid_order_count,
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
      and onboarding_status = 'submitted'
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

notify pgrst, 'reload schema';
