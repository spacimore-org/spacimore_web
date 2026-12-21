import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import vendorProductCategories from "./vendor-product-categories-helper.mjs";
import signupPassword from "./signup-password-helper.mjs";

const source = readFileSync(new URL("../src/app/actions.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

function setup() {
  const cookies = new Map();
  const calls = [];
  const client = {
    auth: {
      async signUp(params) {
        calls.push(["signUp", params]);
        return { data: { user: { id: "vendor-id" }, session: null }, error: null };
      },
    },
  };
  const admin = {
    from(table) {
      return {
        async insert(profile) {
          calls.push(["insert", table, profile]);
          return { error: null };
        },
      };
    },
  };
  const modules = {
    "node:crypto": { randomUUID: () => "random-password" },
    "@supabase/supabase-js": { isAuthSessionMissingError: () => false },
    "next/cache": { revalidatePath() {} },
    "next/headers": {
      cookies: async () => ({
        get: (name) => cookies.has(name) ? { value: cookies.get(name) } : undefined,
        set: (name, value) => cookies.set(name, value),
        delete: (name) => cookies.delete(name),
      }),
    },
    "next/navigation": { redirect: (url) => { throw new Error(`redirect:${url}`); } },
    "@/lib/supabase/admin": { createAdminClient: () => admin },
    "@/lib/supabase/server": { createClient: async () => client },
    "@/lib/supabase/env": { getSiteUrl: () => "https://example.test" },
    "@/lib/supabase/session-cookies": { sessionOnlyCookie: "auth_session_only" },
    "@/lib/reset-password": {},
    "@/lib/vendor-product-categories": vendorProductCategories,
    "@/lib/vendor-payout": {},
    "@/lib/payments/paystack": {
      PaystackApiError: class PaystackApiError extends Error {},
      resolvePaystackAccount: async () => { throw new Error("Paystack must not be used during account creation"); },
    },
    "@/lib/signup-password": signupPassword,
    "@/lib/signup-phone-otp": {},
  };
  const exports = {};
  vm.runInNewContext(compiled, {
    exports,
    require(name) {
      if (!(name in modules)) throw new Error(`Unexpected import: ${name}`);
      return modules[name];
    },
    process: { env: {} },
    FormData,
    File,
    URL,
    Date,
  });
  return { action: exports.startVendorAccountAction, calls, cookies };
}

function signupForm(sellerType) {
  const form = new FormData();
  form.set("sellerType", sellerType);
  form.set("firstName", "Taylor");
  form.set("lastName", "Vendor");
  form.set("email", "taylor@example.test");
  form.set("phone", "08012345678");
  form.set("dateOfBirth", "1990-01-01");
  form.set("gender", "prefer_not_to_say");
  form.set("nin", "12345678901");
  return form;
}

test("individual and business signup create draft profiles and request email verification without payout lookup", async () => {
  for (const sellerType of ["individual", "business"]) {
    const { action, calls, cookies } = setup();
    await assert.rejects(action({}, signupForm(sellerType)), /redirect:\/verify-account/);

    const [signUp, profileInsert] = calls;
    assert.equal(signUp[0], "signUp");
    assert.equal(signUp[1].email, "taylor@example.test");
    assert.equal(signUp[1].options.data.seller_type, sellerType);
    assert.equal(profileInsert[1], "vendor_profiles");
    assert.equal(profileInsert[2].onboarding_status, "draft");
    assert.equal(profileInsert[2].verification_status, "pending");
    assert.equal(profileInsert[2].legal_full_name, "Taylor Vendor");
    assert.equal("nin" in profileInsert[2], false);
    assert.equal(cookies.get("pending_email_verification"), "taylor@example.test");
    assert.equal(cookies.get("pending_vendor_signup"), sellerType);
    assert.equal(calls.some(([name]) => name === "paystackLookup"), false);
  }
});

test("account creation rejects invalid personal details before creating an auth user", async () => {
  const { action, calls } = setup();
  const form = signupForm("individual");
  form.set("phone", "123");
  assert.match((await action({}, form)).error, /11-digit phone/);
  assert.equal(calls.length, 0);
});
