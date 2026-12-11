begin;

alter table public.orders
  drop constraint if exists orders_payment_status_check;

alter table public.orders
  add constraint orders_payment_status_check
  check (payment_status in ('pending', 'paid', 'failed', 'partially_refunded', 'refunded'));

create table public.customer_order_requests (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  buyer_id uuid not null references auth.users (id) on delete restrict,
  request_type text not null check (request_type in ('cancellation', 'return')),
  status text not null default 'requested'
    check (status in ('requested', 'approved', 'rejected', 'refund_pending', 'completed')),
  reason text not null check (char_length(btrim(reason)) between 1 and 1000),
  resolution_note text,
  refund_amount_kobo bigint not null check (refund_amount_kobo >= 0),
  refund_reference text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.customer_order_request_items (
  request_id uuid not null references public.customer_order_requests (id) on delete cascade,
  order_item_id uuid not null references public.order_items (id) on delete restrict,
  quantity integer not null check (quantity > 0),
  primary key (request_id, order_item_id)
);

create unique index customer_order_requests_one_cancellation
  on public.customer_order_requests (order_id)
  where request_type = 'cancellation' and status <> 'rejected';

create index customer_order_requests_buyer_idx
  on public.customer_order_requests (buyer_id, created_at desc);

create index customer_order_requests_order_idx
  on public.customer_order_requests (order_id, created_at desc);

alter table public.customer_order_requests enable row level security;
alter table public.customer_order_request_items enable row level security;
revoke all on public.customer_order_requests, public.customer_order_request_items from anon, authenticated;

create table public.customer_notification_outbox (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references auth.users (id) on delete cascade,
  order_id uuid not null references public.orders (id) on delete cascade,
  event_type text not null,
  payload jsonb not null default '{}'::jsonb,
  attempt_count integer not null default 0 check (attempt_count >= 0),
  locked_at timestamptz,
  sent_at timestamptz,
  last_error text,
  created_at timestamptz not null default now()
);

create index customer_notification_outbox_pending_idx
  on public.customer_notification_outbox (created_at)
  where sent_at is null;

alter table public.customer_notification_outbox enable row level security;
revoke all on public.customer_notification_outbox from anon, authenticated;

create or replace function public.queue_customer_notification(
  p_buyer_id uuid,
  p_order_id uuid,
  p_event_type text,
  p_payload jsonb default '{}'::jsonb
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.customer_notification_outbox (buyer_id, order_id, event_type, payload)
  values (p_buyer_id, p_order_id, p_event_type, coalesce(p_payload, '{}'::jsonb));
$$;

create or replace function public.queue_order_customer_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.payment_status is distinct from old.payment_status then
    perform public.queue_customer_notification(
      new.buyer_id, new.id, 'payment_status',
      jsonb_build_object('status', new.payment_status)
    );
  end if;
  if new.status is distinct from old.status then
    perform public.queue_customer_notification(
      new.buyer_id, new.id, 'order_status',
      jsonb_build_object('status', new.status)
    );
  end if;
  return new;
end;
$$;

create trigger queue_order_customer_notification
  after update of payment_status, status on public.orders
  for each row execute function public.queue_order_customer_notification();

create or replace function public.queue_shipment_customer_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_buyer_id uuid;
begin
  select buyer_id into v_buyer_id
  from public.orders
  where id = new.order_id;

  if tg_op = 'INSERT' then
    perform public.queue_customer_notification(
      v_buyer_id, new.order_id, 'shipment_created',
      jsonb_build_object('tracking_number', new.tracking_number)
    );
  elsif new.carrier_tracking_number is distinct from old.carrier_tracking_number
    or new.tracking_url is distinct from old.tracking_url
  then
    perform public.queue_customer_notification(
      v_buyer_id, new.order_id, 'shipment_tracking',
      jsonb_build_object(
        'carrier_tracking_number_set', new.carrier_tracking_number is not null,
        'tracking_url_set', new.tracking_url is not null
      )
    );
  elsif new.estimated_delivery_date is distinct from old.estimated_delivery_date then
    perform public.queue_customer_notification(
      v_buyer_id, new.order_id, 'shipment_eta',
      jsonb_build_object('estimated_delivery_date', new.estimated_delivery_date)
    );
  end if;
  return new;
end;
$$;

create trigger queue_shipment_customer_notification_insert
  after insert on public.shipments
  for each row execute function public.queue_shipment_customer_notification();

create trigger queue_shipment_customer_notification_update
  after update of carrier_tracking_number, tracking_url, estimated_delivery_date on public.shipments
  for each row execute function public.queue_shipment_customer_notification();

create or replace function public.guard_shipment_status_after_order_cancellation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order_status text;
begin
  select status into v_order_status
  from public.orders
  where id = new.order_id
  for update;
  if v_order_status in ('cancelled', 'refunded') then
    raise exception 'shipment status cannot change after order cancellation' using errcode = '22023';
  end if;
  return new;
end;
$$;

create trigger guard_shipment_status_after_order_cancellation
  before update of status on public.shipments
  for each row
  when (old.status is distinct from new.status)
  execute function public.guard_shipment_status_after_order_cancellation();

create or replace function public.queue_shipment_event_customer_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order_id uuid;
  v_buyer_id uuid;
begin
  select s.order_id, o.buyer_id into v_order_id, v_buyer_id
  from public.shipments as s
  join public.orders as o on o.id = s.order_id
  where s.id = new.shipment_id;

  if v_order_id is not null then
    perform public.queue_customer_notification(
      v_buyer_id, v_order_id, 'shipment_status',
      jsonb_build_object('status', new.status)
    );
  end if;
  return new;
end;
$$;

create trigger queue_shipment_event_customer_notification
  after insert on public.shipment_events
  for each row execute function public.queue_shipment_event_customer_notification();

create or replace function public.queue_order_request_customer_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform public.queue_customer_notification(
      new.buyer_id, new.order_id, 'order_request',
      jsonb_build_object(
        'request_type', new.request_type,
        'status', new.status,
        'refund_amount_kobo', new.refund_amount_kobo,
        'resolution_note', new.resolution_note
      )
    );
  elsif new.status is distinct from old.status then
    perform public.queue_customer_notification(
      new.buyer_id, new.order_id, 'order_request',
      jsonb_build_object(
        'request_type', new.request_type,
        'status', new.status,
        'refund_amount_kobo', new.refund_amount_kobo,
        'resolution_note', new.resolution_note
      )
    );
  end if;
  return new;
end;
$$;

create trigger queue_order_request_customer_notification_insert
  after insert on public.customer_order_requests
  for each row execute function public.queue_order_request_customer_notification();

create trigger queue_order_request_customer_notification_update
  after update of status on public.customer_order_requests
  for each row execute function public.queue_order_request_customer_notification();

create or replace function public.customer_create_order_request(
  p_order_id uuid,
  p_request_type text,
  p_reason text,
  p_items jsonb default '[]'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_request_id uuid;
  v_item jsonb;
  v_order_item public.order_items%rowtype;
  v_item_id uuid;
  v_quantity integer;
  v_already_requested bigint;
  v_refund_amount bigint := 0;
  v_delivered_at timestamptz;
begin
  if auth.uid() is null
    or p_request_type is null
    or coalesce(auth.jwt() -> 'user_metadata' ->> 'account_role', '') <> 'buyer'
    or coalesce(auth.jwt() -> 'user_metadata' ->> 'account_verified', 'false') <> 'true'
    or not exists (
      select 1 from auth.users as u
      where u.id = auth.uid() and u.email_confirmed_at is not null
    )
  then
    raise exception 'verified shopper account required' using errcode = '42501';
  end if;

  if p_request_type not in ('cancellation', 'return')
    or char_length(btrim(coalesce(p_reason, ''))) not between 1 and 1000
    or p_items is null
    or jsonb_typeof(p_items) <> 'array'
  then
    raise exception 'invalid order request' using errcode = '22023';
  end if;

  select * into v_order
  from public.orders
  where id = p_order_id and buyer_id = auth.uid()
  for update;
  if not found then
    raise exception 'order not found' using errcode = 'P0002';
  end if;
  if p_request_type = 'cancellation' and v_order.payment_status <> 'paid' then
    raise exception 'only paid orders can be cancelled' using errcode = '22023';
  elsif p_request_type = 'return'
    and v_order.payment_status not in ('paid', 'partially_refunded')
  then
    raise exception 'only paid orders can be returned' using errcode = '22023';
  end if;

  if p_request_type = 'cancellation' then
    if jsonb_array_length(p_items) <> 0
      or v_order.status not in ('paid', 'processing')
      or exists (
        select 1 from public.shipments as s
        where s.order_id = p_order_id
          and s.status in ('picked_up', 'in_transit', 'delivered', 'returned')
      )
      or exists (
        select 1 from public.customer_order_requests as r
        where r.order_id = p_order_id
          and r.request_type = 'cancellation'
          and r.status <> 'rejected'
      )
    then
      raise exception 'this order is no longer eligible for cancellation' using errcode = '22023';
    end if;
    v_refund_amount := v_order.total_kobo;
  else
    if jsonb_array_length(p_items) < 1 or jsonb_array_length(p_items) > 100 then
      raise exception 'select at least one item to return' using errcode = '22023';
    end if;
    select max(s.delivered_at) into v_delivered_at
    from public.shipments as s
    where s.order_id = p_order_id and s.status = 'delivered';
    if v_order.status <> 'delivered'
      or v_delivered_at is null
      or now() > v_delivered_at + interval '7 days'
    then
      raise exception 'this order is outside the 7-day return window' using errcode = '22023';
    end if;
    if exists (
      select value ->> 'order_item_id'
      from jsonb_array_elements(p_items)
      group by value ->> 'order_item_id'
      having count(*) > 1
    ) then
      raise exception 'return items must be unique' using errcode = '22023';
    end if;

    for v_item in select value from jsonb_array_elements(p_items)
    loop
      if coalesce(v_item ->> 'order_item_id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        or coalesce(v_item ->> 'quantity', '') !~ '^[1-9][0-9]{0,2}$'
      then
        raise exception 'invalid return item selection' using errcode = '22023';
      end if;
      v_item_id := (v_item ->> 'order_item_id')::uuid;
      v_quantity := (v_item ->> 'quantity')::integer;

      select * into v_order_item
      from public.order_items as oi
      where oi.id = v_item_id and oi.order_id = p_order_id;
      if not found then
        raise exception 'return item does not belong to this order' using errcode = '22023';
      end if;

      select coalesce(sum(ri.quantity), 0) into v_already_requested
      from public.customer_order_request_items as ri
      join public.customer_order_requests as r on r.id = ri.request_id
      where ri.order_item_id = v_item_id
        and r.status <> 'rejected';
      if v_already_requested + v_quantity > v_order_item.quantity then
        raise exception 'return quantity exceeds the remaining eligible quantity' using errcode = '22023';
      end if;
      v_refund_amount := v_refund_amount + (v_order_item.unit_price_kobo * v_quantity);
    end loop;
  end if;

  insert into public.customer_order_requests (
    order_id, buyer_id, request_type, reason, refund_amount_kobo
  )
  values (
    p_order_id, auth.uid(), p_request_type, btrim(p_reason), v_refund_amount
  )
  returning id into v_request_id;

  if p_request_type = 'return' then
    for v_item in select value from jsonb_array_elements(p_items)
    loop
      insert into public.customer_order_request_items (request_id, order_item_id, quantity)
      values (
        v_request_id,
        (v_item ->> 'order_item_id')::uuid,
        (v_item ->> 'quantity')::integer
      );
    end loop;
  end if;

  return v_request_id;
end;
$$;

create or replace function public.get_customer_order_tracking(p_order_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_order jsonb;
begin
  if auth.uid() is null then
    raise exception 'sign in required' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'id', o.id,
    'status', o.status,
    'payment_status', o.payment_status,
    'subtotal_kobo', o.subtotal_kobo,
    'delivery_fee_kobo', o.delivery_fee_kobo,
    'total_kobo', o.total_kobo,
    'currency', o.currency,
    'delivery_address', o.delivery_address,
    'created_at', o.created_at,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'order_item_id', oi.id,
        'product_name', oi.product_name,
        'unit_price_kobo', oi.unit_price_kobo,
        'quantity', oi.quantity,
        'line_total_kobo', oi.line_total_kobo,
        'selected_options', oi.selected_options
      ) order by oi.product_name, oi.id)
      from public.order_items as oi
      where oi.order_id = o.id
    ), '[]'::jsonb),
    'shipments', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id,
        'vendor_name', coalesce(nullif(v.store_name, ''), nullif(v.business_name, ''), v.legal_full_name, 'Seller'),
        'tracking_number', s.tracking_number,
        'carrier_tracking_number', s.carrier_tracking_number,
        'tracking_url', s.tracking_url,
        'delivery_method', s.delivery_method,
        'delivery_partner_name', dp.company_name,
        'status', s.status,
        'estimated_delivery_date', s.estimated_delivery_date,
        'created_at', s.created_at,
        'delivered_at', s.delivered_at,
        'events', coalesce((
          select jsonb_agg(jsonb_build_object(
            'status', se.status,
            'created_at', se.created_at
          ) order by se.created_at, se.id)
          from public.shipment_events as se
          where se.shipment_id = s.id
        ), '[]'::jsonb)
      ) order by s.created_at, s.id)
      from public.shipments as s
      join public.vendor_profiles as v on v.user_id = s.vendor_id
      left join public.delivery_partners as dp on dp.id = s.delivery_partner_id
      where s.order_id = o.id
    ), '[]'::jsonb)
  )
  into v_order
  from public.orders as o
  where o.id = p_order_id and o.buyer_id = auth.uid();

  if v_order is null then
    raise exception 'order not found' using errcode = 'P0002';
  end if;
  return v_order;
end;
$$;

create or replace function public.get_customer_order_requests(p_order_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_requests jsonb;
begin
  if auth.uid() is null then
    raise exception 'sign in required' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.orders
    where id = p_order_id and buyer_id = auth.uid()
  ) then
    raise exception 'order not found' using errcode = 'P0002';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', r.id,
    'request_type', r.request_type,
    'status', r.status,
    'reason', r.reason,
    'resolution_note', r.resolution_note,
    'refund_amount_kobo', r.refund_amount_kobo,
    'created_at', r.created_at,
    'updated_at', r.updated_at,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'order_item_id', ri.order_item_id,
        'product_name', oi.product_name,
        'quantity', ri.quantity
      ) order by oi.product_name, oi.id)
      from public.customer_order_request_items as ri
      join public.order_items as oi on oi.id = ri.order_item_id
      where ri.request_id = r.id
    ), '[]'::jsonb)
  ) order by r.created_at desc), '[]'::jsonb)
  into v_requests
  from public.customer_order_requests as r
  where r.order_id = p_order_id and r.buyer_id = auth.uid();

  return v_requests;
end;
$$;

create or replace function public.admin_get_customer_order_requests(p_order_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_requests jsonb;
begin
  if not public.admin_has_permission('orders.read') then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', r.id,
    'order_id', r.order_id,
    'request_type', r.request_type,
    'status', r.status,
    'reason', r.reason,
    'resolution_note', r.resolution_note,
    'refund_amount_kobo', r.refund_amount_kobo,
    'refund_reference', r.refund_reference,
    'created_at', r.created_at,
    'updated_at', r.updated_at,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'order_item_id', ri.order_item_id,
        'product_name', oi.product_name,
        'quantity', ri.quantity
      ) order by oi.product_name, oi.id)
      from public.customer_order_request_items as ri
      join public.order_items as oi on oi.id = ri.order_item_id
      where ri.request_id = r.id
    ), '[]'::jsonb)
  ) order by r.created_at desc), '[]'::jsonb)
  into v_requests
  from public.customer_order_requests as r
  where r.order_id = p_order_id;

  if not exists (select 1 from public.orders where id = p_order_id) then
    raise exception 'order not found' using errcode = 'P0002';
  end if;
  return v_requests;
end;
$$;

create or replace function public.admin_update_customer_order_request(
  p_request_id uuid,
  p_action text,
  p_note text default null,
  p_refund_reference text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request public.customer_order_requests%rowtype;
  v_order public.orders%rowtype;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_refund_reference text := nullif(btrim(coalesce(p_refund_reference, '')), '');
begin
  if not public.admin_has_permission('orders.read') then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if p_action not in ('approve', 'reject', 'items_received', 'refund_recorded')
    or char_length(coalesce(p_note, '')) > 1000
    or char_length(coalesce(p_refund_reference, '')) > 120
  then
    raise exception 'invalid order request update' using errcode = '22023';
  end if;

  select * into v_request
  from public.customer_order_requests
  where id = p_request_id
  for update;
  if not found then
    raise exception 'order request not found' using errcode = 'P0002';
  end if;

  select * into v_order
  from public.orders
  where id = v_request.order_id
  for update;

  if p_action = 'approve' then
    if v_request.status <> 'requested'
      or v_order.payment_status not in ('paid', 'partially_refunded')
    then
      raise exception 'this request can no longer be approved' using errcode = '22023';
    end if;
    if v_request.request_type = 'cancellation' then
      if v_order.payment_status <> 'paid'
        or v_order.status not in ('paid', 'processing')
        or exists (
          select 1 from public.shipments as s
          where s.order_id = v_order.id
            and s.status in ('picked_up', 'in_transit', 'delivered', 'returned')
        )
      then
        raise exception 'the order has been dispatched and cannot be cancelled' using errcode = '22023';
      end if;
      update public.orders set status = 'cancelled', updated_at = now() where id = v_order.id;
      update public.customer_order_requests
      set status = 'refund_pending', resolution_note = v_note, updated_at = now()
      where id = p_request_id;
    else
      if v_order.status <> 'delivered' then
        raise exception 'the order is not eligible for a return' using errcode = '22023';
      end if;
      update public.customer_order_requests
      set status = 'approved', resolution_note = v_note, updated_at = now()
      where id = p_request_id;
    end if;
  elsif p_action = 'reject' then
    if v_request.status <> 'requested' then
      raise exception 'only new requests can be rejected' using errcode = '22023';
    end if;
    update public.customer_order_requests
    set status = 'rejected', resolution_note = v_note, updated_at = now()
    where id = p_request_id;
  elsif p_action = 'items_received' then
    if v_request.request_type <> 'return' or v_request.status <> 'approved' then
      raise exception 'only an approved return can be marked received' using errcode = '22023';
    end if;
    update public.products as p
    set stock_quantity = p.stock_quantity + returned.quantity
    from (
      select oi.product_id, sum(ri.quantity)::integer as quantity
      from public.customer_order_request_items as ri
      join public.order_items as oi on oi.id = ri.order_item_id
      where ri.request_id = p_request_id and oi.product_id is not null
      group by oi.product_id
    ) as returned
    where p.id = returned.product_id;
    update public.customer_order_requests
    set status = 'refund_pending', resolution_note = v_note, updated_at = now()
    where id = p_request_id;
  elsif p_action = 'refund_recorded' then
    if v_request.status <> 'refund_pending'
      or v_refund_reference is null
      or char_length(v_refund_reference) < 3
    then
      raise exception 'record a valid Paystack refund reference for a pending refund' using errcode = '22023';
    end if;
    update public.customer_order_requests
    set status = 'completed',
        refund_reference = v_refund_reference,
        resolution_note = coalesce(v_note, resolution_note),
        updated_at = now()
    where id = p_request_id;

    if v_request.request_type = 'cancellation' then
      if not v_order.stock_conflict then
        update public.products as p
        set stock_quantity = p.stock_quantity + cancelled.quantity
        from (
          select oi.product_id, sum(oi.quantity)::integer as quantity
          from public.order_items as oi
          where oi.order_id = v_order.id and oi.product_id is not null
          group by oi.product_id
        ) as cancelled
        where p.id = cancelled.product_id;
      end if;
      update public.orders
      set status = 'refunded', payment_status = 'refunded', updated_at = now()
      where id = v_order.id;
    else
      update public.orders
      set payment_status = case
        when payment_status = 'refunded' then 'refunded'
        else 'partially_refunded'
      end,
      updated_at = now()
      where id = v_order.id;
    end if;
  else
    raise exception 'unsupported order request action' using errcode = '22023';
  end if;

  insert into public.admin_audit_log (
    actor_id, actor_email, action, entity_type, entity_id, details
  )
  values (
    auth.uid(),
    auth.jwt() ->> 'email',
    'order.request.' || p_action,
    'order_request',
    p_request_id::text,
    jsonb_build_object('request_type', v_request.request_type, 'note', v_note)
  );
end;
$$;

create or replace function public.claim_customer_notification_batch(p_limit integer default 20)
returns table (
  id uuid,
  buyer_id uuid,
  order_id uuid,
  event_type text,
  payload jsonb
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.role() <> 'service_role' then
    raise exception 'notification dispatch is restricted to the server' using errcode = '42501';
  end if;
  if p_limit < 1 or p_limit > 50 then
    raise exception 'invalid notification batch size' using errcode = '22023';
  end if;

  return query
  with picked as (
    select q.id
    from public.customer_notification_outbox as q
    where q.sent_at is null
      and q.attempt_count < 10
      and (q.locked_at is null or q.locked_at < now() - interval '10 minutes')
    order by q.created_at
    limit p_limit
    for update skip locked
  )
  update public.customer_notification_outbox as q
  set locked_at = now(), attempt_count = q.attempt_count + 1
  from picked
  where q.id = picked.id
  returning q.id, q.buyer_id, q.order_id, q.event_type, q.payload;
end;
$$;

create or replace function public.finish_customer_notification(
  p_notification_id uuid,
  p_error text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.role() <> 'service_role' then
    raise exception 'notification dispatch is restricted to the server' using errcode = '42501';
  end if;

  update public.customer_notification_outbox
  set sent_at = case when p_error is null then now() else null end,
      last_error = case when p_error is null then null else left(p_error, 500) end,
      locked_at = null
  where id = p_notification_id and sent_at is null;
end;
$$;

create or replace function public.admin_get_finance_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_gmv_kobo numeric;
  v_commission_kobo numeric;
  v_vendor_earnings_kobo numeric;
  v_paid_order_count bigint;
  v_max_safe_integer numeric := 9007199254740991;
begin
  if not public.admin_has_role('super_admin', 'finance') then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  with returned_quantities as (
    select ri.order_item_id, sum(ri.quantity)::numeric as quantity
    from public.customer_order_requests as r
    join public.customer_order_request_items as ri on ri.request_id = r.id
    where r.request_type = 'return' and r.status = 'completed'
    group by ri.order_item_id
  ),
  returned_by_order as (
    select
      oi.order_id,
      sum(oi.unit_price_kobo::numeric * returned.quantity) as refund_kobo,
      sum(
        oi.unit_price_kobo::numeric * returned.quantity
        - floor(oi.vendor_subtotal_kobo::numeric * returned.quantity / oi.quantity)
      ) as commission_refund_kobo
    from returned_quantities as returned
    join public.order_items as oi on oi.id = returned.order_item_id
    group by oi.order_id
  )
  select
    coalesce(sum(greatest(o.subtotal_kobo::numeric - coalesce(r.refund_kobo, 0), 0)), 0),
    coalesce(sum(greatest(o.commission_kobo::numeric - coalesce(r.commission_refund_kobo, 0), 0)), 0),
    count(*)
  into v_gmv_kobo, v_commission_kobo, v_paid_order_count
  from public.orders as o
  left join returned_by_order as r on r.order_id = o.id
  where o.payment_status in ('paid', 'partially_refunded');

  with returned_quantities as (
    select ri.order_item_id, sum(ri.quantity)::numeric as quantity
    from public.customer_order_requests as r
    join public.customer_order_request_items as ri on ri.request_id = r.id
    where r.request_type = 'return' and r.status = 'completed'
    group by ri.order_item_id
  )
  select coalesce(sum(greatest(
    oi.vendor_subtotal_kobo::numeric
      - floor(oi.vendor_subtotal_kobo::numeric * coalesce(returned.quantity, 0) / oi.quantity),
    0
  )), 0)
  into v_vendor_earnings_kobo
  from public.order_items as oi
  join public.orders as o on o.id = oi.order_id
  join public.vendor_profiles as v on v.user_id = oi.vendor_id
  left join returned_quantities as returned on returned.order_item_id = oi.id
  where o.payment_status in ('paid', 'partially_refunded')
    and not v.is_platform_store;

  if v_gmv_kobo < 0 or v_gmv_kobo > v_max_safe_integer
    or v_commission_kobo < 0 or v_commission_kobo > v_max_safe_integer
    or v_vendor_earnings_kobo < 0 or v_vendor_earnings_kobo > v_max_safe_integer
    or v_paid_order_count > v_max_safe_integer
  then
    raise exception 'financial totals exceed the supported range' using errcode = '22003';
  end if;

  return jsonb_build_object(
    'gmv_kobo', v_gmv_kobo,
    'commission_kobo', v_commission_kobo,
    'vendor_earnings_kobo', v_vendor_earnings_kobo,
    'paid_order_count', v_paid_order_count
  );
end;
$$;

create or replace function public.admin_get_vendor_earnings(
  p_date_from date default null,
  p_date_to date default null,
  p_seller_type text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_rows jsonb;
  v_max_safe_integer numeric := 9007199254740991;
begin
  if not public.admin_has_role('super_admin', 'finance') then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if (p_date_from is not null and p_date_to is not null and p_date_from > p_date_to)
    or (p_seller_type is not null and p_seller_type not in ('individual', 'business'))
  then
    raise exception 'invalid vendor earnings filters' using errcode = '22023';
  end if;

  with returned_quantities as (
    select ri.order_item_id, sum(ri.quantity)::numeric as quantity
    from public.customer_order_requests as r
    join public.customer_order_request_items as ri on ri.request_id = r.id
    where r.request_type = 'return' and r.status = 'completed'
    group by ri.order_item_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'vendor_id', totals.vendor_id,
    'vendor_name', totals.vendor_name,
    'seller_type', totals.seller_type,
    'total_earnings_kobo', totals.total_earnings_kobo,
    'item_count', totals.item_count,
    'first_order_date', totals.first_order_date,
    'last_order_date', totals.last_order_date
  ) order by totals.total_earnings_kobo desc, totals.vendor_name, totals.vendor_id), '[]'::jsonb)
  into v_rows
  from (
    select
      oi.vendor_id,
      coalesce(nullif(v.store_name, ''), nullif(v.business_name, ''), nullif(v.legal_full_name, ''), 'Vendor unavailable') as vendor_name,
      v.seller_type,
      sum(greatest(
        oi.vendor_subtotal_kobo::numeric
          - floor(oi.vendor_subtotal_kobo::numeric * coalesce(returned.quantity, 0) / oi.quantity),
        0
      )) as total_earnings_kobo,
      sum(greatest(oi.quantity - coalesce(returned.quantity, 0), 0)) as item_count,
      min(o.created_at) as first_order_date,
      max(o.created_at) as last_order_date
    from public.order_items as oi
    join public.orders as o on o.id = oi.order_id
    join public.vendor_profiles as v on v.user_id = oi.vendor_id
    left join returned_quantities as returned on returned.order_item_id = oi.id
    where o.payment_status in ('paid', 'partially_refunded')
      and oi.vendor_id is not null
      and not v.is_platform_store
      and (p_date_from is null or o.created_at >= (p_date_from::timestamp at time zone 'UTC'))
      and (p_date_to is null or o.created_at < ((p_date_to + 1)::timestamp at time zone 'UTC'))
      and (p_seller_type is null or v.seller_type = p_seller_type)
    group by oi.vendor_id, v.store_name, v.business_name, v.legal_full_name, v.seller_type
  ) as totals;

  if exists (
    select 1
    from jsonb_array_elements(v_rows) as entry(value)
    where (entry.value ->> 'total_earnings_kobo')::numeric < 0
      or (entry.value ->> 'total_earnings_kobo')::numeric > v_max_safe_integer
      or (entry.value ->> 'item_count')::numeric < 0
      or (entry.value ->> 'item_count')::numeric > v_max_safe_integer
  ) then
    raise exception 'vendor earnings exceed the supported range' using errcode = '22003';
  end if;

  return v_rows;
end;
$$;

revoke all on function public.queue_customer_notification(uuid, uuid, text, jsonb) from public, anon, authenticated;
revoke all on function public.customer_create_order_request(uuid, text, text, jsonb) from public, anon;
grant execute on function public.customer_create_order_request(uuid, text, text, jsonb) to authenticated;
revoke all on function public.get_customer_order_requests(uuid) from public, anon;
grant execute on function public.get_customer_order_requests(uuid) to authenticated;
revoke all on function public.get_customer_order_tracking(uuid) from public, anon, authenticated;
grant execute on function public.get_customer_order_tracking(uuid) to authenticated;
revoke all on function public.admin_get_customer_order_requests(uuid) from public, anon, authenticated;
grant execute on function public.admin_get_customer_order_requests(uuid) to authenticated;
revoke all on function public.admin_update_customer_order_request(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.admin_update_customer_order_request(uuid, text, text, text) to authenticated;
revoke all on function public.claim_customer_notification_batch(integer) from public, anon, authenticated;
grant execute on function public.claim_customer_notification_batch(integer) to service_role;
revoke all on function public.finish_customer_notification(uuid, text) from public, anon, authenticated;
grant execute on function public.finish_customer_notification(uuid, text) to service_role;

notify pgrst, 'reload schema';

commit;
