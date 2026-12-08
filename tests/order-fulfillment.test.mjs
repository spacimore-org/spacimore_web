import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const checkoutMigration = readFileSync(
  new URL("../supabase/migrations/20261208110000_checkout_delivery_and_customer_tracking.sql", import.meta.url),
  "utf8",
);
const fulfillmentMigration = readFileSync(
  new URL("../supabase/migrations/20261208120000_operations_fulfillment_workflow.sql", import.meta.url),
  "utf8",
);

test("checkout quotes the configured flat fee and includes it in the server-calculated Paystack total", () => {
  const createOrder = checkoutMigration.slice(
    checkoutMigration.indexOf("create or replace function public.create_checkout_order"),
    checkoutMigration.indexOf("create or replace function public.get_customer_order_tracking"),
  );
  const cartPage = readFileSync(new URL("../src/app/mp/cart/page.tsx", import.meta.url), "utf8");

  assert.match(checkoutMigration, /'flat_delivery_fee_kobo', '250000'/);
  assert.match(createOrder, /delivery_fee_kobo = v_delivery_fee/);
  assert.match(createOrder, /total_kobo = v_subtotal \+ v_delivery_fee/);
  assert.match(checkoutMigration, /grant execute on function public\.get_checkout_delivery_fee_kobo\(\) to anon, authenticated/);
  assert.match(cartPage, /rpc\("get_checkout_delivery_fee_kobo"\)/);
  assert.match(cartPage, /Flat delivery fee/);
  assert.match(cartPage, /deliveryFeeKobo === null/);
});

test("cart items remain visible when delivery pricing cannot be confirmed", () => {
  const cartPage = readFileSync(new URL("../src/app/mp/cart/page.tsx", import.meta.url), "utf8");
  const renderItems = cartPage.indexOf("setItems(cart.map");
  const feeFailure = cartPage.indexOf("if (feeResult.error");

  assert.ok(renderItems >= 0 && renderItems < feeFailure);
  assert.match(cartPage, /deliveryFeeKobo === null \? "Not confirmed"/);
  assert.match(cartPage, /disabled=\{checkoutPending \|\| loading \|\| deliveryFeeKobo === null/);
});

test("customer tracking RPC returns only the authenticated buyer's order and omits internal event notes", () => {
  const customerTracking = checkoutMigration.slice(
    checkoutMigration.indexOf("create or replace function public.get_customer_order_tracking"),
    checkoutMigration.indexOf("revoke all on function public.get_checkout_delivery_fee_kobo"),
  );

  assert.match(customerTracking, /if auth\.uid\(\) is null/);
  assert.match(customerTracking, /o\.buyer_id = auth\.uid\(\)/);
  assert.match(customerTracking, /'events', coalesce/);
  assert.match(customerTracking, /'status', se\.status/);
  assert.doesNotMatch(customerTracking, /se\.description/);
  assert.match(checkoutMigration, /grant execute on function public\.get_customer_order_tracking\(uuid\) to authenticated/);
});

test("operations shipment updates are permission-guarded and synchronize order progress", () => {
  const updateStatus = fulfillmentMigration.slice(
    fulfillmentMigration.indexOf("create or replace function public.admin_update_shipment_status"),
    fulfillmentMigration.indexOf("create or replace function public.admin_update_shipment_tracking"),
  );
  const updateTracking = fulfillmentMigration.slice(
    fulfillmentMigration.indexOf("create or replace function public.admin_update_shipment_tracking"),
    fulfillmentMigration.indexOf("revoke all on function public.admin_list_orders_needing_fulfillment"),
  );

  assert.match(updateStatus, /admin_has_permission\('shipments\.manage'\)/);
  assert.match(updateStatus, /set status = 'shipped'/);
  assert.match(updateStatus, /set status = 'delivered'/);
  assert.match(updateStatus, /status <> 'delivered'/);
  assert.match(updateTracking, /admin_has_permission\('shipments\.manage'\)/);
  assert.match(updateTracking, /tracking_url !~\* '\^https:\/\//);
  assert.match(fulfillmentMigration, /create or replace function public\.mark_order_processing_after_shipment/);
  assert.match(fulfillmentMigration, /create or replace function public\.admin_update_shipment_eta/);
});
