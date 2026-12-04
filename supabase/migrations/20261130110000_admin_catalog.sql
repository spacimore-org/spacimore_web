-- Requires the marketplace catalog tables (20261130100000_catalog_foundation.sql)
-- and 20261130085000_admin_foundation.sql.

drop policy if exists "Admins can read all products" on public.products;
create policy "Admins can read all products"
  on public.products for select to authenticated
  using (public.admin_has_role('super_admin', 'moderator', 'support'));

drop policy if exists "Admins can read all categories" on public.categories;
create policy "Admins can read all categories"
  on public.categories for select to authenticated
  using (public.admin_has_role('super_admin', 'moderator', 'support'));

drop policy if exists "Admins can read all product images" on public.product_images;
create policy "Admins can read all product images"
  on public.product_images for select to authenticated
  using (public.admin_has_role('super_admin', 'moderator', 'support'));

create or replace function public.review_product(
  p_product_id uuid,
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
  clean_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if not public.admin_has_role('super_admin', 'moderator') then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if p_decision not in ('live', 'rejected') then
    raise exception 'invalid decision' using errcode = '22023';
  end if;
  if p_decision = 'rejected' and clean_note is null then
    raise exception 'a reason is required to reject a product' using errcode = '22023';
  end if;

  select status into previous_status
  from public.products
  where id = p_product_id
  for update;

  if not found then
    raise exception 'product not found' using errcode = 'P0002';
  end if;
  if previous_status <> 'pending' then
    raise exception 'only pending products can be reviewed' using errcode = '22023';
  end if;

  update public.products
  set status = p_decision,
      reviewed_by = auth.uid(),
      reviewed_at = now(),
      review_note = clean_note
  where id = p_product_id;

  perform public.record_admin_action(
    'product.' || p_decision,
    'product',
    p_product_id::text,
    jsonb_build_object('previous_status', previous_status, 'note', clean_note)
  );
end;
$$;

revoke all on function public.review_product(uuid, text, text) from public, anon;
grant execute on function public.review_product(uuid, text, text) to authenticated;

create or replace function public.save_category(
  p_name text,
  p_slug text,
  p_is_active boolean default true,
  p_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  category_id uuid;
begin
  if not public.admin_has_role('super_admin', 'moderator') then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  if p_id is null then
    insert into public.categories (name, slug, is_active)
    values (btrim(p_name), p_slug, coalesce(p_is_active, true))
    returning id into category_id;
  else
    update public.categories
    set name = btrim(p_name), slug = p_slug, is_active = coalesce(p_is_active, true)
    where id = p_id
    returning id into category_id;
    if category_id is null then
      raise exception 'category not found' using errcode = 'P0002';
    end if;
  end if;

  perform public.record_admin_action(
    case when p_id is null then 'category.create' else 'category.update' end,
    'category',
    category_id::text,
    jsonb_build_object('name', btrim(p_name), 'slug', p_slug, 'is_active', coalesce(p_is_active, true))
  );

  return category_id;
end;
$$;

revoke all on function public.save_category(text, text, boolean, uuid) from public, anon;
grant execute on function public.save_category(text, text, boolean, uuid) to authenticated;
