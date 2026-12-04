-- Requires the vendor_profiles table from the Spacimore marketplace migrations
-- and 20261130085000_admin_foundation.sql.

alter table public.vendor_profiles
  add column if not exists reviewed_by uuid references auth.users (id) on delete set null,
  add column if not exists reviewed_at timestamptz,
  add column if not exists review_note text;

drop policy if exists "Admins can read vendor profiles" on public.vendor_profiles;
create policy "Admins can read vendor profiles"
  on public.vendor_profiles
  for select
  to authenticated
  using (public.admin_has_role('super_admin', 'moderator', 'support'));

-- Decisions are made only through review_vendor(), so no direct UPDATE is granted.
drop policy if exists "Admins can review vendor profiles" on public.vendor_profiles;

drop policy if exists "Admins can read vendor documents" on storage.objects;
create policy "Admins can read vendor documents"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'vendor-verification-documents'
    and public.admin_has_role('super_admin', 'moderator')
  );

create or replace function public.review_vendor(
  p_vendor_id uuid,
  p_decision text,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  previous_status text;
  clean_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if not public.admin_has_role('super_admin', 'moderator') then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if p_decision not in ('approved', 'rejected') then
    raise exception 'invalid decision' using errcode = '22023';
  end if;
  if p_decision = 'rejected' and clean_note is null then
    raise exception 'a reason is required to reject a vendor' using errcode = '22023';
  end if;

  select verification_status into previous_status
  from public.vendor_profiles
  where user_id = p_vendor_id
  for update;

  if not found then
    raise exception 'vendor not found' using errcode = 'P0002';
  end if;

  update public.vendor_profiles
  set verification_status = p_decision,
      reviewed_by = auth.uid(),
      reviewed_at = now(),
      review_note = clean_note
  where user_id = p_vendor_id;

  perform public.record_admin_action(
    'vendor.' || p_decision,
    'vendor_profile',
    p_vendor_id::text,
    jsonb_build_object('previous_status', previous_status, 'note', clean_note)
  );
end;
$$;

revoke all on function public.review_vendor(uuid, text, text) from public, anon;
grant execute on function public.review_vendor(uuid, text, text) to authenticated;
