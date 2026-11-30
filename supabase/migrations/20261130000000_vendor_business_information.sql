alter table public.vendor_profiles
  add column if not exists business_category text,
  add column if not exists business_description text,
  add column if not exists years_in_business text;
