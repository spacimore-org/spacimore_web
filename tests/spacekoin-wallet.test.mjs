import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("SpaceKoin starting credits are recorded once for existing and new buyer/seller accounts", () => {
  const migration = read("supabase/migrations/20261222060000_spacekoin_welcome_wallet_credit.sql");

  assert.match(migration, /create table public\.spacekoin_wallets/);
  assert.match(migration, /create table public\.spacekoin_ledger/);
  assert.match(migration, /unique \(user_id, entry_type\)/);
  assert.match(migration, /values \(new\.id, 500\)/);
  assert.match(migration, /'welcome_credit', 500, 500/);
  assert.match(migration, /after insert on auth\.users/);
  assert.match(migration, /after update of raw_user_meta_data, raw_app_meta_data on auth\.users/);
  assert.match(migration, /account_role' in \('buyer', 'seller'\)/);
  assert.match(migration, /raw_app_meta_data ->> 'role' = 'admin'/);
  assert.match(migration, /from auth\.users as users[\s\S]*?account_role' in \('buyer', 'seller'\)[\s\S]*?on conflict \(user_id\) do nothing/);
});

test("SpaceKoin wallet balances are private and read-only to account holders", () => {
  const migration = read("supabase/migrations/20261222060000_spacekoin_welcome_wallet_credit.sql");
  const wallet = read("src/components/vendor-wallet-balances.tsx");

  assert.match(migration, /alter table public\.spacekoin_wallets enable row level security/);
  assert.match(migration, /alter table public\.spacekoin_ledger enable row level security/);
  assert.match(migration, /grant select on table public\.spacekoin_wallets to authenticated/);
  assert.match(migration, /grant select on table public\.spacekoin_ledger to authenticated/);
  assert.match(migration, /using \(\(select auth\.uid\(\)\) = user_id\)/);
  assert.match(wallet, /\.from\("spacekoin_wallets"\)/);
  assert.match(wallet, /\.eq\("user_id", auth\.user\.id\)/);
  assert.match(wallet, /<strong>\{spaceKoinBalance\} <span>coins<\/span><\/strong>/);
});
