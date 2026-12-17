import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const source = readFileSync(new URL("../src/app/api/mobile/checkout/status/route.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const reference = `spm_${"a".repeat(32)}`;

function setup({ order = null, transaction = null, confirmation = null } = {}) {
  const calls = { verify: 0, confirm: 0, owner: null };
  const query = {
    select() { return this; },
    eq(field, value) { if (field === "buyer_id") calls.owner = value; return this; },
    async maybeSingle() { return { data: order, error: null }; },
  };
  const supabase = {
    auth: { async getUser() { return { data: { user: { id: "buyer-1" } }, error: null }; } },
    from() { return query; },
  };
  const payments = {
    PaystackApiError: class extends Error {},
    async verifyPaystackTransaction() { calls.verify++; return transaction; },
  };
  const admin = {
    async rpc(_name, params) {
      calls.confirm++;
      calls.confirmationParams = params;
      return { data: confirmation, error: null };
    },
  };
  const exports = {};
  vm.runInNewContext(compiled, {
    exports,
    require(name) {
      if (name === "@supabase/supabase-js") return { createClient: () => supabase };
      if (name === "next/server") return { NextResponse: { json: (body, options) => Response.json(body, options) } };
      if (name === "@/lib/customer-notifications") return { dispatchCustomerNotifications: async () => {} };
      if (name === "@/lib/payments/paystack") return payments;
      if (name === "@/lib/supabase/admin") return { createAdminClient: () => admin };
      if (name === "@/lib/supabase/env") return { getSupabaseEnv: () => ({ url: "https://example.test", publishableKey: "public" }) };
      throw new Error(`Unexpected module: ${name}`);
    },
    console,
  });
  return { post: exports.POST, calls };
}

function request(body, token = "token") {
  return new Request("https://example.test/api/mobile/checkout/status", {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: JSON.stringify(body),
  });
}

test("payment status requires authentication and a valid reference", async () => {
  const { post, calls } = setup();
  assert.equal((await post(request({ reference }, null))).status, 401);
  assert.equal((await post(request({ reference: "invalid" }))).status, 400);
  assert.equal(calls.verify, 0);
});

test("does not verify a payment belonging to another shopper", async () => {
  const { post, calls } = setup();
  assert.equal((await post(request({ reference }))).status, 404);
  assert.equal(calls.owner, "buyer-1");
  assert.equal(calls.verify, 0);
  assert.equal(calls.confirm, 0);
});

test("only confirms a successful payment with Paystack amount and currency", async () => {
  const { post, calls } = setup({
    order: { id: "order-1", payment_status: "pending" },
    transaction: { status: "success", amount: 12500, currency: "NGN" },
    confirmation: { payment_status: "paid", stock_conflict: false },
  });
  const response = await post(request({ reference }));
  const body = await response.json();
  assert.equal(body.paymentStatus, "paid");
  assert.equal(body.orderId, "order-1");
  assert.equal(calls.verify, 1);
  assert.equal(calls.confirm, 1);
  assert.equal(calls.confirmationParams.p_amount_kobo, 12500);
  assert.equal(calls.confirmationParams.p_currency, "NGN");
});

test("leaves an incomplete payment pending", async () => {
  const { post, calls } = setup({
    order: { id: "order-1", payment_status: "pending" },
    transaction: { status: "ongoing" },
  });
  const response = await post(request({ reference }));
  assert.equal((await response.json()).paymentStatus, "pending");
  assert.equal(calls.confirm, 0);
});
