begin;

create table public.commission_rules (
  id uuid primary key default gen_random_uuid(),
  scope_type text not null
    check (scope_type in ('default', 'category', 'subcategory', 'vendor')),
  scope_id uuid,
  commission_bps integer not null
    check (commission_bps between 0 and 10000),
  minimum_commission_kobo bigint not null default 0
    check (minimum_commission_kobo between 0 and 9007199254740991),
  maximum_commission_kobo bigint
    check (
      maximum_commission_kobo is null
      or maximum_commission_kobo between minimum_commission_kobo and 9007199254740991
    ),
  effective_start_at timestamptz not null,
  effective_end_at timestamptz,
  is_active boolean not null default true,
  version integer not null default 1 check (version > 0),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default transaction_timestamp(),
  constraint commission_rules_scope_shape_check check (
    (scope_type = 'default' and scope_id is null)
    or (scope_type <> 'default' and scope_id is not null)
  ),
  constraint commission_rules_effective_period_check check (
    pg_catalog.isfinite(effective_start_at)
    and (effective_end_at is null or pg_catalog.isfinite(effective_end_at))
    and (effective_end_at is null or effective_end_at > effective_start_at)
  )
);

create index commission_rules_scope_lookup_idx
  on public.commission_rules (scope_type, scope_id, effective_start_at desc)
  where is_active;

create table public.commission_rule_history (
  id bigint generated always as identity primary key,
  rule_id uuid not null references public.commission_rules (id) on delete restrict,
  operation text not null check (operation in ('created', 'updated')),
  previous_values jsonb,
  new_values jsonb not null check (jsonb_typeof(new_values) = 'object'),
  previous_effective_start_at timestamptz,
  previous_effective_end_at timestamptz,
  new_effective_start_at timestamptz not null,
  new_effective_end_at timestamptz,
  previous_is_active boolean,
  new_is_active boolean not null,
  actor_id uuid references auth.users (id) on delete set null,
  change_reason text not null check (char_length(btrim(change_reason)) between 1 and 1000),
  created_at timestamptz not null default transaction_timestamp(),
  constraint commission_rule_history_previous_state_check check (
    (operation = 'created'
      and previous_values is null
      and previous_effective_start_at is null
      and previous_effective_end_at is null
      and previous_is_active is null)
    or (operation = 'updated'
      and previous_values is not null
      and previous_effective_start_at is not null
      and previous_is_active is not null)
  )
);

create index commission_rule_history_rule_idx
  on public.commission_rule_history (rule_id, created_at desc);

alter table public.commission_rules enable row level security;
alter table public.commission_rule_history enable row level security;
revoke all on table public.commission_rules
  from public, anon, authenticated, service_role;
revoke all on table public.commission_rule_history
  from public, anon, authenticated, service_role;

alter table public.order_items
  add column commission_rule_id uuid
    references public.commission_rules (id) on delete restrict,
  add column commission_scope_type text
    check (commission_scope_type in ('default', 'category', 'subcategory', 'vendor')),
  add column commission_bps integer
    check (commission_bps between 0 and 10000),
  add column commission_rule_version integer
    check (commission_rule_version > 0),
  add constraint order_items_commission_snapshot_metadata_check check (
    (commission_rule_id is null
      and commission_scope_type is null
      and commission_bps is null
      and commission_rule_version is null)
    or (commission_rule_id is not null
      and commission_scope_type is not null
      and commission_bps is not null
      and commission_rule_version is not null)
  );

insert into public.commission_rules (
  scope_type,
  scope_id,
  commission_bps,
  minimum_commission_kobo,
  maximum_commission_kobo,
  effective_start_at,
  effective_end_at,
  is_active,
  version
)
select
  'default',
  null,
  1000,
  0,
  null,
  transaction_timestamp(),
  null,
  true,
  1
where not exists (
  select 1
  from public.commission_rules
  where scope_type = 'default'
    and scope_id is null
    and version = 1
);

insert into public.commission_rule_history (
  rule_id,
  operation,
  new_values,
  new_effective_start_at,
  new_effective_end_at,
  new_is_active,
  actor_id,
  change_reason
)
select
  rule.id,
  'created',
  jsonb_build_object(
    'scope_type', rule.scope_type,
    'scope_id', rule.scope_id,
    'commission_bps', rule.commission_bps,
    'minimum_commission_kobo', rule.minimum_commission_kobo,
    'maximum_commission_kobo', rule.maximum_commission_kobo,
    'version', rule.version
  ),
  rule.effective_start_at,
  rule.effective_end_at,
  rule.is_active,
  null,
  'Initial 10% marketplace commission default seeded.'
from public.commission_rules as rule
where rule.scope_type = 'default'
  and rule.scope_id is null
  and rule.version = 1
  and not exists (
    select 1
    from public.commission_rule_history as history
    where history.rule_id = rule.id
  );

create or replace function public.guard_commission_rule_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_change_reason text;
  v_expected_version integer;
begin
  if auth.uid() is null or not public.admin_has_role('super_admin') then
    raise exception 'not authorized to manage commission rules' using errcode = '42501';
  end if;

  v_change_reason := nullif(btrim(current_setting('app.commission_change_reason', true)), '');
  if v_change_reason is null or char_length(v_change_reason) > 1000 then
    raise exception 'a commission rule change reason is required' using errcode = '22023';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      new.scope_type || ':' || coalesce(new.scope_id::text, 'default'),
      0
    )
  );

  if tg_op = 'INSERT' then
    if new.effective_start_at < transaction_timestamp() then
      raise exception 'commission rules cannot start retroactively' using errcode = '22023';
    end if;
    select coalesce(max(rule.version), 0) + 1
    into v_expected_version
    from public.commission_rules as rule
    where rule.scope_type = new.scope_type
      and rule.scope_id is not distinct from new.scope_id;
    if new.version <> v_expected_version then
      raise exception 'commission rule versions must increase sequentially' using errcode = '22023';
    end if;
    new.created_by := auth.uid();
    new.created_at := transaction_timestamp();
  else
    if new.id is distinct from old.id
      or new.created_by is distinct from old.created_by
      or new.created_at is distinct from old.created_at
      or new.version is distinct from old.version
      or new.scope_type is distinct from old.scope_type
      or new.scope_id is distinct from old.scope_id
      or new.commission_bps is distinct from old.commission_bps
      or new.minimum_commission_kobo is distinct from old.minimum_commission_kobo
      or new.maximum_commission_kobo is distinct from old.maximum_commission_kobo
      or new.effective_start_at is distinct from old.effective_start_at
    then
      raise exception 'commission rule terms are immutable; insert a new version' using errcode = '22023';
    end if;

    if old.effective_start_at <= transaction_timestamp() then
      if old.effective_end_at is not null
        and old.effective_end_at <= transaction_timestamp()
      then
        raise exception 'effective commission rules cannot be changed after their period ends' using errcode = '22023';
      end if;
      if (new.is_active is distinct from old.is_active and new.is_active = false)
        or (new.effective_end_at is not null
          and new.effective_end_at <= transaction_timestamp())
      then
        raise exception 'an effective commission rule cannot be changed retroactively' using errcode = '22023';
      end if;
    elsif new.is_active and not old.is_active then
      raise exception 'an inactive future commission rule cannot be reactivated; insert a new version' using errcode = '22023';
    end if;
  end if;

  if new.scope_type = 'category' and not exists (
    select 1
    from public.categories as category
    where category.id = new.scope_id
      and category.parent_id is null
  ) then
    raise exception 'commission category scope must reference a top-level category' using errcode = '23503';
  elsif new.scope_type = 'subcategory' and not exists (
    select 1
    from public.categories as category
    where category.id = new.scope_id
      and category.parent_id is not null
  ) then
    raise exception 'commission subcategory scope must reference a subcategory' using errcode = '23503';
  elsif new.scope_type = 'vendor' and not exists (
    select 1
    from public.vendor_profiles as vendor
    where vendor.user_id = new.scope_id
  ) then
    raise exception 'commission vendor scope must reference a vendor profile' using errcode = '23503';
  end if;

  if new.is_active and exists (
    select 1
    from public.commission_rules as rule
    where rule.is_active
      and rule.id is distinct from new.id
      and rule.scope_type = new.scope_type
      and rule.scope_id is not distinct from new.scope_id
      and pg_catalog.tstzrange(rule.effective_start_at, rule.effective_end_at, '[)')
        && pg_catalog.tstzrange(new.effective_start_at, new.effective_end_at, '[)')
  ) then
    raise exception 'active commission rules for the same scope cannot overlap' using errcode = '23P01';
  end if;

  return new;
end;
$$;

revoke all on function public.guard_commission_rule_write() from public, anon, authenticated;

create trigger commission_rules_guard_write
  before insert or update on public.commission_rules
  for each row execute function public.guard_commission_rule_write();

create or replace function public.record_commission_rule_history()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_change_reason text;
  v_operation text;
  v_previous_values jsonb;
begin
  if tg_op = 'UPDATE' and new is not distinct from old then
    return null;
  end if;

  v_change_reason := nullif(btrim(current_setting('app.commission_change_reason', true)), '');
  v_operation := case when tg_op = 'INSERT' then 'created' else 'updated' end;
  if v_operation = 'updated' then
    v_previous_values := jsonb_build_object(
      'scope_type', old.scope_type,
      'scope_id', old.scope_id,
      'commission_bps', old.commission_bps,
      'minimum_commission_kobo', old.minimum_commission_kobo,
      'maximum_commission_kobo', old.maximum_commission_kobo,
      'version', old.version
    );
  end if;

  insert into public.commission_rule_history (
    rule_id,
    operation,
    previous_values,
    new_values,
    previous_effective_start_at,
    previous_effective_end_at,
    new_effective_start_at,
    new_effective_end_at,
    previous_is_active,
    new_is_active,
    actor_id,
    change_reason
  )
  values (
    new.id,
    v_operation,
    v_previous_values,
    jsonb_build_object(
      'scope_type', new.scope_type,
      'scope_id', new.scope_id,
      'commission_bps', new.commission_bps,
      'minimum_commission_kobo', new.minimum_commission_kobo,
      'maximum_commission_kobo', new.maximum_commission_kobo,
      'version', new.version
    ),
    case when v_operation = 'updated' then old.effective_start_at else null end,
    case when v_operation = 'updated' then old.effective_end_at else null end,
    new.effective_start_at,
    new.effective_end_at,
    case when v_operation = 'updated' then old.is_active else null end,
    new.is_active,
    auth.uid(),
    v_change_reason
  );

  insert into public.admin_audit_log (
    actor_id,
    actor_email,
    action,
    entity_type,
    entity_id,
    details
  )
  values (
    auth.uid(),
    auth.jwt() ->> 'email',
    'commission.rule.' || v_operation,
    'commission_rule',
    new.id::text,
    jsonb_build_object(
      'scope_type', new.scope_type,
      'version', new.version,
      'commission_bps', new.commission_bps
    )
  );

  return null;
end;
$$;

revoke all on function public.record_commission_rule_history() from public, anon, authenticated;

create trigger commission_rules_record_history
  after insert or update on public.commission_rules
  for each row execute function public.record_commission_rule_history();

create or replace function public.prevent_commission_rule_history_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'commission rule history is append-only' using errcode = '42501';
end;
$$;

revoke all on function public.prevent_commission_rule_history_mutation() from public, anon, authenticated;

create trigger commission_rule_history_append_only
  before update or delete on public.commission_rule_history
  for each row execute function public.prevent_commission_rule_history_mutation();

create or replace function public.resolve_marketplace_commission(
  p_product_id uuid,
  p_vendor_id uuid,
  p_line_total_kobo bigint,
  p_evaluated_at timestamptz
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_product record;
  v_rule public.commission_rules%rowtype;
  v_rule_found boolean;
  v_legacy_setting text;
  v_selected_rule_id uuid;
  v_scope_type text;
  v_scope_id uuid;
  v_version integer;
  v_commission_bps integer;
  v_minimum_commission_kobo bigint;
  v_maximum_commission_kobo bigint;
  v_base_commission numeric;
  v_after_minimum numeric;
  v_after_maximum numeric;
  v_commission_kobo bigint;
begin
  if p_product_id is null or p_vendor_id is null
    or p_line_total_kobo is null
    or p_line_total_kobo < 0
    or p_line_total_kobo > 9007199254740991
    or p_evaluated_at is null
    or not pg_catalog.isfinite(p_evaluated_at)
  then
    raise exception 'invalid commission calculator input' using errcode = '22023';
  end if;

  select product.category_id, product.subcategory_id
  into v_product
  from public.products as product
  join public.vendor_profiles as vendor on vendor.user_id = product.vendor_id
  where product.id = p_product_id
    and product.vendor_id = p_vendor_id;
  if not found then
    raise exception 'product and vendor combination not found' using errcode = 'P0002';
  end if;

  select rule.*
  into v_rule
  from public.commission_rules as rule
  where rule.is_active
    and rule.effective_start_at <= p_evaluated_at
    and (rule.effective_end_at is null or p_evaluated_at < rule.effective_end_at)
    and (
      (rule.scope_type = 'vendor' and rule.scope_id = p_vendor_id)
      or (rule.scope_type = 'subcategory' and rule.scope_id = v_product.subcategory_id)
      or (rule.scope_type = 'category' and rule.scope_id = v_product.category_id)
      or rule.scope_type = 'default'
    )
  order by case rule.scope_type
    when 'vendor' then 1
    when 'subcategory' then 2
    when 'category' then 3
    else 4
  end
  limit 1;
  v_rule_found := found;

  if v_rule_found then
    v_selected_rule_id := v_rule.id;
    v_scope_type := v_rule.scope_type;
    v_scope_id := v_rule.scope_id;
    v_version := v_rule.version;
    v_commission_bps := v_rule.commission_bps;
    v_minimum_commission_kobo := v_rule.minimum_commission_kobo;
    v_maximum_commission_kobo := v_rule.maximum_commission_kobo;
  else
    if exists (
      select 1
      from public.commission_rules as rule
      where rule.scope_type = 'default'
        and rule.scope_id is null
    ) then
      raise exception 'no commission rule is effective at the requested timestamp' using errcode = '55000';
    end if;

    select setting.value
    into v_legacy_setting
    from public.platform_settings as setting
    where setting.key = 'marketplace_commission_bps';

    if not found then
      v_commission_bps := 1000;
    else
      if v_legacy_setting !~ '^(0|[1-9][0-9]{0,4})$'
        or v_legacy_setting::integer > 10000
      then
        raise exception 'legacy marketplace commission setting is invalid' using errcode = '55000';
      end if;
      v_commission_bps := v_legacy_setting::integer;
    end if;
    v_selected_rule_id := null;
    v_scope_type := 'default';
    v_scope_id := null;
    v_version := 0;
    v_minimum_commission_kobo := 0;
    v_maximum_commission_kobo := null;
  end if;

  v_base_commission := pg_catalog.floor(
    p_line_total_kobo::numeric * v_commission_bps / 10000
  );
  v_after_minimum := greatest(
    v_base_commission,
    v_minimum_commission_kobo::numeric
  );
  v_after_maximum := case
    when v_maximum_commission_kobo is null then v_after_minimum
    else least(v_after_minimum, v_maximum_commission_kobo::numeric)
  end;
  v_commission_kobo := least(
    v_after_maximum,
    p_line_total_kobo::numeric
  )::bigint;

  return jsonb_build_object(
    'selected_rule_id', v_selected_rule_id,
    'scope_type', v_scope_type,
    'scope_id', v_scope_id,
    'rule_version', v_version,
    'commission_bps', v_commission_bps,
    'gross_line_total_kobo', p_line_total_kobo,
    'base_commission_kobo', v_base_commission,
    'commission_kobo', v_commission_kobo,
    'vendor_subtotal_kobo', p_line_total_kobo - v_commission_kobo,
    'minimum_commission_kobo', v_minimum_commission_kobo,
    'maximum_commission_kobo', v_maximum_commission_kobo,
    'minimum_applied', v_base_commission < v_minimum_commission_kobo,
    'maximum_applied', v_maximum_commission_kobo is not null
      and v_after_minimum > v_maximum_commission_kobo,
    'line_total_cap_applied', v_after_maximum > p_line_total_kobo
  );
end;
$$;

revoke all on function public.resolve_marketplace_commission(uuid, uuid, bigint, timestamptz)
  from public, anon, authenticated, service_role;

create or replace function public.admin_calculate_marketplace_commission(
  p_product_id uuid,
  p_vendor_id uuid,
  p_line_total_kobo bigint,
  p_evaluated_at timestamptz
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not public.admin_has_role('super_admin', 'finance') then
    raise exception 'not authorized to calculate commission' using errcode = '42501';
  end if;

  return public.resolve_marketplace_commission(
    p_product_id,
    p_vendor_id,
    p_line_total_kobo,
    p_evaluated_at
  );
end;
$$;

revoke all on function public.admin_calculate_marketplace_commission(uuid, uuid, bigint, timestamptz)
  from public, anon, authenticated, service_role;
grant execute on function public.admin_calculate_marketplace_commission(uuid, uuid, bigint, timestamptz)
  to authenticated;

notify pgrst, 'reload schema';

commit;
