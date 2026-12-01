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

test("only returns a Paystack-hosted HTTPS authorization URL", async () => {
  context.fetch = async () => Response.json({
    status: true,
    data: { authorization_url: "https://checkout.paystack.com/session", reference: "spm_test-reference" },
  });
  const url = await helper.exports.initializePaystackTransaction({
    email: "shopper@example.com",
    amountKobo: 12500,
    reference: "spm_test-reference",
    orderId: "order-id",
  });
  assert.equal(url, "https://checkout.paystack.com/session");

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
