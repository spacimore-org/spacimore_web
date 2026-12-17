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
  if v_attempt.amount_kobo is distinct from p_amount_kobo
    or p_currency is distinct from 'NGN'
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
