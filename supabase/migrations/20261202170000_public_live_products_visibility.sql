-- vendor_profiles is private under RLS, so the live-product policy could not see
-- approval status for visitors. This exposes only a boolean through a definer function.
create or replace function public.is_approved_vendor(p_vendor_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.vendor_profiles v
    where v.user_id = p_vendor_id and v.verification_status = 'approved'
  );
$$;

revoke all on function public.is_approved_vendor(uuid) from public;
grant execute on function public.is_approved_vendor(uuid) to anon, authenticated;

drop policy if exists "Anyone can read live products" on public.products;
create policy "Anyone can read live products"
  on public.products for select to anon, authenticated
  using (status = 'live' and public.is_approved_vendor(vendor_id));
