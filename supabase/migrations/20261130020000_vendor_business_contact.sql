alter table public.vendor_profiles
  add column if not exists business_phone text,
  add column if not exists business_alternative_phone text,
  add column if not exists business_email text,
  add column if not exists business_website text,
  add column if not exists preferred_contact_method text;
