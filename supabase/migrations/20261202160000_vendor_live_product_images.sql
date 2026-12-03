-- Let an approved vendor add image records to their own already-live products.
-- Existing product-image limits are still enforced by limit_product_images().
drop policy if exists "Vendors can add images to their live products" on public.product_images;
create policy "Vendors can add images to their live products"
  on public.product_images for insert to authenticated
  with check (
    exists (
      select 1
      from public.products as p
      join public.vendor_profiles as v on v.user_id = p.vendor_id
      where p.id = product_images.product_id
        and p.vendor_id = (select auth.uid())
        and p.status = 'live'
        and v.verification_status = 'approved'
    )
  );
