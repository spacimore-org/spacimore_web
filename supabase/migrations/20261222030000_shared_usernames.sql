begin;

create table if not exists public.user_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  username text,
  created_at timestamptz not null default now(),
  constraint user_profiles_username_format check (
    username is null
    or (
      username = lower(username)
      and username ~ '^[a-z0-9_]{3,24}$'
      and username not in (
        'admin',
        'administrator',
        'api',
        'help',
        'null',
        'official',
        'root',
        'spacimore',
        'support',
        'system'
      )
    )
  )
);

create unique index if not exists user_profiles_username_unique
  on public.user_profiles (username)
  where username is not null;

alter table public.user_profiles enable row level security;

revoke all on table public.user_profiles from anon, authenticated;
grant select, update (username) on table public.user_profiles to authenticated;

drop policy if exists "Users can read their own profile" on public.user_profiles;
create policy "Users can read their own profile"
  on public.user_profiles
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Non-admin users can update their own username" on public.user_profiles;
create policy "Non-admin users can update their own username"
  on public.user_profiles
  for update
  to authenticated
  using (
    (select auth.uid()) = user_id
    and ((select auth.jwt()) -> 'app_metadata' ->> 'role') is distinct from 'admin'
  )
  with check (
    (select auth.uid()) = user_id
    and ((select auth.jwt()) -> 'app_metadata' ->> 'role') is distinct from 'admin'
  );

create or replace function public.sync_user_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.raw_app_meta_data ->> 'role' = 'admin' then
    delete from public.user_profiles where user_id = new.id;
    return new;
  end if;

  insert into public.user_profiles (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

revoke all on function public.sync_user_profile() from public, anon, authenticated;

drop trigger if exists sync_user_profile_on_insert on auth.users;
create trigger sync_user_profile_on_insert
  after insert on auth.users
  for each row
  execute function public.sync_user_profile();

drop trigger if exists sync_user_profile_on_admin_role_change on auth.users;
create trigger sync_user_profile_on_admin_role_change
  after update of raw_app_meta_data on auth.users
  for each row
  execute function public.sync_user_profile();

delete from public.user_profiles as profile
using auth.users as users
where profile.user_id = users.id
  and users.raw_app_meta_data ->> 'role' = 'admin';

insert into public.user_profiles (user_id)
select users.id
from auth.users as users
where users.raw_app_meta_data ->> 'role' is distinct from 'admin'
on conflict (user_id) do nothing;

commit;
