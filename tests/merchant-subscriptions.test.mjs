import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const root = new URL("../", import.meta.url);
const require = createRequire(import.meta.url);
const readSource = (path) => readFileSync(new URL(path, root), "utf8");

function loadMerchantPlanCatalog() {
  const source = readSource("src/lib/merchant-plans.ts");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  vm.runInNewContext(compiled, { exports, Object });
  return exports;
}

function loadMerchantPaymentConfiguration(environment) {
  const source = readSource("src/lib/payments/merchant-subscriptions.ts");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  const catalog = loadMerchantPlanCatalog();
  class MockPaystackApiError extends Error {
    constructor(message, definitive, configurationError = false) {
      super(message);
      this.definitive = definitive;
      this.configurationError = configurationError;
    }
  }
  vm.runInNewContext(compiled, {
    exports,
    require: (name) => {
      if (name === "server-only") return {};
      if (name === "@/lib/merchant-plans") return catalog;
      if (name === "@/lib/payments/paystack") return { PaystackApiError: MockPaystackApiError };
      throw new Error(`Unexpected module: ${name}`);
    },
    process: { env: environment },
  });
  return exports;
}

function loadPaystackProvider(environment, fetchImplementation) {
  const source = readSource("src/lib/payments/paystack.ts");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  vm.runInNewContext(compiled, {
    exports,
    require: (name) => {
      if (name === "server-only") return {};
      if (name === "node:crypto") return require("node:crypto");
      if (name === "@/lib/supabase/env") return { getSiteUrl: () => "https://spacimore.example" };
      throw new Error(`Unexpected module: ${name}`);
    },
    process: { env: environment },
    fetch: fetchImplementation,
    AbortSignal,
    URL,
    Buffer,
  });
  return exports;
}

test("merchant plan catalog contains the confirmed monthly Naira prices", () => {
  const { MERCHANT_PLANS } = loadMerchantPlanCatalog();
  assert.deepEqual(JSON.parse(JSON.stringify(MERCHANT_PLANS)), {
    passive: { key: "passive", name: "Passive Space", amountNaira: 8500, image: "/passive2.svg" },
    active: { key: "active", name: "Active Hub", amountNaira: 19500, image: "/active2.svg" },
    full: { key: "full", name: "HFC Full Package", amountNaira: 58000, image: "/full2.svg" },
    premium: { key: "premium", name: "SFS Premium Merchant", amountNaira: 124000, image: "/premium2.svg" },
  });
});

test("merchant checkout amount and plan code come from the server configuration", () => {
  const paymentConfiguration = loadMerchantPaymentConfiguration({
    PAYSTACK_PLAN_PASSIVE: "PLN_testpassive",
    PAYSTACK_PLAN_ACTIVE: "PLN_testactive",
    PAYSTACK_PLAN_FULL: "PLN_testfull",
  });
  assert.equal(paymentConfiguration.getMerchantPlanPaymentDetails("passive").amountKobo, 850000);
  assert.equal(paymentConfiguration.getMerchantPlanPaymentDetails("passive").planCode, "PLN_testpassive");
  assert.throws(
    () => paymentConfiguration.getMerchantPlanPaymentDetails("premium"),
    (error) => error.configurationError === true,
  );
});

test("renewal countdown rounds partial days up and never displays negative days", () => {
  const { daysUntilMerchantRenewal, merchantPaidPeriodEnd } = loadMerchantPlanCatalog();
  const now = Date.parse("2026-12-17T10:00:00Z");
  const end = merchantPaidPeriodEnd("2026-12-15T10:00:00Z");
  assert.equal(end, "2027-01-14T10:00:00.000Z");
  assert.equal(daysUntilMerchantRenewal(end, now), 28);
  assert.equal(daysUntilMerchantRenewal("2026-12-16T10:00:00Z", now), 0);
  assert.throws(() => daysUntilMerchantRenewal("not-a-date", now), /Invalid/);
  assert.throws(() => merchantPaidPeriodEnd("not-a-date"), /Invalid/);
});

test("warehouse access requires approval and remains within the paid 30-day period", () => {
  const { hasMerchantSubscriptionAccess } = loadMerchantPlanCatalog();
  const now = Date.parse("2026-12-17T10:00:00Z");
  assert.equal(hasMerchantSubscriptionAccess("pending", "order_received", "2026-12-16T10:00:00Z", now), false);
  assert.equal(hasMerchantSubscriptionAccess("active", "in_progress", "2026-12-16T10:00:00Z", now), false);
  assert.equal(hasMerchantSubscriptionAccess("active", "activated", "2026-12-16T10:00:00Z", now), true);
  assert.equal(hasMerchantSubscriptionAccess("active", "activated", "2026-11-16T10:00:00Z", now), false);
  assert.equal(hasMerchantSubscriptionAccess("active", null, null, now), true);
});

test("new Merchant Studio checkout is a one-time card payment, not a Paystack plan signup", async () => {
  let requestBody;
  const provider = loadPaystackProvider(
    { PAYSTACK_SECRET_KEY: "sk_test_example", NODE_ENV: "test" },
    async (_url, init) => {
      requestBody = JSON.parse(init.body);
      return {
        ok: true,
        json: async () => ({
          status: true,
          data: { authorization_url: "https://checkout.paystack.com/example", reference: requestBody.reference },
        }),
      };
    },
  );
  await provider.initializeMerchantSubscriptionPayment({
    email: "vendor@example.test",
    amountKobo: 850000,
    reference: "spm_sub_0123456789abcdef0123456789abcdef",
    planKey: "passive",
  });
  assert.deepEqual(JSON.parse(JSON.stringify(requestBody.channels)), ["card"]);
  assert.equal(requestBody.amount, 850000);
  assert.equal(Object.hasOwn(requestBody, "plan"), false);
});

test("plan artwork displays only the confirmed Naira monthly price", () => {
  const prices = {
    "passive2.svg": "8,500",
    "active2.svg": "19,500",
    "full2.svg": "58,000",
    "premium2.svg": "124,000",
  };
  for (const [file, amount] of Object.entries(prices)) {
    const artwork = readSource(`public/${file}`);
    assert.match(artwork, new RegExp(`aria-label="NGN ${amount} per month"`));
    assert.match(artwork, new RegExp(`&#x20A6;${amount}`));
  }
});

test("subscription activation is restricted to verified server-side payments", () => {
  const migration = readSource("supabase/migrations/20261215100000_merchant_subscriptions.sql");
  const confirmation = migration.slice(
    migration.indexOf("create or replace function public.confirm_merchant_subscription_payment"),
    migration.indexOf("create or replace function public.fail_merchant_subscription_payment"),
  );
  assert.match(confirmation, /auth\.role\(\) is distinct from 'service_role'/);
  assert.match(confirmation, /v_subscription\.amount_kobo <> p_amount_kobo/);
  assert.match(confirmation, /v_subscription\.currency <> p_currency/);
  assert.match(confirmation, /if v_subscription\.status = 'active'/);
  assert.match(confirmation, /if v_subscription\.status <> 'pending'/);
  assert.match(migration, /where status in \('pending', 'active', 'past_due'\)/);
});

test("checkout trusts the catalog and verifies the returned Paystack reference before activation", () => {
  const action = readSource("src/app/(merchant-studio)/vendor/merchant-studio/actions.ts");
  const callback = readSource("src/app/(merchant-studio)/vendor/merchant-studio/checkout/page.tsx");
  assert.match(action, /isMerchantPlanKey\(planKey\)/);
  assert.match(action, /getMerchantPlanPaymentDetails\(planKey\)/);
  assert.match(action, /amountKobo: plan\.amountKobo/);
  assert.match(callback, /verifyPaystackTransaction\(reference\)/);
  assert.match(callback, /confirm_merchant_subscription_payment/);
  assert.match(callback, /confirmation\.status === "order_received"/);
  assert.match(callback, /p_amount_kobo: transaction\.amount/);
  assert.match(callback, /p_currency: transaction\.currency/);
  assert.match(callback, /redirect\("\/vendor\/merchant-studio"\)/);
});

test("approval and billing schema preserves legacy rows while gating new access", () => {
  const migration = readSource("supabase/migrations/20261217120000_merchant_subscription_approval.sql");
  assert.match(migration, /approval_status is null\s+or \(approval_status = 'activated'/);
  assert.match(migration, /status = 'active' and approval_status = 'activated'/);
  assert.match(migration, /interval '30 days'/);
  assert.match(migration, /admin_review_merchant_subscription/);
  assert.match(migration, /record_merchant_subscription_refund/);
  assert.match(migration, /record_merchant_subscription_renewal_v2/);
});

test("the Merchant Studio overview does not require active warehousing for an inactive subscription", () => {
  const overview = readSource("src/app/(merchant-studio)/vendor/merchant-studio/page.tsx");
  assert.match(overview, /subscription\.status === "active"\s*\?\s*await getMerchantWarehousingOverview\(\)\s*:\s*null/);
  assert.match(overview, /\{warehouse\s*\?/);
});

test("subscription webhook events do not fall through to marketplace order confirmation", () => {
  const webhook = readSource("src/app/api/paystack/webhook/route.ts");
  assert.match(webhook, /subscription\.create/);
  assert.match(webhook, /subscription\.disable/);
  assert.match(webhook, /invoice\.payment_failed/);
  assert.match(webhook, /confirm_merchant_subscription_payment/);
  assert.match(webhook, /record_merchant_subscription_renewal/);
  assert.match(webhook, /confirm_paystack_payment/);
  assert.match(webhook, /if \(!orderReferencePattern\.test\(reference\)\)/);
});
