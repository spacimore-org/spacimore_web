import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const helperSource = readFileSync(new URL("../src/lib/qoreid.ts", import.meta.url), "utf8");
const routeSource = readFileSync(
  new URL("../src/app/api/qoreid/nuban/route.ts", import.meta.url),
  "utf8",
);
const helperCompiled = ts.transpileModule(helperSource, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const routeCompiled = ts.transpileModule(routeSource, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

const credentials = {
  QOREID_CLIENT_ID: "test-client-id",
  QOREID_CLIENT_SECRET: "test-client-secret",
};
const input = {
  firstname: "Ada",
  lastname: "Lovelace",
  accountNumber: "0123456789",
  bankCode: "044",
};
const successResponse = {
  id: 123,
  applicant: { firstname: "Ada", lastname: "Lovelace", accountNumber: input.accountNumber, bankCode: "044" },
  summary: {
    nuban_check: {
      status: "EXACT_MATCH",
      fieldMatches: { firstname: true, lastname: true },
    },
  },
  status: { state: "complete", status: "verified" },
  nuban: { accountName: "Ada Lovelace" },
};

function createHarness(fetchImpl, env = credentials, rateLimitOptions = {}) {
  let now = 1_000;
  const diagnostics = [];
  const rateLimitRequests = [];
  class TestDate extends Date {
    static now() {
      return now;
    }
  }
  const helperExports = {};
  vm.runInNewContext(helperCompiled, {
    exports: helperExports,
    require(name) {
      if (name === "server-only") return {};
      if (name === "node:crypto") return { createHash, randomUUID };
      throw new Error(`Unexpected helper import: ${name}`);
    },
    process: { env: { ...env } },
    fetch: (...args) => fetchImpl(...args),
    AbortSignal,
    Date: TestDate,
    URL,
    Response,
  });

  const routeExports = {};
  class MockVendorVerificationRateLimitError extends Error {
    constructor(kind) {
      super("Vendor verification rate limiting is unavailable.");
      this.kind = kind;
    }
  }
  vm.runInNewContext(routeCompiled, {
    exports: routeExports,
    require(name) {
      if (name === "@/lib/qoreid") return helperExports;
      if (name === "@/lib/vendor-verification-rate-limit") {
        return {
          VendorVerificationRateLimitError: MockVendorVerificationRateLimitError,
          consumeVendorVerificationRateLimit: async (...parameters) => {
            rateLimitRequests.push(parameters);
            if (rateLimitOptions.error) throw rateLimitOptions.error;
            return rateLimitOptions.allowed !== false;
          },
        };
      }
      if (name === "@/lib/vendor-nuban-receipt") {
        return {
          createVendorNubanVerificationReceipt: () => "signed-test-receipt",
        };
      }
      throw new Error(`Unexpected route import: ${name}`);
    },
    Response,
    Request,
    URL,
    TextEncoder,
    TextDecoder,
    JSON,
    console: {
      warn: (...args) => diagnostics.push(args),
      error: (...args) => diagnostics.push(args),
    },
  });

  return {
    helper: helperExports,
    route: routeExports,
    diagnostics,
    rateLimitRequests,
    advanceTime(milliseconds) {
      now += milliseconds;
    },
  };
}

function responseWithToken(accessToken = "test-access-token", expiresIn = 100) {
  return Response.json({ accessToken, expiresIn, tokenType: "Bearer" });
}

function validRouteRequest(payload = input) {
  return new Request("https://marketplace.example/api/qoreid/nuban", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: "https://marketplace.example",
    },
    body: JSON.stringify(payload),
  });
}

test("acquires a token and sends a NUBAN lookup with the documented fields", async () => {
  const calls = [];
  const harness = createHarness(async (url, init) => {
    calls.push({ url, init });
    return url.endsWith("/token")
      ? responseWithToken()
      : Response.json(successResponse);
  });

  const result = await harness.helper.verifyQoreIDNuban(input);
  assert.deepEqual(JSON.parse(JSON.stringify(result)), {
    accountName: "Ada Lovelace",
    matched: true,
  });
  assert.equal(calls[0].url, "https://api.qoreid.com/token");
  assert.deepEqual(JSON.parse(calls[0].init.body), {
    clientId: credentials.QOREID_CLIENT_ID,
    secret: credentials.QOREID_CLIENT_SECRET,
  });
  assert.equal(calls[1].url, "https://api.qoreid.com/v1/ng/identities/nuban");
  assert.equal(calls[1].init.headers.Authorization, "Bearer test-access-token");
  assert.deepEqual(JSON.parse(calls[1].init.body), input);
});

test("reuses cached tokens and refreshes before expiresIn elapses", async () => {
  let tokenRequests = 0;
  let tokenSequence = 0;
  const harness = createHarness(async (url) => {
    if (url.endsWith("/token")) {
      tokenRequests += 1;
      tokenSequence += 1;
      return responseWithToken(`token-${tokenSequence}`);
    }
    return Response.json(successResponse);
  });

  await harness.helper.verifyQoreIDNuban(input);
  await harness.helper.verifyQoreIDNuban(input);
  assert.equal(tokenRequests, 1);

  harness.advanceTime(91_000);
  await harness.helper.verifyQoreIDNuban(input);
  assert.equal(tokenRequests, 2);
});

test("coalesces concurrent token refreshes", async () => {
  let tokenRequests = 0;
  const harness = createHarness(async (url) => {
    if (url.endsWith("/token")) {
      tokenRequests += 1;
      await new Promise((resolve) => setTimeout(resolve, 5));
      return responseWithToken();
    }
    return Response.json(successResponse);
  });

  await Promise.all([
    harness.helper.verifyQoreIDNuban(input),
    harness.helper.verifyQoreIDNuban(input),
  ]);
  assert.equal(tokenRequests, 1);
});

test("rejects invalid account numbers and missing bank codes before network access", async () => {
  let fetchCalls = 0;
  const harness = createHarness(async () => {
    fetchCalls += 1;
    return responseWithToken();
  });
  await assert.rejects(
    harness.helper.verifyQoreIDNuban({ ...input, accountNumber: "123456789" }),
    (error) => error.kind === "lookup_rejected",
  );
  await assert.rejects(
    harness.helper.verifyQoreIDNuban({ ...input, bankCode: "" }),
    (error) => error.kind === "lookup_rejected",
  );
  assert.equal(fetchCalls, 0);
});

test("rejects incomplete provider responses and never marks mismatches as verified", async () => {
  const invalid = createHarness(async (url) =>
    url.endsWith("/token") ? responseWithToken() : Response.json({ nuban: { accountName: "Ada Lovelace" } }),
  );
  await assert.rejects(
    invalid.helper.verifyQoreIDNuban(input),
    (error) => error.kind === "invalid_response",
  );

  const mismatchResponse = structuredClone(successResponse);
  mismatchResponse.summary.nuban_check.status = "PARTIAL_MATCH";
  mismatchResponse.summary.nuban_check.fieldMatches.lastname = false;
  const mismatch = createHarness(async (url) =>
    url.endsWith("/token") ? responseWithToken() : Response.json(mismatchResponse),
  );
  const result = await mismatch.helper.verifyQoreIDNuban(input);
  assert.equal(result.matched, false);
  assert.equal(result.accountName, "Ada Lovelace");
});

test("handles provider authentication failures without exposing provider details", async () => {
  const harness = createHarness(async () => Response.json(
    { message: "provider detail containing test-client-secret" },
    { status: 401 },
  ));
  await assert.rejects(
    harness.helper.verifyQoreIDNuban(input),
    (error) => error.kind === "authentication",
  );

  const response = await harness.route.POST(validRouteRequest());
  const body = await response.text();
  assert.equal(response.status, 502);
  assert.doesNotMatch(body, /test-client-secret|test-access-token|provider detail/);
});

test("records allowlisted diagnostics for provider rejections without sensitive values", async () => {
  const harness = createHarness(async (url) =>
    url.endsWith("/token")
      ? responseWithToken("sensitive-access-token")
      : Response.json(
          {
            message:
              "private provider detail Ada Lovelace 0123456789 044 sensitive-access-token test-client-id test-client-secret",
          },
          { status: 422 },
        ),
  );

  const firstResponse = await harness.route.POST(validRouteRequest());
  const firstBody = await firstResponse.text();
  const secondResponse = await harness.route.POST(validRouteRequest());
  assert.equal(firstResponse.status, 422);
  assert.equal(
    firstBody,
    '{"error":"QoreID rejected this bank lookup (HTTP 422). Check the selected bank and 10-digit account number."}',
  );
  assert.equal(secondResponse.status, 422);
  assert.equal(harness.diagnostics.length, 2);

  const records = harness.diagnostics.map(([message, fields]) => {
    assert.equal(message, "QoreID NUBAN lookup failed");
    return JSON.parse(fields);
  });
  for (const record of records) {
    assert.deepEqual(Object.keys(record).sort(), [
      "correlationId",
      "outcome",
      "phase",
      "providerStatus",
    ]);
    assert.match(record.correlationId, /^[0-9a-f-]{36}$/i);
    assert.equal(record.phase, "nuban_request");
    assert.equal(record.providerStatus, 422);
    assert.equal(record.outcome, "lookup_rejected");
  }
  assert.notEqual(records[0].correlationId, records[1].correlationId);

  const logged = JSON.stringify(harness.diagnostics);
  for (const sensitiveValue of [
    input.firstname,
    input.lastname,
    input.accountNumber,
    input.bankCode,
    "sensitive-access-token",
    credentials.QOREID_CLIENT_ID,
    credentials.QOREID_CLIENT_SECRET,
    "private provider detail",
  ]) {
    assert.equal(logged.includes(sensitiveValue), false);
  }
});

test("handles timeouts and provider server errors without returning credentials or tokens", async () => {
  const timeoutHarness = createHarness(async () => {
    const error = new Error("timeout");
    error.name = "TimeoutError";
    throw error;
  });
  const timeoutResponse = await timeoutHarness.route.POST(validRouteRequest());
  assert.equal(timeoutResponse.status, 504);
  assert.doesNotMatch(await timeoutResponse.text(), /test-client-secret|test-access-token/);

  const serverErrorHarness = createHarness(async (url) =>
    url.endsWith("/token")
      ? responseWithToken()
      : Response.json({ message: "private provider response" }, { status: 500 }),
  );
  const serverResponse = await serverErrorHarness.route.POST(validRouteRequest());
  assert.equal(serverResponse.status, 502);
  const serverBody = await serverResponse.text();
  assert.doesNotMatch(serverBody, /test-client-secret|test-access-token|private provider response/);
});

test("returns only account name and match status for successful route responses", async () => {
  const harness = createHarness(async (url) =>
    url.endsWith("/token")
      ? responseWithToken("sensitive-token")
      : Response.json(successResponse),
  );
  const response = await harness.route.POST(validRouteRequest());
  assert.equal(response.status, 200);
  assert.deepEqual(JSON.parse(await response.text()), {
    accountName: "Ada Lovelace",
    matched: true,
    verificationReceipt: "signed-test-receipt",
  });
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(harness.rateLimitRequests.length, 1);
});

test("blocks billable NUBAN calls when the rate limit is reached or unavailable", async () => {
  let providerCalls = 0;
  const fetchImpl = async () => {
    providerCalls += 1;
    return responseWithToken();
  };
  const blocked = createHarness(fetchImpl, credentials, { allowed: false });
  assert.equal((await blocked.route.POST(validRouteRequest())).status, 429);

  const unavailable = createHarness(fetchImpl, credentials, {
    error: new Error("database detail"),
  });
  assert.equal((await unavailable.route.POST(validRouteRequest())).status, 503);
  assert.equal(providerCalls, 0);
});

test("reports inactive NUBAN entitlement and returns mismatched provider names clearly", async () => {
  const entitlement = createHarness(async (url) =>
    url.endsWith("/token")
      ? responseWithToken()
      : Response.json({ message: "private provider detail" }, { status: 403 }),
  );
  const entitlementResponse = await entitlement.route.POST(validRouteRequest());
  assert.equal(entitlementResponse.status, 503);
  assert.deepEqual(JSON.parse(await entitlementResponse.text()), {
    error: "QoreID has not authorized NUBAN verification. Confirm NUBAN Regular access is active.",
  });

  const mismatchResponse = structuredClone(successResponse);
  mismatchResponse.summary.nuban_check.fieldMatches.lastname = false;
  const mismatch = createHarness(async (url) =>
    url.endsWith("/token")
      ? responseWithToken()
      : Response.json({
          ...mismatchResponse,
          nuban: { accountName: "Ada Lovelace" },
        }),
  );
  const response = await mismatch.route.POST(validRouteRequest());
  assert.equal(response.status, 200);
  assert.deepEqual(JSON.parse(await response.text()), {
    accountName: "Ada Lovelace",
    matched: false,
    verificationReceipt: null,
  });
});

test("rejects cross-origin calls and malformed request data", async () => {
  let providerCalls = 0;
  const harness = createHarness(async () => {
    providerCalls += 1;
    return responseWithToken();
  });
  const crossOriginRequest = new Request("https://marketplace.example/api/qoreid/nuban", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: "https://attacker.example",
    },
    body: JSON.stringify(input),
  });
  assert.equal((await harness.route.POST(crossOriginRequest)).status, 403);
  assert.equal((await harness.route.POST(validRouteRequest({ ...input, accountNumber: "bad" }))).status, 400);
  assert.equal(
    (await harness.route.POST(validRouteRequest({ ...input, lastname: "x".repeat(5000) }))).status,
    413,
  );
  assert.equal(providerCalls, 0);
});
