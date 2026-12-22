begin;

create table public.spacekoin_wallets (
  user_id uuid primary key references auth.users (id) on delete cascade,
  balance_coins bigint not null
    check (balance_coins between 0 and 9007199254740991),
  created_at timestamptz not null default transaction_timestamp(),
  updated_at timestamptz not null default transaction_timestamp()
);

create table public.spacekoin_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.spacekoin_wallets (user_id) on delete cascade,
  entry_type text not null check (entry_type = 'welcome_credit'),
  amount_coins bigint not null check (amount_coins > 0),
  balance_after bigint not null check (balance_after >= 0),
  created_at timestamptz not null default transaction_timestamp(),
  constraint spacekoin_ledger_entry_once unique (user_id, entry_type)
);

create index spacekoin_ledger_user_created_idx
  on public.spacekoin_ledger (user_id, created_at desc);

alter table public.spacekoin_wallets enable row level security;
alter table public.spacekoin_ledger enable row level security;

revoke all on table public.spacekoin_wallets from public, anon, authenticated;
revoke all on table public.spacekoin_ledger from public, anon, authenticated;
grant select on table public.spacekoin_wallets to authenticated;
grant select on table public.spacekoin_ledger to authenticated;

create policy "Users can read their own SpaceKoin wallet"
  on public.spacekoin_wallets
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can read their own SpaceKoin ledger"
  on public.spacekoin_ledger
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create or replace function public.ensure_spacekoin_wallet()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.raw_app_meta_data ->> 'role' = 'admin'
    or coalesce(new.raw_user_meta_data ->> 'account_role', '') not in ('buyer', 'seller')
  then
    return new;
  end if;

  insert into public.spacekoin_wallets (user_id, balance_coins)
  values (new.id, 500)
  on conflict (user_id) do nothing;

  if found then
    insert into public.spacekoin_ledger (
      user_id,
      entry_type,
      amount_coins,
      balance_after
    )
    values (new.id, 'welcome_credit', 500, 500);
  end if;

  return new;
end;
$$;

revoke all on function public.ensure_spacekoin_wallet() from public, anon, authenticated;

create trigger ensure_spacekoin_wallet_on_insert
  after insert on auth.users
  for each row
  execute function public.ensure_spacekoin_wallet();

create trigger ensure_spacekoin_wallet_on_account_role_change
  after update of raw_user_meta_data, raw_app_meta_data on auth.users
  for each row
  execute function public.ensure_spacekoin_wallet();

insert into public.spacekoin_wallets (user_id, balance_coins)
select users.id, 500
from auth.users as users
where users.raw_app_meta_data ->> 'role' is distinct from 'admin'
  and users.raw_user_meta_data ->> 'account_role' in ('buyer', 'seller')
on conflict (user_id) do nothing;

insert into public.spacekoin_ledger (
  user_id,
  entry_type,
  amount_coins,
  balance_after
)
select wallet.user_id, 'welcome_credit', 500, wallet.balance_coins
from public.spacekoin_wallets as wallet
where wallet.balance_coins = 500
  and not exists (
    select 1
    from public.spacekoin_ledger as ledger
    where ledger.user_id = wallet.user_id
      and ledger.entry_type = 'welcome_credit'
  );

notify pgrst, 'reload schema';

commit;
