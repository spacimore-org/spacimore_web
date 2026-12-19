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
const input = {
  idNumber: "12345678901",
  firstname: "Ada",
  lastname: "Example",
};
const successResponse = {
  id: 123,
  summary: {
    nin_check: {
      status: "EXACT_MATCH",
      fieldMatches: { firstname: true, lastname: true },
    },
  },
  status: { state: "complete", status: "verified" },
  nin: { nin: input.idNumber, firstname: "Ada", lastname: "Example" },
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

function responseWithToken() {
  return Response.json({ accessToken: "test-access-token", expiresIn: 100, tokenType: "Bearer" });
}

test("NIN with NIN sends the documented identifier and name fields", async () => {
  const calls = [];
  const helper = createHarness(async (url, init) => {
    calls.push({ url, init });
    return url.endsWith("/token") ? responseWithToken() : Response.json(successResponse);
  });

  const result = await helper.verifyQoreIDNin(input);
  assert.deepEqual(JSON.parse(JSON.stringify(result)), { matched: true });
  assert.equal(calls[1].url, "https://api.qoreid.com/v1/ng/identities/nin/12345678901");
  assert.equal(calls[1].init.method, "POST");
  assert.equal(calls[1].init.headers.Authorization, "Bearer test-access-token");
  assert.deepEqual(JSON.parse(calls[1].init.body), {
    firstname: "Ada",
    lastname: "Example",
  });
});

test("NIN verification fails closed for mismatches and invalid response shapes", async () => {
  const mismatchResponse = structuredClone(successResponse);
  mismatchResponse.summary.nin_check.fieldMatches.lastname = false;
  const mismatch = createHarness(async (url) =>
    url.endsWith("/token") ? responseWithToken() : Response.json(mismatchResponse),
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(await mismatch.verifyQoreIDNin(input))),
    { matched: false },
  );

  const wrongNinResponse = structuredClone(successResponse);
  wrongNinResponse.nin.nin = "10987654321";
  const wrongNin = createHarness(async (url) =>
    url.endsWith("/token") ? responseWithToken() : Response.json(wrongNinResponse),
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(await wrongNin.verifyQoreIDNin(input))),
    { matched: false },
  );

  const incomplete = createHarness(async (url) =>
    url.endsWith("/token") ? responseWithToken() : Response.json({ status: {} }),
  );
  await assert.rejects(
    incomplete.verifyQoreIDNin(input),
    (error) => error.kind === "invalid_response",
  );
});

test("NIN input is validated before any provider request", async () => {
  let fetchCalls = 0;
  const helper = createHarness(async () => {
    fetchCalls += 1;
    return responseWithToken();
  });

  for (const invalidInput of [
    { ...input, idNumber: "1234567890" },
    { ...input, idNumber: "1234567890A" },
    { ...input, firstname: "" },
    { ...input, lastname: "x".repeat(101) },
  ]) {
    await assert.rejects(
      helper.verifyQoreIDNin(invalidInput),
      (error) => error.kind === "lookup_rejected",
    );
  }
  assert.equal(fetchCalls, 0);
});

test("NIN errors expose only allowlisted diagnostics, not the ID or provider body", async () => {
  const helper = createHarness(async (url) =>
    url.endsWith("/token")
      ? responseWithToken()
      : Response.json(
          { message: `Private response containing ${input.idNumber}` },
          { status: 422 },
        ),
  );

  await assert.rejects(
    helper.verifyQoreIDNin(input),
    (error) =>
      error.kind === "lookup_rejected" &&
      error.diagnostic.phase === "nin_request" &&
      error.diagnostic.providerStatus === 422 &&
      typeof error.diagnostic.correlationId === "string" &&
      !JSON.stringify(error.diagnostic).includes(input.idNumber) &&
      !error.message.includes(input.idNumber) &&
      !error.message.includes("Private response"),
  );
});

test("NIN and NUBAN reuse the shared QoreID access token", async () => {
  let tokenRequests = 0;
  const nubanResponse = {
    summary: {
      nuban_check: {
        status: "EXACT_MATCH",
        fieldMatches: { firstname: true, lastname: true },
      },
    },
    status: { state: "complete", status: "verified" },
    nuban: { accountName: "Ada Example" },
  };
  const helper = createHarness(async (url) => {
    if (url.endsWith("/token")) {
      tokenRequests += 1;
      return responseWithToken();
    }
    return url.includes("/identities/nin/")
      ? Response.json(successResponse)
      : Response.json(nubanResponse);
  });

  await helper.verifyQoreIDNin(input);
  await helper.verifyQoreIDNuban({
    firstname: "Ada",
    lastname: "Example",
    accountNumber: "0123456789",
    bankCode: "044",
  });
  assert.equal(tokenRequests, 1);
});

test("NIN reports missing QoreID credentials without making a network request", async () => {
  let fetchCalls = 0;
  const helper = createHarness(async () => {
    fetchCalls += 1;
    return responseWithToken();
  }, {});

  await assert.rejects(
    helper.verifyQoreIDNin(input),
    (error) =>
      error.kind === "configuration" &&
      error.diagnostic.phase === "token_request" &&
      !JSON.stringify(error.diagnostic).includes(input.idNumber),
  );
  assert.equal(fetchCalls, 0);
});
