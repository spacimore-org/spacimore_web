alter table public.vendor_profiles
  add column if not exists owner_full_name text,
  add column if not exists owner_email text,
  add column if not exists owner_date_of_birth date,
  add column if not exists owner_gender text,
  add column if not exists owner_phone text;
