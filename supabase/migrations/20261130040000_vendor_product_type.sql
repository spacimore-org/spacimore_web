alter table public.vendor_profiles
  add column if not exists business_product_type text;
