alter table public.vendor_profiles
  add column if not exists business_city text,
  add column if not exists business_state text,
  add column if not exists business_country text,
  add column if not exists business_postal_code text,
  add column if not exists business_latitude double precision,
  add column if not exists business_longitude double precision;
