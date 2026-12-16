begin;

create or replace function public.admin_create_warehouse_hub(
  p_code text,
  p_name text,
  p_address jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_name text := nullif(btrim(coalesce(p_name, '')), '');
  v_address text := nullif(btrim(coalesce(p_address ->> 'formatted', '')), '');
  v_hub_id uuid;
begin
  if not public.admin_has_permission('warehousing.manage') then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  if char_length(v_code) not between 2 and 40
    or v_code !~ '^[A-Z0-9][A-Z0-9_-]*$'
    or v_name is null or char_length(v_name) not between 2 and 160
    or jsonb_typeof(p_address) is distinct from 'object'
    or v_address is null or char_length(v_address) not between 5 and 500
  then
    raise exception 'invalid warehouse hub details' using errcode = '22023';
  end if;

  insert into public.warehouse_hubs (code, name, address, is_active, created_by)
  values (
    v_code,
    v_name,
    jsonb_build_object('formatted', v_address),
    true,
    auth.uid()
  )
  returning id into v_hub_id;

  insert into public.admin_audit_log (
    actor_id, actor_email, action, entity_type, entity_id, details
  )
  values (
    auth.uid(),
    auth.jwt() ->> 'email',
    'warehouse.hub.create',
    'warehouse_hub',
    v_hub_id::text,
    jsonb_build_object('code', v_code, 'name', v_name)
  );

  return v_hub_id;
end;
$$;

revoke all on function public.admin_create_warehouse_hub(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.admin_create_warehouse_hub(text, text, jsonb) to authenticated;

notify pgrst, 'reload schema';

commit;
