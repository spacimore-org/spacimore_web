begin;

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

    if not old.is_active then
      if new.is_active then
        raise exception 'an inactive commission rule cannot be reactivated; insert a new version' using errcode = '22023';
      end if;
      raise exception 'commission rule is already inactive' using errcode = '22023';
    end if;

    if new.is_active = false then
      if old.effective_end_at is not null
        and old.effective_end_at <= transaction_timestamp()
      then
        raise exception 'expired commission rules cannot be deactivated retroactively' using errcode = '22023';
      end if;
      if new.effective_end_at is distinct from old.effective_end_at then
        raise exception 'deactivation cannot modify commission rule effective dates' using errcode = '22023';
      end if;
    else
      if old.effective_start_at <= transaction_timestamp()
        and old.effective_end_at is not null
        and old.effective_end_at <= transaction_timestamp()
      then
        raise exception 'effective commission rules cannot be changed after their period ends' using errcode = '22023';
      end if;
      if new.effective_end_at is not null
        and new.effective_end_at <= transaction_timestamp()
      then
        raise exception 'an effective commission rule cannot be changed retroactively' using errcode = '22023';
      end if;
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

revoke all on function public.guard_commission_rule_write()
  from public, anon, authenticated;

create or replace function public.admin_deactivate_commission_rule(
  p_rule_id uuid,
  p_change_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_change_reason text;
begin
  if auth.uid() is null or not public.admin_has_role('super_admin') then
    raise exception 'not authorized to manage commission rules' using errcode = '42501';
  end if;
  if p_rule_id is null then
    raise exception 'commission rule ID is required' using errcode = '22023';
  end if;

  v_change_reason := nullif(btrim(p_change_reason), '');
  if v_change_reason is null or char_length(v_change_reason) > 1000 then
    raise exception 'a commission rule change reason is required' using errcode = '22023';
  end if;

  perform pg_catalog.set_config('app.commission_change_reason', v_change_reason, true);

  update public.commission_rules
  set is_active = false
  where id = p_rule_id
    and is_active;

  if not found then
    raise exception 'commission rule not found or already inactive' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.admin_deactivate_commission_rule(uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function public.admin_deactivate_commission_rule(uuid, text)
  to authenticated;

commit;
