import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

const contracts = read("supabase/migrations/20261222070000_commission_admin_contracts.sql");
const reports = read("supabase/migrations/20261222080000_commission_reporting.sql");
const foundation = read("supabase/migrations/20261222010000_commission_rules_foundation.sql");
const checkout = read("supabase/migrations/20261221005000_flexible_product_variants.sql");
const finance = read("supabase/migrations/20261209100000_customer_order_requests_and_notifications.sql");

function functionBody(source, name) {
  const start = source.indexOf(`create or replace function public.${name}`);
  assert.notEqual(start, -1, `expected function ${name}`);
  const end = source.indexOf("$$;", start);
  assert.notEqual(end, -1, `expected end of function ${name}`);
  return source.slice(start, end + 3);
}

test("commission permissions keep management super-admin-only and reads finance-scoped", () => {
  const hasPermission = functionBody(contracts, "admin_has_permission");
  const permissionList = functionBody(contracts, "admin_get_permissions");

  assert.match(hasPermission, /'commission_rules\.manage'.*role = 'super_admin'/s);
  assert.match(hasPermission, /'commission_rules\.read', 'commission_reports\.read'.*then role = 'finance'/s);
  assert.match(permissionList, /'commission_rules\.read'/);
  assert.match(permissionList, /'commission_rules\.manage'/);
  assert.match(permissionList, /'commission_reports\.read'/);
});

test("rule listing is permission-gated, paginated, searchable, filterable, and safely named", () => {
  const listing = functionBody(contracts, "admin_list_commission_rules");

  assert.match(listing, /admin_has_permission\('commission_rules\.read'\)/);
  assert.match(listing, /p_page_size > 100/);
  assert.match(listing, /p_scope_type not in \('default', 'category', 'subcategory', 'vendor'\)/);
  assert.match(listing, /rule\.is_active = p_is_active/);
  assert.match(listing, /rule\.effective_start_at <= p_effective_at/);
  assert.match(listing, /rule\.effective_end_at is null or p_effective_at < rule\.effective_end_at/);
  assert.match(listing, /p_search/);
  assert.match(listing, /p_sort_by is null or p_sort_by not in/);
  assert.match(listing, /'scope_display_name'/);
  assert.match(listing, /vendor\.store_name/);
  assert.match(listing, /vendor\.business_name/);
  assert.doesNotMatch(listing, /vendor\.(?:email|phone|address|bank)/i);
  assert.match(listing, /'total_count'/);
  assert.match(listing, /'total_pages'/);
  assert.match(listing, /'rules'/);
});

test("rule creation validates inputs, authorizes server-side, serializes versions, and avoids historical checkout writes", () => {
  const create = functionBody(contracts, "admin_create_commission_rule");

  assert.match(create, /admin_has_permission\('commission_rules\.manage'\)/);
  assert.match(create, /p_commission_bps not between 0 and 10000/);
  assert.match(create, /p_maximum_commission_kobo < p_minimum_commission_kobo/);
  assert.match(create, /p_effective_start_at <= transaction_timestamp\(\)/);
  assert.match(create, /a commission rule change reason is required/);
  assert.match(create, /pg_advisory_xact_lock/);
  assert.match(create, /active commission rules for the same scope cannot overlap/);
  assert.match(create, /set effective_end_at = p_effective_start_at/);
  assert.match(create, /max\(rule\.version\), 0\) \+ 1/);
  assert.match(create, /set_config\('app\.commission_change_reason', v_change_reason, true\)/);
  assert.match(create, /returning \* into v_rule/);
  assert.doesNotMatch(create, /update\s+public\.(?:orders|order_items)/i);
  assert.doesNotMatch(create, /create or replace function public\.create_checkout_order/i);
  assert.doesNotMatch(checkout, /admin_create_commission_rule/);
});

test("authenticated deactivation and history reading retain authorization and immutable event data", () => {
  const deactivate = functionBody(contracts, "admin_deactivate_commission_rule");
  const history = functionBody(contracts, "admin_list_commission_rule_history");

  assert.match(deactivate, /admin_has_permission\('commission_rules\.manage'\)/);
  assert.match(deactivate, /pg_advisory_xact_lock/);
  assert.match(deactivate, /set is_active = false/);
  assert.match(deactivate, /commission rule not found or already inactive/);
  assert.match(history, /admin_has_permission\('commission_rules\.read'\)/);
  assert.match(history, /history\.previous_values/);
  assert.match(history, /history\.new_values/);
  assert.match(history, /history\.previous_is_active/);
  assert.match(history, /history\.new_is_active/);
  assert.match(history, /history\.actor_id/);
  assert.match(history, /history\.change_reason/);
  assert.match(history, /version end desc nulls last/);
  assert.match(history, /p_rule_id is null or history\.rule_id = p_rule_id/);
  assert.match(contracts, /revoke all on function public\.admin_list_commission_rule_history\(uuid, integer, integer\)\s+from public, anon, authenticated, service_role/i);
  assert.match(contracts, /grant execute on function public\.admin_list_commission_rule_history\(uuid, integer, integer\)\s+to authenticated/i);
  assert.match(foundation, /before update or delete on public\.commission_rule_history/);
});

test("reporting uses stored commission snapshots and existing completed-return deductions", () => {
  const report = functionBody(reports, "admin_get_commission_reports");

  assert.match(report, /admin_has_permission\('commission_reports\.read'\)/);
  assert.match(report, /order_item\.commission_kobo::numeric as gross_commission_kobo/);
  assert.match(report, /request\.request_type = 'return'/);
  assert.match(report, /request\.status = 'completed'/);
  assert.match(report, /orders\.payment_status in \('paid', 'partially_refunded'\)/);
  assert.match(report, /least\(\s*order_item\.commission_kobo::numeric/);
  assert.match(report, /pg_catalog\.floor\(\s*order_item\.vendor_subtotal_kobo::numeric/);
  assert.match(report, /'gross_commission_kobo'/);
  assert.match(report, /'refunded_commission_kobo'/);
  assert.match(report, /'net_commission_kobo'/);
  assert.match(report, /'by_category'/);
  assert.match(report, /'by_subcategory'/);
  assert.match(report, /'by_vendor'/);
  assert.match(report, /'by_rule_scope'/);
  assert.match(report, /not is_platform_store/);
  assert.match(report, /Current product category assignments/);
  assert.doesNotMatch(report, /commission_bps\s*\/\s*10000/i);
  assert.doesNotMatch(report, /update\s+public\.(?:orders|order_items)/i);
  assert.match(finance, /floor\(oi\.vendor_subtotal_kobo::numeric \* coalesce\(returned\.quantity, 0\) \/ oi\.quantity\)/);
});

test("all new RPCs use a constrained definer context and expose execution only to authenticated users", () => {
  const rpcNames = [
    "admin_list_commission_rules",
    "admin_create_commission_rule",
    "admin_deactivate_commission_rule",
    "admin_list_commission_rule_history",
  ];

  for (const name of rpcNames) {
    const body = functionBody(contracts, name);
    assert.match(body, /security definer\s+set search_path = ''/i, `${name} must use a safe definer context`);
    assert.match(contracts, new RegExp(`revoke all on function public\\.${name}\\(`, "i"));
    assert.match(contracts, new RegExp(`grant execute on function public\\.${name}\\([^;]+\\)\\s+to authenticated`, "i"));
  }

  const report = functionBody(reports, "admin_get_commission_reports");
  assert.match(report, /security definer\s+set search_path = ''/i);
  assert.match(reports, /revoke all on function public\.admin_get_commission_reports\(date, date, text, uuid\)\s+from public, anon, authenticated, service_role/i);
  assert.match(reports, /grant execute on function public\.admin_get_commission_reports\(date, date, text, uuid\)\s+to authenticated/i);
});

test("new contracts do not change checkout or historical order snapshots", () => {
  assert.doesNotMatch(contracts, /create or replace function public\.create_checkout_order/i);
  assert.doesNotMatch(reports, /create or replace function public\.create_checkout_order/i);
  assert.doesNotMatch(contracts, /update\s+public\.(?:orders|order_items)/i);
  assert.doesNotMatch(reports, /update\s+public\.(?:orders|order_items)/i);
  assert.match(checkout, /marketplace_commission_bps/);
  assert.match(checkout, /v_commission := \(v_line_total \* v_commission_bps\) \/ 10000/);
});
