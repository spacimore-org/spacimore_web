-- Restore effects missing from the already-present catalog and product-image
-- migrations without replaying their existing policies or bucket upsert.

begin;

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

drop policy if exists "Vendors can read their product images" on storage.objects;
create policy "Vendors can read their product images"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'product-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create or replace function public.limit_product_images()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select count(*) from public.product_images where product_id = new.product_id) >= 3 then
    raise exception 'a product can have at most 3 images' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists limit_product_images on public.product_images;
create trigger limit_product_images
  before insert on public.product_images
  for each row execute function public.limit_product_images();

notify pgrst, 'reload schema';

commit;
