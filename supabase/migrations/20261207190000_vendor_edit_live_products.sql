drop policy if exists "Vendors can edit unpublished products" on public.products;
create policy "Vendors can edit unpublished products"
  on public.products for update to authenticated
  using (
    (select auth.uid()) = vendor_id
    and status in ('draft', 'pending', 'rejected', 'live')
  )
  with check (
    (select auth.uid()) = vendor_id
    and status in ('draft', 'pending')
    and reviewed_by is null
    and reviewed_at is null
    and review_note is null
  );
