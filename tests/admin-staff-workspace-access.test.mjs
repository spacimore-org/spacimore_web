import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const migration = readFileSync(
  new URL("../supabase/migrations/20261219020000_admin_staff_workspace_access.sql", import.meta.url),
  "utf8",
);

test("staff assignment permits all supported staff roles and protects the last super admin", () => {
  const assignment = migration.match(/create or replace function public\.admin_assign_staff_role[\s\S]*?\n\$\$;/)?.[0];
  assert.ok(assignment);
  for (const role of [
    "super_admin",
    "operations",
    "finance",
    "vendor_manager",
    "catalog_manager",
    "customer_support",
    "moderator",
    "support",
  ]) {
    assert.ok(assignment.includes(`'${role}'`), `Assignment function is missing ${role}`);
  }
  assert.match(assignment, /cannot demote the last active super admin/);
});

test("database permissions grant only role-mapped workspaces and reserve staff access", () => {
  const accessFunction = migration.match(/create or replace function public\.admin_has_permission[\s\S]*?\n\$\$;/)?.[0];
  const permissionFunction = migration.match(/create or replace function public\.admin_get_permissions[\s\S]*?\n\$\$;/)?.[0];
  assert.ok(accessFunction);
  assert.ok(permissionFunction);

  for (const permission of [
    "staff.read",
    "staff.manage",
    "dashboard.ecommerce.read",
    "dashboard.artisans.read",
    "dashboard.storage.read",
    "dashboard.agents.read",
    "dashboard.spacekoin.read",
    "dashboard.rewards.read",
    "dashboard.communications.read",
    "dashboard.business.read",
    "dashboard.system_settings.read",
    "services.read",
  ]) {
    assert.ok(accessFunction.includes(`'${permission}'`), `Permission check is missing ${permission}`);
    assert.ok(permissionFunction.includes(`'${permission}'`), `Permission RPC is missing ${permission}`);
  }

  assert.match(accessFunction, /'staff\.read', 'staff\.manage'[\s\S]*?and role = 'super_admin' then true/);
  assert.match(accessFunction, /when p_permission = 'orders\.address\.read' then role = 'operations'/);
  assert.match(accessFunction, /when p_permission in \('finance\.read', 'vendor_earnings\.read', 'dashboard\.spacekoin\.read'\) then role = 'finance'/);
  assert.match(accessFunction, /when p_permission in \('vendors\.read', 'vendors\.review'\) then role in \('vendor_manager', 'moderator', 'support'\)/);
  assert.match(accessFunction, /when p_permission in \('products\.review', 'categories\.manage'\) then role in \('catalog_manager', 'moderator'\)/);
  assert.match(accessFunction, /when p_permission in \('dashboard\.rewards\.read', 'dashboard\.communications\.read'\) then role in \('customer_support', 'support'\)/);
  assert.match(accessFunction, /when p_permission = 'dashboard\.storage\.read' then role = 'operations'/);
  assert.match(accessFunction, /when p_permission in \('dashboard\.rewards\.read', 'dashboard\.communications\.read'\) then role in \('customer_support', 'support'\)/);
  assert.match(accessFunction, /when p_permission in \('dashboard\.agents\.read', 'dashboard\.business\.read', 'dashboard\.system_settings\.read'\) then false/);
});
