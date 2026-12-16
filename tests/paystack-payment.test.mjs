import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const source = readFileSync(new URL("../src/lib/payments/paystack.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const helper = { exports: {} };
const context = {
  exports: helper.exports,
  require: (name) => {
    if (name === "node:crypto") return awaitImportCrypto;
    if (name === "server-only") return {};
    if (name === "@/lib/supabase/env") return { getSiteUrl: () => "http://localhost:3000" };
    throw new Error(`Unexpected module: ${name}`);
  },
  process: { env: { PAYSTACK_SECRET_KEY: "sk_test_unit_test_secret", NODE_ENV: "test" } },
  fetch: async () => { throw new Error("Unexpected fetch"); },
  AbortSignal,
  Buffer,
  URL,
};
const awaitImportCrypto = await import("node:crypto");
vm.runInNewContext(compiled, context);

test("validates Paystack webhook signatures against the raw body", () => {
  const body = JSON.stringify({ event: "charge.success" });
  const signature = createHmac("sha512", "sk_test_unit_test_secret").update(body).digest("hex");
  assert.equal(helper.exports.isValidPaystackSignature(body, signature), true);
  assert.equal(helper.exports.isValidPaystackSignature(body, "0".repeat(128)), false);
  assert.equal(helper.exports.isValidPaystackSignature(body, null), false);
});

test("classifies missing Paystack credentials before making an API request", async () => {
  const originalKey = context.process.env.PAYSTACK_SECRET_KEY;
  let fetchCalled = false;
  delete context.process.env.PAYSTACK_SECRET_KEY;
  context.fetch = async () => {
    fetchCalled = true;
    throw new Error("Paystack should not be called without a key.");
  };

  try {
    await assert.rejects(
      helper.exports.initializePaystackTransaction({
        email: "shopper@example.com",
        amountKobo: 12500,
        reference: "spm_test-reference",
        orderId: "order-id",
      }),
      (error) => error.configurationError === true && error.definitive === false,
    );
    assert.equal(fetchCalled, false);
  } finally {
    context.process.env.PAYSTACK_SECRET_KEY = originalKey;
  }
});

test("verifies the Paystack transaction reference and required payment fields", async () => {
  context.fetch = async (url) => {
    assert.match(url, /\/transaction\/verify\/spm_test-reference$/);
    return Response.json({
      status: true,
      data: { reference: "spm_test-reference", status: "success", amount: 12500, currency: "NGN" },
    });
  };
  const transaction = await helper.exports.verifyPaystackTransaction("spm_test-reference");
  assert.equal(transaction.amount, 12500);

  context.fetch = async () => Response.json({
    status: true,
    data: { reference: "another-reference", status: "success", amount: 12500, currency: "NGN" },
  });
  await assert.rejects(helper.exports.verifyPaystackTransaction("spm_test-reference"), /mismatched payment reference/);
});

test("accepts Paystack's string plan-code shape in verified subscription transactions", async () => {
  context.fetch = async () => Response.json({
    status: true,
    data: {
      reference: "spm_sub_test-reference",
      status: "success",
      amount: 850000,
      currency: "NGN",
      plan: "PLN_testpassive",
    },
  });
  const transaction = await helper.exports.verifyPaystackTransaction("spm_sub_test-reference");
  assert.equal(transaction.plan, "PLN_testpassive");
});

test("classifies only account-related Paystack responses as definitive", async () => {
  for (const [status, definitive] of [
    [400, true],
    [404, true],
    [422, true],
    [401, false],
    [403, false],
    [429, false],
    [500, false],
  ]) {
    context.fetch = async () => Response.json(
      { status: false, message: "Paystack test error" },
      { status },
    );

    await assert.rejects(
      helper.exports.getPaystackBanks(),
      (error) =>
        error instanceof helper.exports.PaystackApiError &&
        error.definitive === definitive &&
        error.statusCode === status,
      `HTTP ${status} should be ${definitive ? "definitive" : "transient"}`,
    );
  }
});

test("only returns a Paystack-hosted HTTPS authorization URL", async () => {
  let requestBody;
  context.fetch = async (_url, init) => {
    requestBody = JSON.parse(init.body);
    return Response.json({
      status: true,
      data: { authorization_url: "https://checkout.paystack.com/session", reference: "spm_test-reference" },
    });
  };
  const url = await helper.exports.initializePaystackTransaction({
    email: "shopper@example.com",
    amountKobo: 12500,
    reference: "spm_test-reference",
    orderId: "order-id",
  });
  assert.equal(url, "https://checkout.paystack.com/session");
  assert.equal(new URL(requestBody.callback_url).pathname, "/mp/checkout/complete");

  context.fetch = async () => Response.json({
    status: true,
    data: { authorization_url: "https://example.com/fake-checkout", reference: "spm_test-reference" },
  });
  await assert.rejects(helper.exports.initializePaystackTransaction({
    email: "shopper@example.com",
    amountKobo: 12500,
    reference: "spm_test-reference",
    orderId: "order-id",
  }), /invalid checkout URL/);
});

test("initializes recurring Merchant Studio checkout with its server-selected plan", async () => {
  let requestBody;
  context.fetch = async (_url, init) => {
    requestBody = JSON.parse(init.body);
    return Response.json({
      status: true,
      data: { authorization_url: "https://checkout.paystack.com/subscription", reference: "spm_sub_test-reference" },
    });
  };
  const url = await helper.exports.initializePaystackSubscription({
    email: "merchant@example.com",
    amountKobo: 850000,
    reference: "spm_sub_test-reference",
    planCode: "PLN_testpassive",
    planKey: "passive",
  });

  assert.equal(url, "https://checkout.paystack.com/subscription");
  assert.equal(requestBody.amount, 850000);
  assert.equal(requestBody.currency, "NGN");
  assert.equal(requestBody.plan, "PLN_testpassive");
  assert.equal(requestBody.reference, "spm_sub_test-reference");
  assert.equal(new URL(requestBody.callback_url).pathname, "/vendor/merchant-studio/checkout");
  assert.equal(requestBody.metadata.type, "merchant_subscription");
  assert.equal(requestBody.metadata.plan_key, "passive");
  assert.equal(Object.hasOwn(requestBody.metadata, "vendor_id"), false);
});

test("returns only one bank option per normalized Paystack bank code", async () => {
  context.fetch = async (url) => {
    assert.match(url, /\/bank\?country=nigeria&currency=NGN$/);
    return Response.json({
      status: true,
      data: [
        { name: "First Alias", code: "001", active: true },
        { name: "Second Alias", code: " 001 ", active: true },
        { name: "Distinct Bank", code: "002", active: true },
        { name: "Inactive Bank", code: "003", active: false },
      ],
    });
  };

  const banks = await helper.exports.getPaystackBanks();
  assert.deepEqual(JSON.parse(JSON.stringify(banks)), [
    { name: "First Alias", code: "001" },
    { name: "Distinct Bank", code: "002" },
  ]);
});

test("the order RPC snapshots items without reserving stock until payment verification", () => {
  const migration = readFileSync(new URL("../supabase/migrations/20261201101000_checkout_paystack_verification.sql", import.meta.url), "utf8");
  const createOrder = migration.slice(
    migration.indexOf("create or replace function public.create_checkout_order"),
    migration.indexOf("create or replace function public.confirm_paystack_payment"),
  );
  const confirmPayment = migration.slice(
    migration.indexOf("create or replace function public.confirm_paystack_payment"),
    migration.indexOf("create or replace function public.fail_checkout_payment"),
  );

  assert.match(createOrder, /auth\.users as u[\s\S]*email_confirmed_at is not null/);
  assert.match(createOrder, /order by \(value ->> 'product_id'\)::uuid/);
  assert.doesNotMatch(createOrder, /update public\.products\s+set stock_quantity/i);
});

test("checkout status closes an order only when Paystack definitively cannot find its reference", () => {
  const checkoutPage = readFileSync(new URL("../src/app/mp/checkout/complete/page.tsx", import.meta.url), "utf8");
  assert.match(checkoutPage, /isDefinitivePaystackTransactionFailure/);
  assert.match(checkoutPage, /error\.definitive/);
  assert.match(checkoutPage, /error\.statusCode === 400 \|\| error\.statusCode === 404 \|\| error\.statusCode === 422/);
  assert.match(checkoutPage, /fail_checkout_payment/);
  assert.match(checkoutPage, /error\.configurationError/);
  assert.match(confirmPayment, /p_amount_kobo/);
  assert.match(confirmPayment, /p_currency/);
  assert.match(confirmPayment, /stock_quantity = stock_quantity - v_item\.quantity/);
  assert.match(confirmPayment, /payment_status not in \('pending', 'failed'\)/);
});

test("the webhook verifies signed events with Paystack before using the admin confirmation RPC", () => {
  const webhook = readFileSync(new URL("../src/app/api/paystack/webhook/route.ts", import.meta.url), "utf8");
  assert.match(webhook, /isValidPaystackSignature\(rawBody/);
  assert.match(webhook, /verifyPaystackTransaction\(reference\)/);
  assert.match(webhook, /createAdminClient\(\)/);
  assert.match(webhook, /confirm_paystack_payment/);
});
