import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const source = readFileSync(new URL("../src/app/signup/individual-success/page.tsx", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
}).outputText;

const verified = {
  id: "vendor", email_confirmed_at: "2026-01-01",
  user_metadata: { account_role: "seller", seller_type: "individual", account_verified: true },
};

function setup({ user = verified, authError = null, profile = { seller_type: "individual", store_name: "My Store" }, profileError = null } = {}) {
  const queries = [];
  const jsx = (type, props) => ({ type, props });
  const modules = {
    "react/jsx-runtime": { jsx, jsxs: jsx },
    "next/image": { default: "Image" },
    "next/link": { default: "Link" },
    "lucide-react": { ChevronLeft: "ChevronLeft", UserRound: "UserRound" },
    "next/navigation": { redirect: (url) => { throw new Error(`redirect:${url}`); } },
    "@supabase/supabase-js": { isAuthSessionMissingError: (error) => error?.message === "session missing" },
    "@/lib/supabase/server": { createClient: async () => ({
      auth: { getUser: async () => ({ data: { user }, error: authError }) },
      from: (table) => ({ select: (columns) => ({ eq: (field, value) => ({
        maybeSingle: async () => { queries.push({ table, columns, field, value }); return { data: profile, error: profileError }; },
      }) }) }),
    }) },
    "@/components/auth-promo-panel": { AuthPromoPanel: "AuthPromoPanel" },
    "../../login/login.css": {},
    "../vendor-success/vendor-success.css": {},
    "./individual-success.css": {},
  };
  const exports = {};
  vm.runInNewContext(compiled, { exports, require: (name) => {
    if (!(name in modules)) throw new Error(`Unexpected import: ${name}`);
    return modules[name];
  } });
  return { page: exports.default, queries };
}

function nodes(node) {
  if (!node || typeof node !== "object") return [];
  const children = node.props?.children;
  return [node, ...(Array.isArray(children) ? children.flatMap(nodes) : nodes(children))];
}

test("individual success requires a verified individual vendor", async () => {
  for (const [user, destination] of [
    [null, "/login"],
    [{ ...verified, user_metadata: { ...verified.user_metadata, account_role: "buyer" } }, "/dashboard"],
    [{ ...verified, user_metadata: { ...verified.user_metadata, seller_type: "business" } }, "/dashboard"],
    [{ ...verified, user_metadata: { ...verified.user_metadata, account_verified: false } }, "/verify-account"],
    [{ ...verified, email_confirmed_at: null }, "/verify-account"],
  ]) {
    const { page, queries } = setup({ user });
    await assert.rejects(page(), (error) => error.message === `redirect:${destination}`);
    assert.equal(queries.length, 0);
  }
  await assert.rejects(setup({ user: null, authError: new Error("session missing") }).page(), /redirect:\/login/);
  await assert.rejects(setup({ authError: new Error("auth unavailable") }).page(), /auth unavailable/);
});

test("individual success validates the saved profile and surfaces database errors", async () => {
  for (const profile of [null, { seller_type: "business" }, { seller_type: "individual", store_name: 42 }]) {
    await assert.rejects(setup({ profile }).page(), /invalid/);
  }
  await assert.rejects(setup({ profileError: new Error("database unavailable") }).page(), /database unavailable/);
});

test("individual success uses optional real store name and does not invent an active storefront", async () => {
  for (const [storeName, expected] of [[" My Store ", "My Store"], [null, "Your Store"]]) {
    const { page, queries } = setup({ profile: { seller_type: "individual", store_name: storeName } });
    const result = await page();
    assert.equal(queries.length, 1);
    assert.equal(queries[0].table, "vendor_profiles");
    assert.equal(queries[0].field, "user_id");
    assert.equal(queries[0].value, "vendor");
    const all = nodes(result);
    assert.ok(all.some((node) => node.type === "strong" && node.props.children === expected));
    assert.ok(all.some((node) => node.type === "Link" && node.props.href === "/vendor/dashboard" && node.props.children === "Go to Vendor Dashboard"));
    assert.ok(all.some((node) => node.type === "Link" && node.props.href === "/" && node.props.children === "Continue Shopping"));
    const text = JSON.stringify(result);
    assert.doesNotMatch(text, /Store Created|Active|Store ID|Storefronts are not available yet/);
  }
});
