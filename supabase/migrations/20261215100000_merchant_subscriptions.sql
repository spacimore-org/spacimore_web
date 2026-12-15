create table if not exists public.merchant_subscriptions (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.vendor_profiles (user_id) on delete cascade,
  plan_key text not null check (plan_key in ('passive', 'active', 'full', 'premium')),
  paystack_plan_code text not null check (paystack_plan_code ~ '^PLN_[A-Za-z0-9]+$'),
  paystack_reference text not null unique check (paystack_reference ~ '^spm_sub_[a-f0-9]{32}$'),
  amount_kobo bigint not null check (amount_kobo > 0),
  currency text not null default 'NGN' check (currency = 'NGN'),
  status text not null default 'pending'
    check (status in ('pending', 'active', 'past_due', 'cancelled', 'failed')),
  checkout_url text,
  provider_subscription_code text unique,
  provider_customer_code text,
  activated_at timestamptz,
  last_payment_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists merchant_subscriptions_one_current_per_vendor
  on public.merchant_subscriptions (vendor_id)
  where status in ('pending', 'active', 'past_due');

create index if not exists merchant_subscriptions_provider_customer_idx
  on public.merchant_subscriptions (provider_customer_code, paystack_plan_code)
  where provider_customer_code is not null;

alter table public.merchant_subscriptions enable row level security;

drop policy if exists "Vendors can read their merchant subscription" on public.merchant_subscriptions;
create policy "Vendors can read their merchant subscription"
  on public.merchant_subscriptions
  for select
  to authenticated
  using ((select auth.uid()) = vendor_id);

revoke all on table public.merchant_subscriptions from anon, authenticated;
grant select on table public.merchant_subscriptions to authenticated;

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
    raise exception 'verified subscription confirmation is restricted to the server'
      using errcode = '42501';
  end if;

  select *
  into v_subscription
  from public.merchant_subscriptions
  where paystack_reference = p_reference
  for update;

  if not found then
    raise exception 'merchant subscription payment not found' using errcode = 'P0002';
  end if;
  if v_subscription.amount_kobo <> p_amount_kobo or v_subscription.currency <> p_currency then
    raise exception 'verified subscription amount does not match' using errcode = '22023';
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
  set status = 'active',
      activated_at = coalesce(activated_at, now()),
      last_payment_at = now(),
      provider_customer_code = coalesce(nullif(p_provider_customer_code, ''), provider_customer_code),
      provider_subscription_code = coalesce(nullif(p_provider_subscription_code, ''), provider_subscription_code),
      updated_at = now()
  where id = v_subscription.id;

  return jsonb_build_object('status', 'active');
end;
$$;

create or replace function public.fail_merchant_subscription_payment(p_reference text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'subscription payment updates are restricted to the server'
      using errcode = '42501';
  end if;

  update public.merchant_subscriptions
  set status = 'failed',
      updated_at = now()
  where paystack_reference = p_reference
    and status = 'pending';
end;
$$;

create or replace function public.link_merchant_subscription_provider(
  p_customer_code text,
  p_plan_code text,
  p_subscription_code text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'subscription provider updates are restricted to the server'
      using errcode = '42501';
  end if;
  if nullif(p_customer_code, '') is null
    or nullif(p_plan_code, '') is null
    or nullif(p_subscription_code, '') is null
  then
    raise exception 'subscription provider details are incomplete' using errcode = '22023';
  end if;

  update public.merchant_subscriptions
  set provider_customer_code = p_customer_code,
      provider_subscription_code = p_subscription_code,
      updated_at = now()
  where provider_customer_code = p_customer_code
    and paystack_plan_code = p_plan_code
    and status in ('pending', 'active', 'past_due');
end;
$$;

create or replace function public.set_merchant_subscription_provider_status(
  p_subscription_code text,
  p_status text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'subscription provider updates are restricted to the server'
      using errcode = '42501';
  end if;
  if p_status not in ('active', 'past_due', 'cancelled') then
    raise exception 'invalid provider subscription status' using errcode = '22023';
  end if;

  update public.merchant_subscriptions
  set status = p_status,
      updated_at = now()
  where provider_subscription_code = p_subscription_code
    and status in ('active', 'past_due');
end;
$$;

create or replace function public.record_merchant_subscription_renewal(
  p_customer_code text,
  p_plan_code text,
  p_subscription_code text,
  p_amount_kobo bigint,
  p_currency text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_subscription public.merchant_subscriptions%rowtype;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'subscription payment updates are restricted to the server'
      using errcode = '42501';
  end if;

  select *
  into v_subscription
  from public.merchant_subscriptions
  where paystack_plan_code = p_plan_code
    and status in ('active', 'past_due')
    and (
      (nullif(p_subscription_code, '') is not null and provider_subscription_code = p_subscription_code)
      or (nullif(p_customer_code, '') is not null and provider_customer_code = p_customer_code)
    )
  for update;

  if not found then
    return false;
  end if;
  if v_subscription.amount_kobo <> p_amount_kobo or v_subscription.currency <> p_currency then
    raise exception 'verified subscription amount does not match' using errcode = '22023';
  end if;

  update public.merchant_subscriptions
  set status = 'active',
      last_payment_at = now(),
      provider_customer_code = coalesce(nullif(p_customer_code, ''), provider_customer_code),
      provider_subscription_code = coalesce(nullif(p_subscription_code, ''), provider_subscription_code),
      updated_at = now()
  where id = v_subscription.id;
  return true;
end;
$$;

revoke all on function public.confirm_merchant_subscription_payment(text, bigint, text, text, text) from public, anon, authenticated;
revoke all on function public.fail_merchant_subscription_payment(text) from public, anon, authenticated;
revoke all on function public.link_merchant_subscription_provider(text, text, text) from public, anon, authenticated;
revoke all on function public.set_merchant_subscription_provider_status(text, text) from public, anon, authenticated;
revoke all on function public.record_merchant_subscription_renewal(text, text, text, bigint, text) from public, anon, authenticated;
grant execute on function public.confirm_merchant_subscription_payment(text, bigint, text, text, text) to service_role;
grant execute on function public.fail_merchant_subscription_payment(text) to service_role;
grant execute on function public.link_merchant_subscription_provider(text, text, text) to service_role;
grant execute on function public.set_merchant_subscription_provider_status(text, text) to service_role;
grant execute on function public.record_merchant_subscription_renewal(text, text, text, bigint, text) to service_role;
