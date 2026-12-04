-- Admin foundation: role helpers and an append-only audit log.
-- Admin access is app_metadata.role = 'admin'. An optional app_metadata.admin_role
-- narrows it (super_admin, moderator, support, finance). No admin_role means super_admin.

create or replace function public.is_admin()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin';
$$;

create or replace function public.admin_has_role(variadic allowed text[])
returns boolean
language sql
stable
set search_path = ''
as $$
  select public.is_admin()
    and coalesce(auth.jwt() -> 'app_metadata' ->> 'admin_role', 'super_admin') = any (allowed);
$$;

revoke all on function public.is_admin() from public, anon;
revoke all on function public.admin_has_role(text[]) from public, anon;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.admin_has_role(text[]) to authenticated;

create table if not exists public.admin_audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users (id) on delete set null,
  actor_email text,
  action text not null,
  entity_type text not null,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists admin_audit_log_created_at_idx on public.admin_audit_log (created_at desc);
create index if not exists admin_audit_log_entity_idx on public.admin_audit_log (entity_type, entity_id);

alter table public.admin_audit_log enable row level security;
revoke all on table public.admin_audit_log from anon, authenticated;
grant select on table public.admin_audit_log to authenticated;

drop policy if exists "Admins can read audit log" on public.admin_audit_log;
create policy "Admins can read audit log"
  on public.admin_audit_log
  for select
  to authenticated
  using (public.admin_has_role('super_admin'));

-- The actor always comes from the verified JWT, so entries cannot be spoofed or edited.
create or replace function public.record_admin_action(
  p_action text,
  p_entity_type text,
  p_entity_id text default null,
  p_details jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  insert into public.admin_audit_log (actor_id, actor_email, action, entity_type, entity_id, details)
  values (auth.uid(), auth.jwt() ->> 'email', p_action, p_entity_type, p_entity_id, coalesce(p_details, '{}'::jsonb));
end;
$$;

revoke all on function public.record_admin_action(text, text, text, jsonb) from public, anon;
grant execute on function public.record_admin_action(text, text, text, jsonb) to authenticated;
