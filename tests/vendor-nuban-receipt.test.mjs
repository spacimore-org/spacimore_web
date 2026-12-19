import assert from "node:assert/strict";
import { createHmac, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const source = readFileSync(
  new URL("../src/lib/vendor-nuban-receipt.ts", import.meta.url),
  "utf8",
);
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const secret = "test-service-role-secret";
const input = {
  firstname: "Ada",
  lastname: "Example",
  accountNumber: "1234567890",
  bankCode: "058",
};

function createHarness() {
  let now = 1_000;
  const rpcRequests = [];
  const admin = {
    rpc: async (...parameters) => {
      rpcRequests.push(parameters);
      return { data: true, error: null };
    },
  };
  class TestDate extends Date {
    static now() {
      return now;
    }
  }
  const exports = {};
  vm.runInNewContext(compiled, {
    exports,
    require(name) {
      if (name === "server-only") return {};
      if (name === "node:crypto") {
        return {
          createHmac,
          randomUUID: () => "00000000-0000-4000-8000-000000000000",
          timingSafeEqual,
        };
      }
      if (name === "@/lib/supabase/admin") return { createAdminClient: () => admin };
      throw new Error(`Unexpected import: ${name}`);
    },
    process: { env: { SUPABASE_SERVICE_ROLE_KEY: secret } },
    Buffer,
    Date: TestDate,
  });
  return {
    helper: exports,
    rpcRequests,
    advanceTime(milliseconds) {
      now += milliseconds;
    },
  };
}

test("NUBAN receipt is signed, short-lived, and bound to the verified details", () => {
  const harness = createHarness();
  const receipt = harness.helper.createVendorNubanVerificationReceipt(input, "Ada Example");
  assert.deepEqual(
    JSON.parse(JSON.stringify(harness.helper.readVendorNubanVerificationReceipt(receipt, input))),
    { accountName: "Ada Example", receiptId: "00000000-0000-4000-8000-000000000000" },
  );
  assert.equal(
    harness.helper.readVendorNubanVerificationReceipt(receipt, {
      ...input,
      accountNumber: "0000000000",
    }),
    null,
  );
  assert.equal(
    harness.helper.readVendorNubanVerificationReceipt(`${receipt}tampered`, input),
    null,
  );
  harness.advanceTime(10 * 60 * 1000 + 1);
  assert.equal(harness.helper.readVendorNubanVerificationReceipt(receipt, input), null);
});

test("NUBAN receipt claims use only a keyed receipt hash", async () => {
  const harness = createHarness();
  const receipt = harness.helper.createVendorNubanVerificationReceipt(input, "Ada Example");
  const { receiptId } = harness.helper.readVendorNubanVerificationReceipt(receipt, input);
  assert.equal(await harness.helper.consumeVendorNubanVerificationReceipt(receiptId), true);
  assert.equal(harness.rpcRequests.length, 1);
  const [functionName, parameters] = harness.rpcRequests[0];
  assert.equal(functionName, "consume_vendor_nuban_verification_receipt");
  assert.equal(parameters.p_receipt_hash, createHmac("sha256", secret)
    .update(`nuban-receipt:${receiptId}`)
    .digest("hex"));
  assert.equal(parameters.p_receipt_hash.includes(receiptId), false);
});
