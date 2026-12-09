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
  const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");

  assert.match(checkoutMigration, /'flat_delivery_fee_kobo', '250000'/);
  assert.match(createOrder, /delivery_fee_kobo = v_delivery_fee/);
  assert.match(createOrder, /total_kobo = v_subtotal \+ v_delivery_fee/);
  assert.match(checkoutMigration, /grant execute on function public\.get_checkout_delivery_fee_kobo\(\) to anon, authenticated/);
  assert.match(cartPage, /rpc\("get_checkout_delivery_fee_kobo"\)/);
  assert.match(cartPage, /Unable to load checkout delivery pricing/);
  assert.match(cartPage, /feeResult\.data === null/);
  assert.match(cartPage, /Flat delivery fee/);
  assert.match(cartPage, /deliveryFeeKobo === null/);
  assert.match(readme, /20261208110000_checkout_delivery_and_customer_tracking\.sql/);
});

test("cart items remain visible when delivery pricing cannot be confirmed", () => {
  const cartPage = readFileSync(new URL("../src/app/mp/cart/page.tsx", import.meta.url), "utf8");
  const renderItems = cartPage.indexOf("setItems(cart.map");
  const feeFailure = cartPage.indexOf("if (feeResult.error");

  assert.ok(renderItems >= 0 && renderItems < feeFailure);
  assert.match(cartPage, /deliveryFeeKobo === null \? "Not confirmed"/);
  assert.match(cartPage, /disabled=\{checkoutPending \|\| loading \|\| deliveryFeeKobo === null/);
});

test("checkout phone input accepts exactly 11 digits and guides delivery address entry", () => {
  const cartPage = readFileSync(new URL("../src/app/mp/cart/page.tsx", import.meta.url), "utf8");
  const checkoutAction = readFileSync(new URL("../src/app/mp/cart/actions.ts", import.meta.url), "utf8");

  assert.match(cartPage, /inputMode="numeric"/);
  assert.match(cartPage, /maxLength=\{11\}/);
  assert.match(cartPage, /minLength=\{11\}/);
  assert.match(cartPage, /pattern="\[0-9\]\{11\}"/);
  assert.match(cartPage, /placeholder="08122025500"/);
  assert.match(cartPage, /value\.replace\(\/\\D\/g, ""\)\.slice\(0, 11\)/);
  assert.match(checkoutAction, /readText\(formData, "phone", 24\)/);
  assert.match(checkoutAction, /!\/\^\[0-9\]\{11\}\$\/\.test\(phone\)/);
  assert.match(cartPage, /placeholder="House number and street"/);
  assert.match(cartPage, /placeholder="Apartment, suite, or landmark"/);
  assert.match(cartPage, /placeholder="e\.g\. Lagos"/);
});

test("unauthenticated checkout offers sign-in or keeps the saved cart for later", () => {
  const cartPage = readFileSync(new URL("../src/app/mp/cart/page.tsx", import.meta.url), "utf8");
  const checkoutAction = readFileSync(new URL("../src/app/mp/cart/actions.ts", import.meta.url), "utf8");
  const cartStorage = readFileSync(new URL("../src/lib/cart.ts", import.meta.url), "utf8");
  const signInPrompt = cartPage.slice(cartPage.indexOf("{showSignInPrompt &&"), cartPage.indexOf("</main>"));
  const signedInChecks = checkoutAction.slice(
    checkoutAction.indexOf('if (user.user_metadata.account_role'),
    checkoutAction.indexOf("const fullName"),
  );

  assert.match(checkoutAction, /errorCode: "authentication_required"/);
  assert.match(checkoutAction, /if \(!user\)/);
  assert.match(checkoutAction, /if \(user\.user_metadata\.account_role !== "buyer"\)/);
  assert.match(checkoutAction, /if \(user\.user_metadata\.account_verified !== true \|\| !user\.email_confirmed_at\)/);
  assert.doesNotMatch(signedInChecks, /errorCode/);
  assert.match(cartPage, /checkoutState\.errorCode === "authentication_required"/);
  assert.match(cartPage, /onAuthStateChange/);
  assert.match(signInPrompt, /href="\/login"/);
  assert.match(signInPrompt, /Continue later/);
  assert.doesNotMatch(signInPrompt, /removeFromCart/);
  assert.match(cartStorage, /localStorage\.setItem\(cartKey/);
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

test("customer order history separates payment from fulfillment status and exposes carrier tracking", () => {
  const customerAccount = readFileSync(new URL("../src/lib/customer-account.ts", import.meta.url), "utf8");
  const ordersPage = readFileSync(new URL("../src/app/dashboard/account/orders/page.tsx", import.meta.url), "utf8");
  const overviewPage = readFileSync(new URL("../src/app/dashboard/account/overview/page.tsx", import.meta.url), "utf8");
  const orderDetail = readFileSync(new URL("../src/app/dashboard/account/orders/[id]/page.tsx", import.meta.url), "utf8");

  assert.match(customerAccount, /select\("id, status, payment_status, total_kobo/);
  for (const page of [ordersPage, overviewPage]) {
    assert.match(page, /Order: \{formatStatus\(order\.status\)\}/);
    assert.match(page, /Payment: \{formatStatus\(order\.payment_status\)\}/);
  }
  assert.match(orderDetail, /shipment\.carrier_tracking_number \|\| shipment\.tracking_url/);
  assert.match(orderDetail, /"Track shipment"/);
});
