create or replace function public.get_public_seller_profile(
  p_user_id uuid default null,
  p_username text default null
)
returns table (
  user_id uuid,
  username text,
  display_name text,
  store_description text,
  store_category text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    vendor.user_id,
    profile.username,
    coalesce(
      nullif(btrim(vendor.store_name), ''),
      nullif(btrim(vendor.business_name), ''),
      'SpaciMore Seller'
    ) as display_name,
    vendor.store_description,
    coalesce(nullif(btrim(vendor.store_category), ''), vendor.business_category) as store_category,
    vendor.created_at
  from public.vendor_profiles as vendor
  join public.user_profiles as profile on profile.user_id = vendor.user_id
  where vendor.verification_status = 'approved'
    and (
      (
        p_user_id is not null
        and p_username is null
        and vendor.user_id = p_user_id
      )
      or (
        p_user_id is null
        and p_username is not null
        and profile.username = lower(btrim(p_username))
      )
    );
$$;

revoke all on function public.get_public_seller_profile(uuid, text) from public, anon, authenticated;
grant execute on function public.get_public_seller_profile(uuid, text) to anon, authenticated;

notify pgrst, 'reload schema';
