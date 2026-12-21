import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const source = readFileSync(
  new URL("../src/lib/vendor-verification-rate-limit.ts", import.meta.url),
  "utf8",
);
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

function createHarness({ data = true, error = null, env = {} } = {}) {
  const rpcRequests = [];
  const admin = {
    rpc: async (...parameters) => {
      rpcRequests.push(parameters);
      return { data, error };
    },
  };
  const exports = {};
  vm.runInNewContext(compiled, {
    exports,
    require(name) {
      if (name === "server-only") return {};
      if (name === "node:crypto") return { createHmac };
      if (name === "node:net") return { isIP };
      if (name === "@/lib/supabase/admin") return { createAdminClient: () => admin };
      throw new Error(`Unexpected import: ${name}`);
    },
    process: { env: { NODE_ENV: "production", SUPABASE_SERVICE_ROLE_KEY: "test-server-secret", ...env } },
  });
  return { helper: exports, rpcRequests };
}

test("rate-limit storage receives keyed hashes rather than raw client or identity data", async () => {
  const harness = createHarness();
  const requestHeaders = new Headers({ "x-vercel-forwarded-for": "203.0.113.20" });
  const allowed = await harness.helper.consumeVendorVerificationRateLimit(
    requestHeaders,
    "nin",
    "12345678901",
  );
  assert.equal(allowed, true);
  assert.equal(harness.rpcRequests.length, 1);

  const [functionName, parameters] = harness.rpcRequests[0];
  assert.equal(functionName, "consume_vendor_verification_rate_limit");
  const hash = (value) =>
    createHmac("sha256", "test-server-secret").update(value).digest("hex");
  assert.equal(parameters.p_client_hash, hash("ip:203.0.113.20"));
  assert.equal(parameters.p_subject_hash, hash("nin:12345678901"));
  assert.equal(parameters.p_client_hash.includes("203.0.113.20"), false);
  assert.equal(parameters.p_subject_hash.includes("12345678901"), false);
});

test("production rate limiting rejects requests without a trusted client IP", async () => {
  const harness = createHarness();
  await assert.rejects(
    harness.helper.consumeVendorVerificationRateLimit(new Headers(), "nin", "12345678901"),
    { name: "VendorVerificationRateLimitError" },
  );
  assert.equal(harness.rpcRequests.length, 0);
});

test("local production-mode requests use the loopback bucket without trusted proxy headers", async () => {
  const harness = createHarness();
  const allowed = await harness.helper.consumeVendorVerificationRateLimit(
    new Headers({ host: "localhost:3000" }),
    "nin",
    "12345678901",
  );
  assert.equal(allowed, true);
  assert.equal(harness.rpcRequests.length, 1);
});

test("Next.js development skips rate-limit storage when the server service key is unset", async () => {
  const harness = createHarness({
    env: {
      NODE_ENV: "development",
      SUPABASE_SERVICE_ROLE_KEY: undefined,
    },
  });
  const allowed = await harness.helper.consumeVendorVerificationRateLimit(
    new Headers({ host: "localhost:3000" }),
    "nin",
    "12345678901",
  );
  assert.equal(allowed, true);
  assert.equal(harness.rpcRequests.length, 0);
});

test("Vercel requests do not trust a loopback host header as a client IP", async () => {
  const harness = createHarness({ env: { VERCEL: "1" } });
  await assert.rejects(
    harness.helper.consumeVendorVerificationRateLimit(
      new Headers({ host: "localhost:3000" }),
      "nin",
      "12345678901",
    ),
    { name: "VendorVerificationRateLimitError" },
  );
  assert.equal(harness.rpcRequests.length, 0);
});

test("rate limiting fails closed when its database function is unavailable", async () => {
  const harness = createHarness({ data: null, error: { message: "private db detail" } });
  await assert.rejects(
    harness.helper.consumeVendorVerificationRateLimit(
      new Headers({ "x-forwarded-for": "203.0.113.20" }),
      "bank_account",
      "0123456789",
    ),
    (error) => {
      assert.equal(error.name, "VendorVerificationRateLimitError");
      assert.equal(error.message.includes("private db detail"), false);
      return true;
    },
  );
});
