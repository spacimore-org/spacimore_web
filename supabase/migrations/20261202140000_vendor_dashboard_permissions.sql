revoke update on table public.vendor_profiles from authenticated;
grant update (
  contact_email,
  contact_phone,
  store_name,
  store_description,
  store_social_media,
  store_category,
  store_address,
  store_opening_time,
  store_closing_time,
  business_description,
  business_phone,
  business_alternative_phone,
  business_email,
  business_website,
  preferred_contact_method,
  business_contact_name,
  business_contact_email,
  business_contact_phone
) on table public.vendor_profiles to authenticated;

drop policy if exists "Vendors can update editable profile fields" on public.vendor_profiles;
create policy "Vendors can update editable profile fields"
  on public.vendor_profiles for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 1363148, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Vendors can upload product images" on storage.objects;
create policy "Vendors can upload product images"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'product-images'
    and (storage.foldername(storage.objects.name))[1] = (select auth.uid())::text
    and exists (
      select 1
      from public.products as p
      join public.vendor_profiles as v on v.user_id = p.vendor_id
      where p.id::text = (storage.foldername(storage.objects.name))[2]
        and p.vendor_id = (select auth.uid())
        and v.verification_status = 'approved'
    )
  );

drop policy if exists "Vendors can remove their product images" on storage.objects;
create policy "Vendors can remove their product images"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'product-images'
    and (storage.foldername(storage.objects.name))[1] = (select auth.uid())::text
    and exists (
      select 1
      from public.products as p
      where p.id::text = (storage.foldername(storage.objects.name))[2]
        and p.vendor_id = (select auth.uid())
    )
  );

create or replace function public.update_vendor_product_stock(
  p_product_id uuid,
  p_stock_quantity integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or auth.role() is distinct from 'authenticated' then
    raise exception 'sign in as a vendor to update stock' using errcode = '42501';
  end if;
  if p_stock_quantity is null or p_stock_quantity not between 0 and 999999 then
    raise exception 'stock quantity must be between 0 and 999999' using errcode = '22023';
  end if;
  if not exists (
    select 1
    from public.vendor_profiles as v
    where v.user_id = auth.uid()
      and v.verification_status = 'approved'
  ) then
    raise exception 'approved vendor account required' using errcode = '42501';
  end if;

  update public.products
  set stock_quantity = p_stock_quantity
  where id = p_product_id
    and vendor_id = auth.uid()
    and status in ('draft', 'pending', 'live', 'rejected');

  if not found then
    raise exception 'product not found or cannot be updated' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.update_vendor_product_stock(uuid, integer) from public, anon, authenticated;
grant execute on function public.update_vendor_product_stock(uuid, integer) to authenticated;

notify pgrst, 'reload schema';
