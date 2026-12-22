import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

const migration = read("supabase/migrations/20261222010000_commission_rules_foundation.sql");
const deactivationMigration = read("supabase/migrations/20261222020000_commission_rule_active_deactivation.sql");
const latestCheckout = read("supabase/migrations/20261221005000_flexible_product_variants.sql");
const originalFinance = read("supabase/migrations/20261209100000_customer_order_requests_and_notifications.sql");

function functionBody(source, name, nextMarker) {
  const start = source.indexOf(`create or replace function public.${name}`);
  assert.notEqual(start, -1, `expected function ${name}`);
  const end = nextMarker ? source.indexOf(nextMarker, start) : source.indexOf("$$;", start) + 3;
  assert.notEqual(end, -1, `expected end of function ${name}`);
  return source.slice(start, end);
}

test("commission rules constrain scopes, rates, amounts, versions, and effective periods", () => {
  assert.match(migration, /scope_type in \('default', 'category', 'subcategory', 'vendor'\)/);
  assert.match(migration, /commission_bps between 0 and 10000/);
  assert.match(migration, /maximum_commission_kobo between minimum_commission_kobo and/);
  assert.match(migration, /scope_type = 'default' and scope_id is null/);
  assert.match(migration, /scope_type <> 'default' and scope_id is not null/);
  assert.match(migration, /effective_end_at > effective_start_at/);
  assert.match(migration, /version integer not null default 1 check \(version > 0\)/);
  assert.match(migration, /Initial 10% marketplace commission default seeded/);
  assert.match(migration, /'default',\s+null,\s+1000,\s+0,\s+null/);
});

test("scope validation and serialized overlap checks reject invalid rule records", () => {
  const guard = functionBody(migration, "guard_commission_rule_write");
  assert.match(guard, /category\.parent_id is null/);
  assert.match(guard, /category\.parent_id is not null/);
  assert.match(guard, /vendor\.user_id = new\.scope_id/);
  assert.match(guard, /pg_advisory_xact_lock/);
  assert.match(guard, /tstzrange\(rule\.effective_start_at, rule\.effective_end_at, '\[\)'/);
  assert.match(guard, /active commission rules for the same scope cannot overlap/);
  assert.match(guard, /commission rule versions must increase sequentially/);
  assert.match(guard, /commission rule terms are immutable; insert a new version/);
  assert.match(guard, /new\.effective_end_at <= transaction_timestamp\(\)/);
  assert.match(guard, /an inactive future commission rule cannot be reactivated/);
});

test("active rules can be deactivated without changing terms or version", () => {
  const guard = functionBody(deactivationMigration, "guard_commission_rule_write");
  const deactivate = functionBody(deactivationMigration, "admin_deactivate_commission_rule");
  assert.match(guard, /if new\.is_active = false then/);
  assert.match(guard, /old\.effective_end_at <= transaction_timestamp\(\)/);
  assert.match(guard, /new\.effective_end_at is distinct from old\.effective_end_at/);
  assert.match(guard, /commission rule terms are immutable; insert a new version/);
  assert.match(guard, /commission rule is already inactive/);
  assert.match(guard, /new\.version is distinct from old\.version/);
  assert.match(guard, /not authorized to manage commission rules/);
  assert.match(guard, /a commission rule change reason is required/);

  assert.match(deactivate, /security definer\s+set search_path = ''/);
  assert.match(deactivate, /admin_has_role\('super_admin'\)/);
  assert.match(deactivate, /nullif\(btrim\(p_change_reason\), ''\)/);
  assert.match(deactivate, /set_config\('app\.commission_change_reason', v_change_reason, true\)/);
  assert.match(deactivate, /set is_active = false\s+where id = p_rule_id\s+and is_active/);
  assert.match(deactivate, /commission rule not found or already inactive/);
  assert.match(deactivationMigration, /revoke all on function public\.admin_deactivate_commission_rule\(uuid, text\)\s+from public, anon, authenticated, service_role/);
  assert.match(deactivationMigration, /grant execute on function public\.admin_deactivate_commission_rule\(uuid, text\)\s+to authenticated/);
});

test("deactivation remains subject to scope validation and skips the rule in later resolution", () => {
  const guard = functionBody(deactivationMigration, "guard_commission_rule_write");
  const resolver = functionBody(migration, "resolve_marketplace_commission");
  assert.match(guard, /new\.scope_type = 'category' and not exists/);
  assert.match(guard, /new\.scope_type = 'subcategory' and not exists/);
  assert.match(guard, /new\.scope_type = 'vendor' and not exists/);
  assert.match(guard, /if new\.is_active and exists/);
  assert.match(resolver, /where rule\.is_active/);
  assert.match(resolver, /when 'vendor' then 1\s+when 'subcategory' then 2\s+when 'category' then 3\s+else 4/);
});

test("deactivation is audited as the same rule version and leaves historical order snapshots untouched", () => {
  const history = functionBody(migration, "record_commission_rule_history");
  assert.match(history, /v_operation := case when tg_op = 'INSERT' then 'created' else 'updated' end/);
  assert.match(history, /case when v_operation = 'updated' then old\.is_active else null end/);
  assert.match(history, /new\.is_active/);
  assert.match(history, /'version', new\.version/);
  assert.match(history, /v_change_reason/);

  assert.doesNotMatch(deactivationMigration, /update\s+public\.(?:orders|order_items)/i);
  assert.doesNotMatch(deactivationMigration, /commission_kobo\s*=/i);
  assert.doesNotMatch(deactivationMigration, /create or replace function public\.create_checkout_order/i);
});

test("history records immutable changes, actor, reason, effective periods and audit entries", () => {
  assert.match(migration, /create table public\.commission_rule_history/);
  assert.match(migration, /previous_values jsonb/);
  assert.match(migration, /new_values jsonb not null/);
  assert.match(migration, /previous_effective_start_at timestamptz/);
  assert.match(migration, /new_effective_start_at timestamptz not null/);
  assert.match(migration, /previous_is_active boolean/);
  assert.match(migration, /new_is_active boolean not null/);
  assert.match(migration, /change_reason text not null/);
  assert.match(migration, /commission.rule\.' \|\| v_operation/);
  assert.match(migration, /commission rule history is append-only/);
  assert.match(migration, /before update or delete on public\.commission_rule_history/);
});

test("protected rules and history deny direct client writes and rule changes require super admin", () => {
  assert.match(migration, /alter table public\.commission_rules enable row level security/);
  assert.match(migration, /alter table public\.commission_rule_history enable row level security/);
  assert.match(migration, /revoke all on table public\.commission_rules\s+from public, anon, authenticated, service_role/);
  assert.match(migration, /revoke all on table public\.commission_rule_history\s+from public, anon, authenticated, service_role/);
  assert.match(migration, /admin_has_role\('super_admin'\)/);
  assert.match(migration, /a commission rule change reason is required/);
  assert.match(migration, /app\.commission_change_reason/);
  assert.match(migration, /commission rules cannot start retroactively/);
  assert.match(migration, /an effective commission rule cannot be changed retroactively/);
});

test("resolver uses vendor, subcategory, category, then default priority and evaluation time", () => {
  const resolver = functionBody(migration, "resolve_marketplace_commission");
  assert.match(resolver, /product\.id = p_product_id\s+and product\.vendor_id = p_vendor_id/);
  assert.match(resolver, /rule\.effective_start_at <= p_evaluated_at/);
  assert.match(resolver, /p_evaluated_at < rule\.effective_end_at/);
  assert.match(resolver, /when 'vendor' then 1\s+when 'subcategory' then 2\s+when 'category' then 3\s+else 4/);
  assert.match(resolver, /rule\.scope_id = v_product\.subcategory_id/);
  assert.match(resolver, /rule\.scope_id = v_product\.category_id/);
  assert.match(resolver, /where rule\.is_active/);
});

test("resolver clamps commission, preserves floor rounding, and reports bound application", () => {
  const resolver = functionBody(migration, "resolve_marketplace_commission");
  assert.match(resolver, /floor\(\s*p_line_total_kobo::numeric \* v_commission_bps \/ 10000/);
  assert.match(resolver, /greatest\(\s*v_base_commission,\s*v_minimum_commission_kobo::numeric/);
  assert.match(resolver, /least\(v_after_minimum, v_maximum_commission_kobo::numeric\)/);
  assert.match(resolver, /least\(\s*v_after_maximum,\s*p_line_total_kobo::numeric/);
  assert.match(resolver, /'minimum_applied'/);
  assert.match(resolver, /'maximum_applied'/);
  assert.match(resolver, /'line_total_cap_applied'/);
  assert.match(resolver, /'vendor_subtotal_kobo', p_line_total_kobo - v_commission_kobo/);
  assert.match(resolver, /p_line_total_kobo < 0/);
  assert.match(resolver, /p_line_total_kobo > 9007199254740991/);
  assert.match(migration, /commission_bps between 0 and 10000/);
  assert.match(resolver, /p_line_total_kobo < 0/);
  assert.match(resolver, /v_commission_bps \/ 10000/);
  assert.match(resolver, /no commission rule is effective at the requested timestamp/);
});

test("calculator is read-only, role-gated, and legacy fallback is retained only when no rule resolves", () => {
  const calculator = functionBody(migration, "admin_calculate_marketplace_commission");
  const resolver = functionBody(migration, "resolve_marketplace_commission");
  assert.match(calculator, /admin_has_role\('super_admin', 'finance'\)/);
  assert.match(calculator, /return public\.resolve_marketplace_commission/);
  assert.match(migration, /revoke all on function public\.resolve_marketplace_commission\(uuid, uuid, bigint, timestamptz\)\s+from public, anon, authenticated, service_role/);
  assert.match(migration, /grant execute on function public\.admin_calculate_marketplace_commission\(uuid, uuid, bigint, timestamptz\)\s+to authenticated/);
  assert.match(resolver, /setting\.key = 'marketplace_commission_bps'/);
  assert.match(resolver, /v_commission_bps := 1000/);
  assert.doesNotMatch(resolver, /\.(?:insert|update|delete)\s+(?:into\s+)?public\.(?:orders|order_items)/i);
});

test("migration adds nullable snapshot metadata without touching historical rows or financial behavior", () => {
  assert.match(migration, /add column commission_rule_id uuid/);
  assert.match(migration, /add column commission_scope_type text/);
  assert.match(migration, /add column commission_bps integer/);
  assert.match(migration, /add column commission_rule_version integer/);
  assert.doesNotMatch(migration, /update\s+public\.order_items/i);
  assert.doesNotMatch(migration, /update\s+public\.orders/i);
  assert.doesNotMatch(migration, /create or replace function public\.create_checkout_order/i);
  assert.doesNotMatch(migration, /create or replace function public\.admin_get_(?:finance_overview|vendor_earnings)/i);
  assert.match(latestCheckout, /marketplace_commission_bps/);
  assert.match(latestCheckout, /v_commission := \(v_line_total \* v_commission_bps\) \/ 10000/);
  assert.match(latestCheckout, /vendor_subtotal_kobo, commission_kobo, selected_options/);
  assert.match(originalFinance, /commission_refund_kobo/);
  assert.match(originalFinance, /floor\(oi\.vendor_subtotal_kobo::numeric \* coalesce\(returned\.quantity, 0\) \/ oi\.quantity\)/);
});
