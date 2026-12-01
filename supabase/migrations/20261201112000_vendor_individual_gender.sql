alter table public.vendor_profiles
  add column if not exists gender text
    check (gender in ('female', 'male', 'other', 'prefer_not_to_say'));

notify pgrst, 'reload schema';
