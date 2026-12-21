import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const source = readFileSync(new URL("../src/app/signup/vendor-success/page.tsx", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
}).outputText;

function setup({ user, profile = { seller_type: "business", verification_status: "pending" }, profileError = null }) {
  let queries = 0;
  const jsx = (type, props) => ({ type, props });
  const modules = {
    "react/jsx-runtime": { jsx, jsxs: jsx },
    "next/image": { default: "Image" },
    "next/link": { default: "Link" },
    "lucide-react": { ArrowRight: "ArrowRight", Check: "Check" },
    "next/navigation": { redirect: (url) => { throw new Error(`redirect:${url}`); } },
    "@supabase/supabase-js": { isAuthSessionMissingError: () => false },
    "@/lib/supabase/server": { createClient: async () => ({
      auth: { getUser: async () => ({ data: { user }, error: null }) },
      from: () => { queries++; return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: profile, error: profileError }) }) }) }; },
    }) },
    "@/components/auth-promo-panel": { AuthPromoPanel: "AuthPromoPanel" },
    "../../login/login.css": {},
    "./vendor-success.css": {},
  };
  const exports = {};
  vm.runInNewContext(compiled, { exports, require: (name) => {
    if (!(name in modules)) throw new Error(`Unexpected import: ${name}`);
    return modules[name];
  } });
  return { page: exports.default, queries: () => queries };
}

const verifiedBusiness = {
  id: "vendor", email_confirmed_at: "2026-01-01",
  user_metadata: { account_role: "seller", seller_type: "business", account_verified: true },
};

test("success requires a verified business vendor and a saved profile", async () => {
  for (const [user, profile, destination] of [
    [null, undefined, "/login"],
    [{ ...verifiedBusiness, user_metadata: { ...verifiedBusiness.user_metadata, account_verified: false } }, undefined, "/verify-account"],
    [{ ...verifiedBusiness, email_confirmed_at: null }, undefined, "/verify-account"],
    [{ ...verifiedBusiness, user_metadata: { ...verifiedBusiness.user_metadata, seller_type: "individual" } }, undefined, "/dashboard"],
    [verifiedBusiness, null, "/dashboard"],
  ]) {
    const { page } = setup({ user, profile });
    await assert.rejects(page(), (error) => error.message === `redirect:${destination}`);
  }
});

test("verified vendor success renders only after checking profile; database errors surface", async () => {
  const success = setup({ user: verifiedBusiness });
  const result = await success.page();
  assert.equal(result.type, "main");
  assert.equal(success.queries(), 1);
  const failure = setup({ user: verifiedBusiness, profileError: new Error("database unavailable") });
  await assert.rejects(failure.page(), /database unavailable/);
});
