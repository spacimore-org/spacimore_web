alter table public.vendor_profiles
  add column if not exists business_logo_path text,
  add column if not exists additional_document_path text;
