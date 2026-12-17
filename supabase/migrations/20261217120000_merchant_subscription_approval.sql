-- Existing Paystack subscriptions continue to use their existing billing flow.
alter table public.merchant_subscriptions
  drop constraint if exists merchant_subscriptions_status_check,
  add constraint merchant_subscriptions_status_check
    check (status in ('pending', 'active', 'past_due', 'cancelled', 'failed', 'expired')),
  add column approval_status text
    check (approval_status is null or approval_status in
      ('awaiting_payment', 'order_received', 'in_progress', 'activated', 'refund_pending', 'refunded')),
  add column renewal_enabled boolean not null default true,
  add column requested_plan_key text
    check (requested_plan_key is null or requested_plan_key in ('passive', 'active', 'full', 'premium')),
  add column requested_plan_status text
    check (requested_plan_status is null or requested_plan_status in ('requested', 'approved'));

create table public.merchant_subscription_payment_methods (
  subscription_id uuid primary key references public.merchant_subscriptions(id) on delete cascade,
  email text not null,
  customer_code text not null,
  authorization_code text not null
);
alter table public.merchant_subscription_payment_methods enable row level security;
revoke all on public.merchant_subscription_payment_methods from public, anon, authenticated;
grant all on public.merchant_subscription_payment_methods to service_role;

create table public.merchant_subscription_refunds (
  id uuid primary key default gen_random_uuid(),
  subscription_id uuid not null unique references public.merchant_subscriptions(id) on delete cascade,
  reference text not null unique,
  transaction_reference text not null,
  amount_kobo bigint not null check (amount_kobo > 0),
  status text not null default 'pending'
    check (status in ('pending', 'processing', 'needs_attention', 'processed', 'failed')),
  provider_refund_id text unique,
  attempt_count integer not null default 0,
  last_error text,
  updated_at timestamptz not null default now()
);
alter table public.merchant_subscription_refunds enable row level security;
revoke all on public.merchant_subscription_refunds from public, anon, authenticated;
grant all on public.merchant_subscription_refunds to service_role;

create table public.merchant_subscription_renewal_attempts (
  id uuid primary key default gen_random_uuid(),
  subscription_id uuid not null references public.merchant_subscriptions(id) on delete cascade,
  cycle_start timestamptz not null,
  reference text not null unique,
  amount_kobo bigint not null check (amount_kobo > 0),
  plan_key text not null check (plan_key in ('passive', 'active', 'full', 'premium')),
  status text not null default 'processing'
    check (status in ('queued', 'processing', 'paid', 'failed', 'needs_attention')),
  created_at timestamptz not null default now(),
  unique (subscription_id, cycle_start)
);
alter table public.merchant_subscription_renewal_attempts enable row level security;
revoke all on public.merchant_subscription_renewal_attempts from public, anon, authenticated;
grant all on public.merchant_subscription_renewal_attempts to service_role;

create or replace function public.merchant_get_active_tier()
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_tier text;
begin
  if auth.uid() is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;
  select plan_key into v_tier
  from public.merchant_subscriptions
  where vendor_id = auth.uid()
    and status = 'active'
    and (
      approval_status is null
      or (approval_status = 'activated' and last_payment_at + interval '30 days' > now())
    )
  order by activated_at desc nulls last, created_at desc
  limit 1;
  return v_tier;
end;
$$;

create or replace function public.merchant_subscription_is_current(p_vendor_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.merchant_subscriptions s
    where s.vendor_id = p_vendor_id
      and s.status = 'active'
      and (
        s.approval_status is null
        or (s.approval_status = 'activated' and s.last_payment_at + interval '30 days' > now())
      )
  );
$$;

create or replace function public.guard_merchant_subscription_operation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.merchant_subscription_is_current(new.vendor_id) then
    raise exception 'current Merchant Studio subscription required' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists merchant_fulfilment_requires_current_subscription on public.merchant_fulfilment_jobs;
create trigger merchant_fulfilment_requires_current_subscription
  before insert on public.merchant_fulfilment_jobs
  for each row execute function public.guard_merchant_subscription_operation();

drop trigger if exists merchant_stock_transfer_requires_current_subscription on public.merchant_stock_transfers;
create trigger merchant_stock_transfer_requires_current_subscription
  before insert on public.merchant_stock_transfers
  for each row execute function public.guard_merchant_subscription_operation();

revoke all on function public.merchant_subscription_is_current(uuid) from public, anon, authenticated;
revoke all on function public.guard_merchant_subscription_operation() from public, anon, authenticated;

create or replace function public.confirm_merchant_subscription_payment(
  p_reference text,
  p_amount_kobo bigint,
  p_currency text,
  p_provider_customer_code text default null,
  p_provider_subscription_code text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_subscription public.merchant_subscriptions%rowtype;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'verified subscription confirmation is restricted to the server' using errcode = '42501';
  end if;
  select * into v_subscription from public.merchant_subscriptions
  where paystack_reference = p_reference for update;
  if not found then
    raise exception 'merchant subscription payment not found' using errcode = 'P0002';
  end if;
  if v_subscription.amount_kobo is distinct from p_amount_kobo
    or v_subscription.currency is distinct from p_currency then
    raise exception 'verified subscription amount does not match' using errcode = '22023';
  end if;

  if v_subscription.approval_status is not null then
    if v_subscription.approval_status = 'awaiting_payment' and v_subscription.status = 'pending' then
      update public.merchant_subscriptions
      set approval_status = 'order_received', last_payment_at = now(),
          provider_customer_code = coalesce(nullif(p_provider_customer_code, ''), provider_customer_code),
          updated_at = now()
      where id = v_subscription.id;
      perform public.insert_notification(
        v_subscription.vendor_id, 'vendor_status', 'Subscription order received',
        'Your payment was received and your Merchant Studio subscription is awaiting review.',
        '/vendor/merchant-studio/subscription', 'merchant-subscription-received:' || v_subscription.id::text
      );
      perform public.notify_staff(
        array['super_admin', 'operations'], 'staff_order_attention',
        'Merchant subscription needs review', 'A paid Merchant Studio subscription is awaiting review.',
        '/dashboard/warehousing', 'merchant-subscription-review:' || v_subscription.id::text
      );
      return jsonb_build_object('status', 'order_received');
    end if;
    if v_subscription.approval_status in ('order_received', 'in_progress', 'activated', 'refund_pending', 'refunded') then
      return jsonb_build_object('status', v_subscription.approval_status);
    end if;
    raise exception 'merchant subscription is not awaiting payment' using errcode = '22023';
  end if;

  if v_subscription.status = 'active' then
    update public.merchant_subscriptions
    set provider_customer_code = coalesce(nullif(p_provider_customer_code, ''), provider_customer_code),
        provider_subscription_code = coalesce(nullif(p_provider_subscription_code, ''), provider_subscription_code),
        updated_at = now()
    where id = v_subscription.id;
    return jsonb_build_object('status', 'active');
  end if;
  if v_subscription.status <> 'pending' then
    raise exception 'merchant subscription is not awaiting payment' using errcode = '22023';
  end if;
  update public.merchant_subscriptions
  set status = 'active', activated_at = coalesce(activated_at, now()), last_payment_at = now(),
      provider_customer_code = coalesce(nullif(p_provider_customer_code, ''), provider_customer_code),
      provider_subscription_code = coalesce(nullif(p_provider_subscription_code, ''), provider_subscription_code),
      updated_at = now()
  where id = v_subscription.id;
  return jsonb_build_object('status', 'active');
end;
$$;

create or replace function public.confirm_merchant_subscription_payment_v2(
  p_reference text,
  p_amount_kobo bigint,
  p_currency text,
  p_provider_customer_code text,
  p_provider_subscription_code text,
  p_authorization_code text,
  p_paid_at timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_subscription public.merchant_subscriptions%rowtype;
  v_result jsonb;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'verified subscription confirmation is restricted to the server' using errcode = '42501';
  end if;
  select * into v_subscription from public.merchant_subscriptions
  where paystack_reference = p_reference for update;
  if not found then
    raise exception 'merchant subscription payment not found' using errcode = 'P0002';
  end if;
  if v_subscription.approval_status is not null then
    if p_paid_at is null or p_paid_at > now() + interval '5 minutes'
      or p_paid_at < v_subscription.created_at - interval '5 minutes' then
      raise exception 'verified payment time is required' using errcode = '22023';
    end if;
    if v_subscription.approval_status = 'awaiting_payment'
      and v_subscription.status in ('cancelled', 'expired', 'failed') then
      update public.merchant_subscriptions
      set approval_status = 'refund_pending', last_payment_at = p_paid_at, renewal_enabled = false,
          updated_at = now()
      where id = v_subscription.id;
      insert into public.merchant_subscription_refunds (
        subscription_id, reference, transaction_reference, amount_kobo
      ) values (
        v_subscription.id, 'spm_refund_' || replace(v_subscription.id::text, '-', ''),
        v_subscription.paystack_reference, v_subscription.amount_kobo
      ) on conflict (subscription_id) do nothing;
      perform public.insert_notification(
        v_subscription.vendor_id, 'vendor_status', 'Subscription refund pending',
        'Your payment was received after cancellation. A full refund is being processed.',
        '/vendor/merchant-studio/subscription', 'merchant-subscription-refund:' || v_subscription.id::text
      );
      return jsonb_build_object('status', 'refund_pending');
    end if;
  end if;
  v_result := public.confirm_merchant_subscription_payment(
    p_reference, p_amount_kobo, p_currency, p_provider_customer_code, p_provider_subscription_code
  );
  if v_subscription.approval_status is not null then
    update public.merchant_subscriptions
    set last_payment_at = p_paid_at
    where id = v_subscription.id and approval_status in ('order_received', 'in_progress');
    if nullif(p_provider_customer_code, '') is not null and nullif(p_authorization_code, '') is not null then
      insert into public.merchant_subscription_payment_methods(subscription_id, email, customer_code, authorization_code)
      select v_subscription.id, u.email, p_provider_customer_code, p_authorization_code
      from auth.users u where u.id = v_subscription.vendor_id and u.email is not null
      on conflict (subscription_id) do update
        set email = excluded.email, customer_code = excluded.customer_code,
            authorization_code = excluded.authorization_code;
    end if;
  end if;
  return v_result;
end;
$$;

create or replace function public.admin_list_merchant_subscription_reviews()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.admin_has_permission('warehousing.manage') then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(to_jsonb(items) order by items.created_at)
    from (
      select s.id, s.vendor_id, s.plan_key, s.amount_kobo, s.approval_status,
             s.requested_plan_key, s.requested_plan_status, s.last_payment_at, s.created_at,
             exists (
               select 1 from public.merchant_subscription_payment_methods m
               where m.subscription_id = s.id
             ) as can_renew,
             coalesce(nullif(v.store_name, ''), nullif(v.business_name, ''),
                      nullif(v.legal_full_name, ''), 'Vendor') as vendor_name
      from public.merchant_subscriptions s
      join public.vendor_profiles v on v.user_id = s.vendor_id
      where s.approval_status in ('order_received', 'in_progress', 'refund_pending')
        or s.requested_plan_status = 'requested'
      order by s.created_at
      limit 200
    ) items
  ), '[]'::jsonb);
end;
$$;

create or replace function public.admin_review_merchant_subscription(p_id uuid, p_action text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_subscription public.merchant_subscriptions%rowtype;
  v_next text;
begin
  if not public.admin_has_permission('warehousing.manage') then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  select * into v_subscription from public.merchant_subscriptions where id = p_id for update;
  if not found then
    raise exception 'subscription is not awaiting review' using errcode = 'P0002';
  end if;
  if p_action in ('approve_upgrade', 'reject_upgrade') then
    if v_subscription.status <> 'active' or v_subscription.approval_status <> 'activated'
      or v_subscription.requested_plan_status is distinct from 'requested' then
      raise exception 'upgrade request is not awaiting review' using errcode = '22023';
    end if;
    if p_action = 'approve_upgrade' then
      update public.merchant_subscriptions set requested_plan_status = 'approved', updated_at = now()
      where id = p_id;
    else
      update public.merchant_subscriptions
      set requested_plan_key = null, requested_plan_status = null, updated_at = now()
      where id = p_id;
    end if;
    insert into public.admin_audit_log (
      actor_id, actor_email, action, entity_type, entity_id, details
    ) values (
      auth.uid(), auth.jwt() ->> 'email', 'merchant_subscription_' || p_action,
      'merchant_subscription', p_id::text,
      jsonb_build_object('requested_plan_key', v_subscription.requested_plan_key)
    );
    perform public.insert_notification(
      v_subscription.vendor_id, 'vendor_status',
      case p_action when 'approve_upgrade' then 'Subscription upgrade approved' else 'Subscription upgrade declined' end,
      case p_action
        when 'approve_upgrade' then 'Your higher plan is approved and will take effect at the next renewal.'
        else 'Your upgrade request was declined. Your current plan remains active.' end,
      '/vendor/merchant-studio/subscription',
      'merchant-subscription-upgrade:' || p_id::text || ':' || p_action
    );
    return;
  end if;
  if v_subscription.status <> 'pending' then
    raise exception 'subscription is not awaiting review' using errcode = 'P0002';
  end if;
  if p_action = 'start' and v_subscription.approval_status = 'order_received' then
    v_next := 'in_progress';
  elsif p_action = 'activate' and v_subscription.approval_status = 'in_progress'
    and v_subscription.last_payment_at + interval '30 days' > now()
    and exists (
      select 1 from public.merchant_subscription_payment_methods
      where subscription_id = v_subscription.id
    ) then
    v_next := 'activated';
  elsif p_action = 'reject' and v_subscription.approval_status in ('order_received', 'in_progress') then
    v_next := 'refund_pending';
  else
    raise exception 'invalid review transition' using errcode = '22023';
  end if;
  update public.merchant_subscriptions
  set approval_status = v_next,
      status = case when v_next = 'activated' then 'active' else status end,
      activated_at = case when v_next = 'activated' then now() else activated_at end,
      renewal_enabled = case when v_next = 'refund_pending' then false else renewal_enabled end,
      updated_at = now()
  where id = p_id;
  if v_next = 'refund_pending' then
    insert into public.merchant_subscription_refunds (
      subscription_id, reference, transaction_reference, amount_kobo
    ) values (
      p_id, 'spm_refund_' || replace(p_id::text, '-', ''),
      v_subscription.paystack_reference, v_subscription.amount_kobo
    ) on conflict (subscription_id) do nothing;
  end if;
  insert into public.admin_audit_log (
    actor_id, actor_email, action, entity_type, entity_id, details
  ) values (
    auth.uid(), auth.jwt() ->> 'email', 'merchant_subscription_' || v_next,
    'merchant_subscription', p_id::text,
    jsonb_build_object('previous_status', v_subscription.approval_status, 'next_status', v_next)
  );
  perform public.insert_notification(
    v_subscription.vendor_id, 'vendor_status',
    case v_next when 'in_progress' then 'Subscription review in progress'
      when 'activated' then 'Subscription activated' else 'Subscription refund pending' end,
    case v_next when 'in_progress' then 'Operations has started reviewing your subscription.'
      when 'activated' then 'Your Merchant Studio subscription has been approved.'
      else 'Your subscription was not approved. Your payment is awaiting a full refund.' end,
    '/vendor/merchant-studio/subscription', 'merchant-subscription:' || p_id::text || ':' || v_next
  );
end;
$$;

create or replace function public.vendor_manage_merchant_subscription(p_action text, p_plan_key text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_subscription public.merchant_subscriptions%rowtype;
  v_upgrade_rank integer;
  v_current_rank integer;
begin
  if auth.uid() is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;
  select * into v_subscription
  from public.merchant_subscriptions
  where vendor_id = auth.uid() and status in ('pending', 'active', 'past_due')
  order by created_at desc
  limit 1
  for update;
  if not found then
    raise exception 'subscription not found' using errcode = 'P0002';
  end if;

  if p_action = 'cancel' then
    if v_subscription.approval_status = 'awaiting_payment' and v_subscription.last_payment_at is null then
      update public.merchant_subscriptions set status = 'cancelled', renewal_enabled = false, updated_at = now()
      where id = v_subscription.id;
      return jsonb_build_object('status', 'cancelled');
    elsif v_subscription.approval_status in ('order_received', 'in_progress') then
      update public.merchant_subscriptions set approval_status = 'refund_pending',
        renewal_enabled = false, updated_at = now() where id = v_subscription.id;
      insert into public.merchant_subscription_refunds (
        subscription_id, reference, transaction_reference, amount_kobo
      ) values (
        v_subscription.id, 'spm_refund_' || replace(v_subscription.id::text, '-', ''),
        v_subscription.paystack_reference, v_subscription.amount_kobo
      ) on conflict (subscription_id) do nothing;
      return jsonb_build_object('status', 'refund_pending');
    elsif v_subscription.status in ('active', 'past_due')
      and v_subscription.approval_status = 'activated' then
      update public.merchant_subscriptions set renewal_enabled = false, requested_plan_key = null,
        requested_plan_status = null, updated_at = now() where id = v_subscription.id;
      return jsonb_build_object('status', 'active', 'renewal_enabled', false);
    end if;
    raise exception 'subscription cannot be cancelled in its current state' using errcode = '22023';
  elsif p_action = 'upgrade' then
    if v_subscription.status <> 'active' or v_subscription.approval_status <> 'activated'
      or v_subscription.renewal_enabled is false
      or v_subscription.last_payment_at + interval '30 days' <= now()
      or p_plan_key not in ('passive', 'active', 'full', 'premium') then
      raise exception 'subscription is not eligible for an upgrade' using errcode = '22023';
    end if;
    v_current_rank := case v_subscription.plan_key
      when 'passive' then 1 when 'active' then 2 when 'full' then 3 when 'premium' then 4 else 0 end;
    v_upgrade_rank := case p_plan_key
      when 'passive' then 1 when 'active' then 2 when 'full' then 3 when 'premium' then 4 else 0 end;
    if v_upgrade_rank <= v_current_rank then
      raise exception 'select a higher plan' using errcode = '22023';
    end if;
    update public.merchant_subscriptions
    set requested_plan_key = p_plan_key, requested_plan_status = 'requested', updated_at = now()
    where id = v_subscription.id;
    perform public.notify_staff(
      array['super_admin', 'operations'], 'staff_order_attention',
      'Merchant subscription upgrade needs review',
      'A merchant requested a higher plan for the next renewal.',
      '/dashboard/warehousing', 'merchant-subscription-upgrade:' || v_subscription.id::text
    );
    return jsonb_build_object('status', 'upgrade_requested', 'effective_at',
      v_subscription.last_payment_at + interval '30 days');
  end if;
  raise exception 'invalid subscription action' using errcode = '22023';
end;
$$;

create or replace function public.prepare_merchant_subscription_schedules()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'subscription scheduling is restricted to the server' using errcode = '42501';
  end if;

  update public.merchant_subscriptions
  set status = 'expired', renewal_enabled = false, updated_at = now()
  where approval_status = 'awaiting_payment'
    and last_payment_at is null
    and created_at + interval '1 day' <= now();

  update public.merchant_subscriptions
  set status = 'expired', approval_status = 'refund_pending', renewal_enabled = false, updated_at = now()
  where approval_status in ('order_received', 'in_progress')
    and last_payment_at + interval '30 days' <= now();

  insert into public.merchant_subscription_refunds (
    subscription_id, reference, transaction_reference, amount_kobo
  )
  select s.id, 'spm_refund_' || replace(s.id::text, '-', ''), s.paystack_reference, s.amount_kobo
  from public.merchant_subscriptions s
  where s.approval_status = 'refund_pending'
  on conflict (subscription_id) do nothing;

  update public.merchant_subscriptions
  set status = 'expired', updated_at = now()
  where status = 'active' and approval_status = 'activated'
    and renewal_enabled = false
    and last_payment_at + interval '30 days' <= now();

  insert into public.merchant_subscription_renewal_attempts (
    subscription_id, cycle_start, reference, amount_kobo, plan_key, status
  )
  select s.id,
    s.last_payment_at + interval '30 days',
    'spm_renew_' || replace(s.id::text, '-', '') || '_' ||
      to_char(s.last_payment_at + interval '30 days', 'YYYYMMDDHH24MISS'),
    case
      when s.requested_plan_status = 'approved' and s.requested_plan_key = 'active' then 1950000
      when s.requested_plan_status = 'approved' and s.requested_plan_key = 'full' then 5800000
      when s.requested_plan_status = 'approved' and s.requested_plan_key = 'premium' then 12400000
      else s.amount_kobo
    end,
    case when s.requested_plan_status = 'approved' then s.requested_plan_key else s.plan_key end,
    'queued'
  from public.merchant_subscriptions s
  where s.status = 'active' and s.approval_status = 'activated'
    and s.renewal_enabled = true
    and s.last_payment_at + interval '30 days' <= now()
    and exists (
      select 1 from public.merchant_subscription_payment_methods m where m.subscription_id = s.id
    )
  on conflict (subscription_id, cycle_start) do nothing;

  update public.merchant_subscriptions s
  set status = 'past_due', updated_at = now()
  where s.status = 'active' and s.approval_status = 'activated'
    and s.renewal_enabled = true
    and s.last_payment_at + interval '30 days' <= now()
    and not exists (
      select 1 from public.merchant_subscription_payment_methods m where m.subscription_id = s.id
    );
end;
$$;

create or replace function public.record_merchant_subscription_renewal_v2(
  p_reference text,
  p_amount_kobo bigint,
  p_currency text,
  p_paid_at timestamptz
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_attempt public.merchant_subscription_renewal_attempts%rowtype;
  v_subscription public.merchant_subscriptions%rowtype;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'subscription renewal updates are restricted to the server' using errcode = '42501';
  end if;
  select * into v_attempt from public.merchant_subscription_renewal_attempts
  where reference = p_reference for update;
  if not found then
    raise exception 'subscription renewal attempt not found' using errcode = 'P0002';
  end if;
  if v_attempt.status = 'paid' then
    return true;
  end if;
  if v_attempt.amount_kobo is distinct from p_amount_kobo or p_currency is distinct from 'NGN'
    or p_paid_at is null or p_paid_at > now() + interval '5 minutes' then
    raise exception 'verified renewal payment does not match' using errcode = '22023';
  end if;
  select * into v_subscription from public.merchant_subscriptions
  where id = v_attempt.subscription_id for update;
  if not found or v_subscription.approval_status <> 'activated' then
    raise exception 'subscription is not eligible for renewal' using errcode = '22023';
  end if;
  update public.merchant_subscriptions
  set plan_key = v_attempt.plan_key, amount_kobo = v_attempt.amount_kobo,
      last_payment_at = p_paid_at, status = 'active',
      requested_plan_key = case when requested_plan_status = 'approved' then null else requested_plan_key end,
      requested_plan_status = case when requested_plan_status = 'approved' then null else requested_plan_status end,
      updated_at = now()
  where id = v_subscription.id;
  update public.merchant_subscription_renewal_attempts set status = 'paid'
  where id = v_attempt.id;
  perform public.insert_notification(
    v_subscription.vendor_id, 'vendor_status', 'Merchant Studio renewed',
    'Your Merchant Studio subscription renewed for a new 30-day period.',
    '/vendor/merchant-studio/subscription', 'merchant-subscription-renewed:' || v_attempt.id::text
  );
  return true;
end;
$$;

create or replace function public.record_merchant_subscription_refund(
  p_reference text,
  p_status text,
  p_provider_refund_id text default null,
  p_error text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_refund public.merchant_subscription_refunds%rowtype;
  v_subscription public.merchant_subscriptions%rowtype;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'subscription refund updates are restricted to the server' using errcode = '42501';
  end if;
  if p_status not in ('processing', 'needs_attention', 'processed', 'failed') then
    raise exception 'invalid refund status' using errcode = '22023';
  end if;
  select * into v_refund from public.merchant_subscription_refunds
  where reference = p_reference for update;
  if not found then
    raise exception 'subscription refund not found' using errcode = 'P0002';
  end if;
  update public.merchant_subscription_refunds
  set status = p_status, provider_refund_id = coalesce(p_provider_refund_id, provider_refund_id),
      last_error = p_error, attempt_count = attempt_count + 1, updated_at = now()
  where id = v_refund.id;
  if p_status = 'processed' then
    select * into v_subscription from public.merchant_subscriptions
    where id = v_refund.subscription_id for update;
    update public.merchant_subscriptions
    set approval_status = 'refunded',
        status = case when status = 'expired' then 'expired' else 'cancelled' end,
        updated_at = now()
    where id = v_refund.subscription_id;
    perform public.insert_notification(
      v_subscription.vendor_id, 'vendor_status', 'Subscription refund completed',
      'Your full Merchant Studio subscription refund has been processed by Paystack.',
      '/vendor/merchant-studio/subscription', 'merchant-subscription-refunded:' || v_refund.id::text
    );
  end if;
end;
$$;

revoke all on function public.prepare_merchant_subscription_schedules() from public, anon, authenticated;
revoke all on function public.record_merchant_subscription_renewal_v2(text, bigint, text, timestamptz) from public, anon, authenticated;
revoke all on function public.record_merchant_subscription_refund(text, text, text, text) from public, anon, authenticated;
grant execute on function public.prepare_merchant_subscription_schedules() to service_role;
grant execute on function public.record_merchant_subscription_renewal_v2(text, bigint, text, timestamptz) to service_role;
grant execute on function public.record_merchant_subscription_refund(text, text, text, text) to service_role;

revoke all on function public.admin_list_merchant_subscription_reviews() from public, anon, authenticated;
revoke all on function public.admin_review_merchant_subscription(uuid, text) from public, anon, authenticated;
revoke all on function public.confirm_merchant_subscription_payment_v2(text, bigint, text, text, text, text, timestamptz) from public, anon, authenticated;
revoke all on function public.vendor_manage_merchant_subscription(text, text) from public, anon, authenticated;
grant execute on function public.admin_list_merchant_subscription_reviews() to authenticated;
grant execute on function public.admin_review_merchant_subscription(uuid, text) to authenticated;
grant execute on function public.confirm_merchant_subscription_payment_v2(text, bigint, text, text, text, text, timestamptz) to service_role;
grant execute on function public.vendor_manage_merchant_subscription(text, text) to authenticated;
