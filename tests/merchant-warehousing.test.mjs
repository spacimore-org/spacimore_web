import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const migration = readFileSync(
  new URL("../supabase/migrations/20261216000000_merchant_warehousing_fulfilment.sql", import.meta.url),
  "utf8",
);
const hubAdminMigration = readFileSync(
  new URL("../supabase/migrations/20261216140000_admin_create_warehouse_hub.sql", import.meta.url),
  "utf8",
);

test("warehousing migration adds tiered inventory and inbound structures", () => {
  assert.match(migration, /create table if not exists public\.warehouse_hubs/);
  assert.match(migration, /create table if not exists public\.merchant_warehouse_inventory/);
  assert.match(migration, /create table if not exists public\.merchant_inbound_shipments/);
  assert.match(migration, /create table if not exists public\.merchant_inbound_items/);
  assert.match(migration, /create table if not exists public\.merchant_stock_transfers/);
  assert.match(migration, /create table if not exists public\.merchant_fulfilment_jobs/);
  assert.match(migration, /create table if not exists public\.merchant_stock_movements/);
});

test("premium inbound processing uses confirmed kobo pricing and verified weight", () => {
  assert.match(migration, /premium_inbound_processing_per_kg_kobo/);
  assert.match(migration, /198000/);
  assert.match(migration, /merchant_preview_inbound_processing_charge/);
  assert.match(migration, /v_amount := round\(p_verified_weight_kg \* v_rate\)/);
  assert.match(migration, /verified_weight_kg is null/);
  assert.match(migration, /currency = 'NGN'/);
});

test("merchant warehouse access is tier-gated and ownership isolated", () => {
  assert.match(migration, /merchant_get_active_tier/);
  assert.match(migration, /SFS Premium Merchant tier required/);
  assert.match(migration, /v_tier not in \('active', 'full', 'premium'\)/);
  assert.match(migration, /vendor_id = \(select auth\.uid\(\)\)/);
  assert.match(migration, /or public\.admin_has_permission\('warehousing\.read'\)/);
});

test("admin warehouse processing is permission guarded and auditable", () => {
  assert.match(migration, /admin_receive_merchant_inbound/);
  assert.match(migration, /admin_update_merchant_inbound_item/);
  assert.match(migration, /admin_allocate_merchant_inbound_item/);
  assert.match(migration, /admin_update_merchant_fulfilment_status/);
  assert.match(migration, /admin_create_merchant_stock_transfer/);
  assert.match(migration, /admin_receive_merchant_stock_transfer/);
  assert.match(migration, /admin_has_permission\('warehousing\.manage'\)/);
  assert.match(migration, /merchant_stock_movements/);
  assert.match(migration, /merchant_inbound_events/);
  assert.match(migration, /'orders\.requests\.review', 'orders\.returns\.receive', 'orders\.refunds\.record'/);
});

test("warehouse hub creation validates input, checks permissions, and is audited", () => {
  assert.match(hubAdminMigration, /admin_has_permission\('warehousing\.manage'\)/);
  assert.match(hubAdminMigration, /invalid warehouse hub details/);
  assert.match(hubAdminMigration, /insert into public\.admin_audit_log/);
});
