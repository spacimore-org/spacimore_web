create or replace function public.save_vendor_product_options(
  p_product_id uuid,
  p_option_groups jsonb,
  p_attributes jsonb,
  p_variants jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_product public.products%rowtype;
  v_group jsonb;
  v_choice jsonb;
  v_variant jsonb;
  v_labels text[];
  v_group_count integer;
  v_combinations integer := 1;
  v_total_stock bigint;
begin
  if auth.uid() is null
    or coalesce(auth.jwt() -> 'user_metadata' ->> 'account_role', '') <> 'seller'
    or p_option_groups is null or jsonb_typeof(p_option_groups) <> 'array'
    or jsonb_array_length(p_option_groups) > 4
    or p_attributes is null or jsonb_typeof(p_attributes) <> 'array'
    or jsonb_array_length(p_attributes) > 30
    or p_variants is null or jsonb_typeof(p_variants) <> 'array'
    or jsonb_array_length(p_variants) > 100
  then
    raise exception 'invalid product options' using errcode = '22023';
  end if;

  select * into v_product
  from public.products
  where id = p_product_id and vendor_id = auth.uid()
  for update;
  if not found or v_product.status not in ('draft', 'pending', 'rejected') then
    raise exception 'product cannot be edited' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.vendor_profiles
    where user_id = auth.uid() and verification_status = 'approved'
  ) then
    raise exception 'approved vendor account required' using errcode = '42501';
  end if;
  if jsonb_array_length(p_option_groups) = 0 and jsonb_array_length(p_variants) > 0 then
    raise exception 'variants require option groups' using errcode = '22023';
  end if;
  if jsonb_array_length(p_option_groups) > 0 and jsonb_array_length(p_variants) = 0 then
    raise exception 'at least one available variant is required' using errcode = '22023';
  end if;
  if exists (
    select 1
    from jsonb_array_elements(p_option_groups) as groups(value)
    where coalesce(jsonb_typeof(value), '') <> 'object'
      or coalesce(jsonb_typeof(value -> 'name'), '') <> 'string'
      or char_length(btrim(value ->> 'name')) not between 1 and 40
      or coalesce(value ->> 'type', '') not in ('text', 'color')
      or case
        when jsonb_typeof(value -> 'choices') = 'array'
          then jsonb_array_length(value -> 'choices') not between 1 and 20
        else true
      end
  ) then
    raise exception 'invalid product option group' using errcode = '22023';
  end if;
  if (
    select count(distinct lower(btrim(value ->> 'name')))
    from jsonb_array_elements(p_option_groups) as groups(value)
  ) <> jsonb_array_length(p_option_groups) then
    raise exception 'product option names must be unique' using errcode = '22023';
  end if;

  for v_group in select value from jsonb_array_elements(p_option_groups)
  loop
    v_combinations := v_combinations * jsonb_array_length(v_group -> 'choices');
    if v_combinations > 100 then
      raise exception 'product options create too many combinations' using errcode = '22023';
    end if;
    v_labels := array[]::text[];
    for v_choice in select value from jsonb_array_elements(v_group -> 'choices')
    loop
      if coalesce(jsonb_typeof(v_choice), '') <> 'object'
        or coalesce(jsonb_typeof(v_choice -> 'label'), '') <> 'string'
        or char_length(btrim(v_choice ->> 'label')) not between 1 and 40
        or (
          v_group ->> 'type' = 'color'
          and coalesce(v_choice ->> 'color', '') !~ '^#[0-9a-fA-F]{6}$'
        )
      then
        raise exception 'invalid choice in product option group' using errcode = '22023';
      end if;
      if lower(btrim(v_choice ->> 'label')) = any(v_labels) then
        raise exception 'product option choices must be unique' using errcode = '22023';
      end if;
      v_labels := array_append(v_labels, lower(btrim(v_choice ->> 'label')));
    end loop;
  end loop;

  if exists (
    select 1
    from jsonb_array_elements(p_attributes) as attributes(value)
    where coalesce(jsonb_typeof(value), '') <> 'object'
      or coalesce(jsonb_typeof(value -> 'name'), '') <> 'string'
      or coalesce(jsonb_typeof(value -> 'value'), '') <> 'string'
      or char_length(btrim(value ->> 'name')) not between 1 and 50
      or char_length(btrim(value ->> 'value')) not between 1 and 200
  ) or (
    select count(distinct lower(btrim(value ->> 'name')))
    from jsonb_array_elements(p_attributes) as attributes(value)
  ) <> jsonb_array_length(p_attributes) then
    raise exception 'invalid product specifications' using errcode = '22023';
  end if;

  v_group_count := jsonb_array_length(p_option_groups);
  for v_variant in select value from jsonb_array_elements(p_variants)
  loop
    if coalesce(jsonb_typeof(v_variant), '') <> 'object'
      or coalesce((v_variant ->> 'price_kobo')::bigint, 0) <= 0
      or coalesce((v_variant ->> 'stock_quantity')::integer, -1) not between 0 and 999999
    then
      raise exception 'invalid product variant' using errcode = '22023';
    end if;
    if coalesce(jsonb_typeof(v_variant -> 'option_values'), '') <> 'object' then
      raise exception 'invalid product variant' using errcode = '22023';
    end if;
    if (
      select count(*)
      from jsonb_object_keys(v_variant -> 'option_values')
    ) <> v_group_count then
      raise exception 'invalid product variant' using errcode = '22023';
    end if;
    for v_group in select value from jsonb_array_elements(p_option_groups)
    loop
      if coalesce(jsonb_typeof(v_variant -> 'option_values' -> (v_group ->> 'name')), '') <> 'string'
        or not exists (
          select 1
          from jsonb_array_elements(v_group -> 'choices') as choices(value)
          where value ->> 'label' = v_variant -> 'option_values' ->> (v_group ->> 'name')
        )
      then
        raise exception 'variant choice does not match product options' using errcode = '22023';
      end if;
    end loop;
  end loop;

  if exists (
    select value -> 'option_values'
    from jsonb_array_elements(p_variants)
    group by value -> 'option_values'
    having count(*) > 1
  ) then
    raise exception 'variant combinations must be unique' using errcode = '22023';
  end if;
  if exists (
    select lower(btrim(value ->> 'sku'))
    from jsonb_array_elements(p_variants)
    where nullif(btrim(value ->> 'sku'), '') is not null
    group by lower(btrim(value ->> 'sku'))
    having count(*) > 1
  ) then
    raise exception 'variant SKUs must be unique' using errcode = '22023';
  end if;
  select coalesce(sum((value ->> 'stock_quantity')::bigint), 0)
  into v_total_stock
  from jsonb_array_elements(p_variants);
  if v_total_stock > 999999 then
    raise exception 'total variant stock exceeds the product limit' using errcode = '22023';
  end if;

  update public.products
  set option_groups = p_option_groups,
      attributes = p_attributes
  where id = p_product_id;

  update public.product_variants as pv
  set is_active = false
  where pv.product_id = p_product_id
    and pv.is_active
    and not exists (
      select 1
      from jsonb_array_elements(p_variants) as submitted(value)
      where submitted.value -> 'option_values' = pv.option_values
    );
  for v_variant in select value from jsonb_array_elements(p_variants)
  loop
    insert into public.product_variants (
      product_id, sku, option_values, price_kobo, stock_quantity,
      unit_weight_kg, unit_length_cm, unit_width_cm, unit_height_cm
    )
    values (
      p_product_id,
      nullif(btrim(v_variant ->> 'sku'), ''),
      v_variant -> 'option_values',
      (v_variant ->> 'price_kobo')::bigint,
      (v_variant ->> 'stock_quantity')::integer,
      nullif(v_variant ->> 'unit_weight_kg', '')::numeric,
      nullif(v_variant ->> 'unit_length_cm', '')::numeric,
      nullif(v_variant ->> 'unit_width_cm', '')::numeric,
      nullif(v_variant ->> 'unit_height_cm', '')::numeric
    )
    on conflict (product_id, option_values) do update
    set sku = excluded.sku,
        price_kobo = excluded.price_kobo,
        stock_quantity = excluded.stock_quantity,
        is_active = true,
        unit_weight_kg = excluded.unit_weight_kg,
        unit_length_cm = excluded.unit_length_cm,
        unit_width_cm = excluded.unit_width_cm,
        unit_height_cm = excluded.unit_height_cm;
  end loop;
end;
$$;

revoke all on function public.save_vendor_product_options(uuid, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.save_vendor_product_options(uuid, jsonb, jsonb, jsonb) to authenticated;
