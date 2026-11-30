-- Product images. The bucket is public so live listings can show their pictures;
-- file names are random UUIDs and only the owning vendor can upload or remove them.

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
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1 from public.vendor_profiles v
      where v.user_id = (select auth.uid()) and v.verification_status = 'approved'
    )
  );

drop policy if exists "Vendors can remove their product images" on storage.objects;
create policy "Vendors can remove their product images"
  on storage.objects for delete to authenticated
  using (bucket_id = 'product-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Public buckets serve files by URL; this policy lets signed-in users list their own.
drop policy if exists "Vendors can read their product images" on storage.objects;
create policy "Vendors can read their product images"
  on storage.objects for select to authenticated
  using (bucket_id = 'product-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- A vendor can attach at most 3 images to a product.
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
