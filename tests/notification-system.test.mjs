import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const migration = readFileSync(
  new URL("../supabase/migrations/20261210000000_in_app_notifications.sql", import.meta.url),
  "utf8",
);
const webActions = readFileSync(new URL("../src/app/notifications/actions.ts", import.meta.url), "utf8");

test("notifications are recipient-scoped and clients can only update read state", () => {
  assert.match(migration, /using \(\(select auth\.uid\(\)\) = recipient_id\)/i);
  assert.match(migration, /with check \(\(select auth\.uid\(\)\) = recipient_id\)/i);
  assert.match(migration, /grant update \(read_at\) on public\.notifications to authenticated/i);
  assert.match(migration, /on conflict \(recipient_id, dedupe_key\) do nothing/i);
});

test("payment, shipment, vendor, product, and staff events create in-app notifications", () => {
  assert.match(migration, /after update of payment_status, stock_conflict on public\.orders/i);
  assert.match(migration, /'order_paid'/);
  assert.match(migration, /'vendor_new_order'/);
  assert.match(migration, /after insert on public\.shipment_events/i);
  assert.match(migration, /'shipment_update'/);
  assert.match(migration, /'vendor_status'/);
  assert.match(migration, /'product_status'/);
  assert.match(migration, /'staff_vendor_review'/);
  assert.match(migration, /'staff_product_review'/);
});

test("notification actions verify ownership and reject external destinations", () => {
  assert.match(webActions, /\.eq\("recipient_id", user\.id\)/);
  assert.match(webActions, /notification\.href\.startsWith\("\/"\)/);
  assert.match(webActions, /notification\.href\.startsWith\("\/\/"\)/);
});
