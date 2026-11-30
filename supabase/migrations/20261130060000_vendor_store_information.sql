alter table public.vendor_profiles
  add column if not exists store_name text,
  add column if not exists store_description text,
  add column if not exists store_social_media text;
