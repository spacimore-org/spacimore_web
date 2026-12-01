alter table public.vendor_profiles
  add column if not exists gender text
    check (gender in ('female', 'male', 'other', 'prefer_not_to_say')),
  add column if not exists store_name text,
  add column if not exists store_description text,
  add column if not exists store_social_media text,
  add column if not exists store_logo_path text,
  add column if not exists store_banner_path text,
  add column if not exists store_category text,
  add column if not exists store_address text,
  add column if not exists store_opening_time time,
  add column if not exists store_closing_time time;

notify pgrst, 'reload schema';
