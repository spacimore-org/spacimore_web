alter table public.vendor_profiles
  add column if not exists store_logo_path text,
  add column if not exists store_banner_path text;
