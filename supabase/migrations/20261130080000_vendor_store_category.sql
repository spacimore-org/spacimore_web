alter table public.vendor_profiles
  add column if not exists store_category text,
  add column if not exists store_address text,
  add column if not exists store_opening_time time,
  add column if not exists store_closing_time time;
