import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const helperSource = readFileSync(new URL("../src/lib/qoreid.ts", import.meta.url), "utf8");
const helperCompiled = ts.transpileModule(helperSource, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

const credentials = {
  QOREID_CLIENT_ID: "test-client-id",
  QOREID_CLIENT_SECRET: "test-client-secret",
};
const registrationNumber = "33029090";
const successResponse = {
  id: 157,
  summary: { cac_check: "verified" },
  status: { state: "complete", status: "verified" },
  cac: {
    rcNumber: registrationNumber,
    companyName: "Company B",
    companyType: "Public",
    registrationDate: "07-Jul-95",
    status: "Active",
  },
};

function createHarness(fetchImpl, env = credentials) {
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
    Date,
    URL,
    Response,
  });
  return helperExports;
}

function responseWithToken(accessToken = "test-access-token") {
  return Response.json({ accessToken, expiresIn: 100, tokenType: "Bearer" });
}

test("CAC Basic V2 sends the documented registration body and returns a parsed result", async () => {
  const calls = [];
  const helper = createHarness(async (url, init) => {
    calls.push({ url, init });
    return url.endsWith("/token") ? responseWithToken() : Response.json(successResponse);
  });

  const result = await helper.verifyQoreIDCAC(` ${registrationNumber} `);
  assert.deepEqual(JSON.parse(JSON.stringify(result)), {
    companyName: "Company B",
    verified: true,
  });
  assert.equal(calls[0].url, "https://api.qoreid.com/token");
  assert.deepEqual(JSON.parse(calls[0].init.body), {
    clientId: credentials.QOREID_CLIENT_ID,
    secret: credentials.QOREID_CLIENT_SECRET,
  });
  assert.equal(calls[1].url, "https://api.qoreid.com/v2/ng/identities/cac-basic");
  assert.equal(calls[1].init.method, "POST");
  assert.equal(calls[1].init.headers.Authorization, "Bearer test-access-token");
  assert.deepEqual(JSON.parse(calls[1].init.body), { regNumber: registrationNumber });
});

test("CAC and NUBAN share the cached QoreID access token", async () => {
  let tokenRequests = 0;
  const nubanResponse = {
    summary: {
      nuban_check: {
        status: "EXACT_MATCH",
        fieldMatches: { firstname: true, lastname: true },
      },
    },
    status: { state: "complete", status: "verified" },
    nuban: { accountName: "Ada Lovelace" },
  };
  const helper = createHarness(async (url) => {
    if (url.endsWith("/token")) {
      tokenRequests += 1;
      return responseWithToken();
    }
    return url.endsWith("/cac-basic")
      ? Response.json(successResponse)
      : Response.json(nubanResponse);
  });

  await helper.verifyQoreIDCAC(registrationNumber);
  await helper.verifyQoreIDNuban({
    firstname: "Ada",
    lastname: "Lovelace",
    accountNumber: "0123456789",
    bankCode: "044",
  });
  assert.equal(tokenRequests, 1);
});

test("CAC validates registration numbers without imposing RC, BN or IT formats", async () => {
  let fetchCalls = 0;
  const helper = createHarness(async () => {
    fetchCalls += 1;
    return responseWithToken();
  });

  for (const value of ["", "  ", "x".repeat(101), "123\u0000456"]) {
    await assert.rejects(
      helper.verifyQoreIDCAC(value),
      (error) => error.kind === "lookup_rejected",
    );
  }
  assert.equal(fetchCalls, 0);

  const unformattedNumber = "BN / 123-ABC";
  const valid = createHarness(async (url) =>
    url.endsWith("/token") ? responseWithToken() : Response.json(successResponse),
  );
  await valid.verifyQoreIDCAC(unformattedNumber);
});

test("CAC does not treat incomplete or unverified provider results as verified", async () => {
  const unverifiedResponse = structuredClone(successResponse);
  unverifiedResponse.summary.cac_check = "not_verified";
  const unverified = createHarness(async (url) =>
    url.endsWith("/token") ? responseWithToken() : Response.json(unverifiedResponse),
  );
  assert.equal((await unverified.verifyQoreIDCAC(registrationNumber)).verified, false);

  const incompleteResponse = structuredClone(successResponse);
  incompleteResponse.status.state = "pending";
  const incomplete = createHarness(async (url) =>
    url.endsWith("/token") ? responseWithToken() : Response.json(incompleteResponse),
  );
  assert.equal((await incomplete.verifyQoreIDCAC(registrationNumber)).verified, false);
});

test("CAC rejects malformed responses and maps lookup/authentication failures", async () => {
  const malformed = createHarness(async (url) =>
    url.endsWith("/token") ? responseWithToken() : Response.json({ status: {} }),
  );
  await assert.rejects(
    malformed.verifyQoreIDCAC(registrationNumber),
    (error) => error.kind === "invalid_response",
  );

  const rejected = createHarness(async (url) =>
    url.endsWith("/token")
      ? responseWithToken()
      : Response.json({ private: "data" }, { status: 422 }),
  );
  await assert.rejects(
    rejected.verifyQoreIDCAC(registrationNumber),
    (error) =>
      error.kind === "lookup_rejected" &&
      error.diagnostic.phase === "cac_request" &&
      error.diagnostic.providerStatus === 422 &&
      typeof error.diagnostic.correlationId === "string" &&
      !JSON.stringify(error.diagnostic).includes(registrationNumber),
  );

  const unauthorized = createHarness(async () =>
    Response.json({ private: "data" }, { status: 401 }),
  );
  await assert.rejects(
    unauthorized.verifyQoreIDCAC(registrationNumber),
    (error) => error.kind === "authentication",
  );
});

test("CAC reports missing credentials with diagnostics and does not call the provider", async () => {
  let fetchCalls = 0;
  const helper = createHarness(async () => {
    fetchCalls += 1;
    return responseWithToken();
  }, {});

  await assert.rejects(
    helper.verifyQoreIDCAC(registrationNumber),
    (error) =>
      error.kind === "configuration" &&
      error.diagnostic.phase === "token_request" &&
      typeof error.diagnostic.correlationId === "string",
  );
  assert.equal(fetchCalls, 0);
});