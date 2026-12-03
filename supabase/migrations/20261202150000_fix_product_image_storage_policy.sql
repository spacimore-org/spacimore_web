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
