import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const source = readFileSync(new URL("../src/app/vendor/onboarding/page.tsx", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
}).outputText;

const verifiedVendor = {
  id: "vendor-id",
  email_confirmed_at: "2026-01-01",
  user_metadata: { account_role: "seller", account_verified: true },
};

function setup({
  user = verifiedVendor,
  profile = { seller_type: "individual", onboarding_status: "draft", verification_status: "pending" },
  payout = null,
  profileError = null,
  payoutError = null,
} = {}) {
  const queries = [];
  const jsx = (type, props) => ({ type, props });
  const client = {
    auth: { getUser: async () => ({ data: { user }, error: null }) },
    from(table) {
      let columns;
      return {
        select(value) {
          columns = value;
          return this;
        },
        eq(field, value) {
          return {
            maybeSingle: async () => {
              queries.push({ table, columns, field, value });
              return table === "vendor_profiles"
                ? { data: profile, error: profileError }
                : { data: payout, error: payoutError };
            },
          };
        },
      };
    },
  };
  const modules = {
    "react/jsx-runtime": { jsx, jsxs: jsx },
    "next/navigation": { redirect: (url) => { throw new Error(`redirect:${url}`); } },
    "next/server": { connection: async () => {} },
    "@supabase/supabase-js": { isAuthSessionMissingError: () => false },
    "@/components/vendor-onboarding-wizard": { VendorOnboardingWizard: "Wizard" },
    "@/lib/supabase/server": { createClient: async () => client },
  };
  const exports = {};
  vm.runInNewContext(compiled, {
    exports,
    require(name) {
      if (!(name in modules)) throw new Error(`Unexpected import: ${name}`);
      return modules[name];
    },
  });
  return { page: exports.default, queries };
}

test("onboarding page requires an authenticated, verified seller", async () => {
  for (const [user, destination] of [
    [null, "/login"],
    [{ ...verifiedVendor, user_metadata: { ...verifiedVendor.user_metadata, account_role: "buyer" } }, "/dashboard"],
    [{ ...verifiedVendor, email_confirmed_at: null }, "/verify-account"],
  ]) {
    const { page, queries } = setup({ user });
    await assert.rejects(page(), new RegExp(`redirect:${destination.replaceAll("/", "\\/")}`));
    assert.equal(queries.length, 0);
  }
});

test("onboarding page loads the saved draft and payout details", async () => {
  const profile = { seller_type: "business", onboarding_status: "draft", verification_status: "pending" };
  const payout = { bank_name: "Test Bank", bank_code: "001", account_number: "0123456789", account_name: "Test Vendor" };
  const { page, queries } = setup({ profile, payout });
  const result = await page();
  assert.equal(result.type, "Wizard");
  assert.equal(result.props.profile, profile);
  assert.equal(result.props.payout, payout);
  assert.deepEqual(queries.map(({ table }) => table), ["vendor_profiles", "vendor_payout_details"]);
});

test("submitted applications redirect to the dashboard and database errors surface", async () => {
  const submitted = setup({
    profile: { seller_type: "individual", onboarding_status: "submitted", verification_status: "pending" },
  });
  await assert.rejects(submitted.page(), /redirect:\/vendor\/dashboard/);

  const failed = setup({ profileError: new Error("database unavailable") });
  await assert.rejects(failed.page(), /database unavailable/);
});
