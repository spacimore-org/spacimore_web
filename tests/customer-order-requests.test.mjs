import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("customer requests are ownership-checked and enforce cancellation and return windows", () => {
  const migration = read("supabase/migrations/20261209100000_customer_order_requests_and_notifications.sql");
  const createRequest = migration.slice(
    migration.indexOf("create or replace function public.customer_create_order_request"),
    migration.indexOf("create or replace function public.get_customer_order_tracking"),
  );

  assert.match(createRequest, /buyer_id = auth\.uid\(\)/);
  assert.match(createRequest, /for update/);
  assert.match(createRequest, /status in \('picked_up', 'in_transit', 'delivered', 'returned'\)/);
  assert.match(createRequest, /v_delivered_at \+ interval '7 days'/);
  assert.match(createRequest, /ri\.order_item_id = v_item_id/);
  assert.match(createRequest, /v_already_requested \+ v_quantity > v_order_item\.quantity/);
  assert.match(createRequest, /v_order\.total_kobo/);
  assert.match(createRequest, /v_order_item\.unit_price_kobo \* v_quantity/);
  assert.doesNotMatch(createRequest.slice(createRequest.indexOf("else\n    if jsonb_array_length(p_items)"), createRequest.indexOf("insert into public.customer_order_requests")), /delivery_fee_kobo/);
});

test("staff actions separate approval, returned-item receipt, and recorded manual refunds", () => {
  const migration = read("supabase/migrations/20261209100000_customer_order_requests_and_notifications.sql");
  const adminUpdate = migration.slice(
    migration.indexOf("create or replace function public.admin_update_customer_order_request"),
    migration.indexOf("create or replace function public.claim_customer_notification_batch"),
  );

  assert.match(adminUpdate, /admin_has_permission\('orders\.read'\)/);
  assert.match(adminUpdate, /p_action = 'approve'/);
  assert.match(adminUpdate, /p_action = 'items_received'/);
  assert.match(adminUpdate, /'refund_recorded'/);
  assert.match(adminUpdate, /refund_reference = v_refund_reference/);
  assert.match(adminUpdate, /stock_quantity = p\.stock_quantity \+ returned\.quantity/);
  assert.match(adminUpdate, /payment_status = 'refunded'/);
  assert.match(adminUpdate, /'partially_refunded'/);
});

test("finance and vendor reports deduct completed return refunds", () => {
  const migration = read("supabase/migrations/20261209100000_customer_order_requests_and_notifications.sql");
  const financeOverview = migration.slice(
    migration.indexOf("create or replace function public.admin_get_finance_overview"),
    migration.indexOf("create or replace function public.admin_get_vendor_earnings"),
  );
  const vendorEarnings = migration.slice(
    migration.indexOf("create or replace function public.admin_get_vendor_earnings"),
    migration.indexOf("revoke all on function public.queue_customer_notification"),
  );

  assert.match(financeOverview, /payment_status in \('paid', 'partially_refunded'\)/);
  assert.match(financeOverview, /r\.status = 'completed'/);
  assert.match(financeOverview, /unit_price_kobo::numeric \* returned\.quantity/);
  assert.match(financeOverview, /commission_refund_kobo/);
  assert.match(financeOverview, /not v\.is_platform_store/);
  assert.match(vendorEarnings, /payment_status in \('paid', 'partially_refunded'\)/);
  assert.match(vendorEarnings, /floor\(oi\.vendor_subtotal_kobo::numeric/);
  assert.match(vendorEarnings, /not v\.is_platform_store/);
});

test("order and shipment changes enqueue private customer emails for service-role delivery", () => {
  const migration = read("supabase/migrations/20261209100000_customer_order_requests_and_notifications.sql");
  const notifications = read("src/lib/customer-notifications.ts");
  const route = read("src/app/api/customer-notifications/dispatch/route.ts");

  assert.match(migration, /create table public\.customer_notification_outbox/);
  assert.match(migration, /after update of payment_status, status on public\.orders/);
  assert.match(migration, /after insert on public\.shipment_events/);
  assert.match(migration, /guard_shipment_status_after_order_cancellation/);
  assert.match(migration, /claim_customer_notification_batch/);
  assert.match(migration, /grant execute on function public\.claim_customer_notification_batch\(integer\) to service_role/);
  assert.match(notifications, /RESEND_API_KEY/);
  assert.match(notifications, /CUSTOMER_NOTIFICATION_FROM/);
  assert.match(notifications, /Idempotency-Key/);
  assert.match(route, /authorization/);
  assert.match(route, /CUSTOMER_NOTIFICATION_DISPATCH_TOKEN/);
});

test("customer order page submits specific item quantities and exposes request status", () => {
  const page = read("src/app/dashboard/account/orders/[id]/page.tsx");
  const action = read("src/app/dashboard/account/orders/[id]/actions.ts");

  assert.match(page, /name="return_item_id"/);
  assert.match(page, /return_quantity_\$\{itemId\}/);
  assert.match(page, /name="request_type" type="hidden" value="cancellation"/);
  assert.match(page, /within 7 days of delivery/);
  assert.match(page, /Original delivery fees are not refunded/);
  assert.match(page, /\["paid", "partially_refunded"\]\.includes\(order\.payment_status\)/);
  assert.match(action, /getCustomerAccount\(\)/);
  assert.match(action, /customer_create_order_request/);
  assert.match(action, /p_items: items/);
});
