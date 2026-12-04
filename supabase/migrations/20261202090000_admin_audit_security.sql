begin;

with sanitized as (
  select
    id,
    case
      when action in ('vendor.approved', 'vendor.rejected')
        and jsonb_typeof(details -> 'previous_status') = 'string'
        and details ->> 'previous_status' in ('pending', 'approved', 'rejected')
        then jsonb_build_object('previous_status', details ->> 'previous_status')
      when action in ('product.live', 'product.rejected')
        and details ->> 'previous_status' = 'pending'
        then jsonb_build_object('previous_status', 'pending')
      when action in ('category.create', 'category.update')
        and jsonb_typeof(details -> 'is_active') = 'boolean'
        then jsonb_build_object('is_active', details -> 'is_active')
      else '{}'::jsonb
    end as safe_details
  from public.admin_audit_log
)
update public.admin_audit_log as audit
set details = sanitized.safe_details
from sanitized
where audit.id = sanitized.id
  and audit.details is distinct from sanitized.safe_details;

alter table public.admin_audit_log enable row level security;
revoke all on table public.admin_audit_log from public, anon, authenticated;
grant select on table public.admin_audit_log to authenticated;

drop policy if exists "Admins can read audit log" on public.admin_audit_log;
create policy "Admins can read audit log"
  on public.admin_audit_log
  for select
  to authenticated
  using (public.admin_has_role('super_admin'));

create or replace function public.record_admin_action(
  p_action text,
  p_entity_type text,
  p_entity_id text default null,
  p_details jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  safe_details jsonb;
begin
  if auth.uid() is null or not public.admin_has_role('super_admin', 'moderator') then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  if p_action is null or p_entity_type is null or p_entity_id is null
    or char_length(p_entity_id) <> 36
    or p_entity_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    or not (
      (p_action in ('vendor.approved', 'vendor.rejected') and p_entity_type = 'vendor_profile')
      or (p_action in ('product.live', 'product.rejected') and p_entity_type = 'product')
      or (p_action in ('category.create', 'category.update') and p_entity_type = 'category')
    )
  then
    raise exception 'invalid audit event' using errcode = '22023';
  end if;

  if p_details is null or jsonb_typeof(p_details) is distinct from 'object' then
    raise exception 'invalid audit details' using errcode = '22023';
  end if;

  if p_entity_type in ('vendor_profile', 'product') then
    if not (p_details ? 'previous_status')
      or not (p_details ? 'note')
      or exists (
        select 1
        from jsonb_object_keys(p_details) as detail_key(key)
        where detail_key.key not in ('previous_status', 'note')
      )
      or jsonb_typeof(p_details -> 'previous_status') is distinct from 'string'
      or jsonb_typeof(p_details -> 'note') not in ('string', 'null')
      or (jsonb_typeof(p_details -> 'note') = 'string'
        and char_length(p_details ->> 'note') > 1000)
    then
      raise exception 'invalid audit details' using errcode = '22023';
    end if;

    if (p_entity_type = 'vendor_profile'
        and p_details ->> 'previous_status' not in ('pending', 'approved', 'rejected'))
      or (p_entity_type = 'product'
        and p_details ->> 'previous_status' <> 'pending')
    then
      raise exception 'invalid previous status' using errcode = '22023';
    end if;

    safe_details := jsonb_build_object('previous_status', p_details ->> 'previous_status');
  else
    if not (p_details ?& array['name', 'slug', 'is_active'])
      or exists (
        select 1
        from jsonb_object_keys(p_details) as detail_key(key)
        where detail_key.key not in ('name', 'slug', 'is_active')
      )
      or jsonb_typeof(p_details -> 'name') is distinct from 'string'
      or char_length(btrim(p_details ->> 'name')) not between 2 and 80
      or jsonb_typeof(p_details -> 'slug') is distinct from 'string'
      or char_length(p_details ->> 'slug') > 80
      or p_details ->> 'slug' !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
      or jsonb_typeof(p_details -> 'is_active') is distinct from 'boolean'
    then
      raise exception 'invalid audit details' using errcode = '22023';
    end if;

    safe_details := jsonb_build_object('is_active', p_details -> 'is_active');
  end if;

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
    p_action,
    p_entity_type,
    p_entity_id,
    safe_details
  );
end;
$$;

revoke all on function public.record_admin_action(text, text, text, jsonb) from public, anon, authenticated;
notify pgrst, 'reload schema';

commit;
