alter table public.vendor_profiles
  add column if not exists store_slug text;

update public.vendor_profiles as vendor
set store_slug = rtrim(left(coalesce(
    nullif(trim(both '-' from regexp_replace(
      lower(coalesce(
        nullif(btrim(vendor.store_name), ''),
        nullif(btrim(vendor.business_name), ''),
        nullif(btrim((
          select profile.username
          from public.user_profiles as profile
          where profile.user_id = vendor.user_id
        )), ''),
        'seller'
      )),
      '[^a-z0-9]+',
      '-',
      'g'
    )), ''),
    'seller'
  ), 80), '-') || '-' || left(replace(vendor.user_id::text, '-', ''), 12)
where vendor.store_slug is null;

create unique index if not exists vendor_profiles_store_slug_unique
  on public.vendor_profiles (store_slug);

create or replace function public.set_vendor_store_slug()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  account_username text;
  base_slug text;
begin
  if new.store_slug is not null and btrim(new.store_slug) <> '' then
    return new;
  end if;

  select profile.username
  into account_username
  from public.user_profiles as profile
  where profile.user_id = new.user_id;

  base_slug := coalesce(nullif(trim(both '-' from regexp_replace(
      lower(coalesce(
        nullif(btrim(new.store_name), ''),
        nullif(btrim(new.business_name), ''),
        nullif(btrim(account_username), ''),
        'seller'
      )),
      '[^a-z0-9]+',
      '-',
      'g'
    )), ''), 'seller');

  new.store_slug := rtrim(left(base_slug, 80), '-') || '-'
    || left(replace(new.user_id::text, '-', ''), 12);
  return new;
end;
$$;

drop trigger if exists set_vendor_store_slug on public.vendor_profiles;
create trigger set_vendor_store_slug
  before insert or update of store_name, business_name, store_slug
  on public.vendor_profiles
  for each row
  execute function public.set_vendor_store_slug();

drop function if exists public.get_public_seller_profile(uuid, text);

create function public.get_public_seller_profile(
  p_user_id uuid default null,
  p_username text default null,
  p_store_slug text default null
)
returns table (
  user_id uuid,
  username text,
  store_slug text,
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
    vendor.store_slug,
    coalesce(
      nullif(btrim(vendor.store_name), ''),
      nullif(btrim(vendor.business_name), ''),
      'SpaciMore Seller'
    ) as display_name,
    vendor.store_description,
    coalesce(nullif(btrim(vendor.store_category), ''), vendor.business_category) as store_category,
    vendor.created_at
  from public.vendor_profiles as vendor
  left join public.user_profiles as profile on profile.user_id = vendor.user_id
  where vendor.verification_status = 'approved'
    and (
      (
        p_user_id is not null
        and p_username is null
        and p_store_slug is null
        and vendor.user_id = p_user_id
      )
      or (
        p_user_id is null
        and (
          (
            p_store_slug is not null
            and vendor.store_slug = lower(btrim(p_store_slug))
          )
          or (
            p_username is not null
            and profile.username = lower(btrim(p_username))
          )
        )
      )
    )
  order by (vendor.store_slug = lower(btrim(p_store_slug))) desc nulls last
  limit 1;
$$;

revoke all on function public.set_vendor_store_slug() from public, anon, authenticated;
revoke all on function public.get_public_seller_profile(uuid, text, text) from public, anon, authenticated;
grant execute on function public.get_public_seller_profile(uuid, text, text) to anon, authenticated;

notify pgrst, 'reload schema';
