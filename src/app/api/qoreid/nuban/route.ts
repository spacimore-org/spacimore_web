import { QoreIDError, verifyQoreIDNuban } from "@/lib/qoreid";
import {
  consumeVendorVerificationRateLimit,
  VendorVerificationRateLimitError,
} from "@/lib/vendor-verification-rate-limit";
import { createVendorNubanVerificationReceipt } from "@/lib/vendor-nuban-receipt";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };
const MAX_BODY_BYTES = 4096;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return Response.json(body, { status, headers: NO_STORE_HEADERS });
}

function isSameOriginRequest(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin || request.headers.get("sec-fetch-site") === "cross-site") return false;
  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

async function readBody(request: Request): Promise<string | null> {
  const reader = request.body?.getReader();
  if (!reader) return "";

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_BODY_BYTES) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const body = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(body);
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return jsonResponse({ error: "This request is not allowed." }, 403);
  }
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type") ?? "")) {
    return jsonResponse({ error: "Send a JSON request." }, 415);
  }
  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    return jsonResponse({ error: "The request is too large." }, 413);
  }

  let body: unknown;
  let rawBody: string | null;
  try {
    rawBody = await readBody(request);
  } catch {
    return jsonResponse({ error: "Enter valid bank account details." }, 400);
  }
  if (rawBody === null) return jsonResponse({ error: "The request is too large." }, 413);
  try {
    body = JSON.parse(rawBody);
  } catch {
    return jsonResponse({ error: "Enter valid bank account details." }, 400);
  }

  if (
    !isRecord(body) ||
    typeof body.firstname !== "string" ||
    typeof body.lastname !== "string" ||
    typeof body.accountNumber !== "string" ||
    typeof body.bankCode !== "string" ||
    !body.firstname.trim() ||
    body.firstname.trim().length > 100 ||
    /[\u0000-\u001f\u007f]/.test(body.firstname) ||
    !body.lastname.trim() ||
    body.lastname.trim().length > 100 ||
    /[\u0000-\u001f\u007f]/.test(body.lastname) ||
    !/^\d{10}$/.test(body.accountNumber) ||
    !/^[A-Za-z0-9_-]{1,10}$/.test(body.bankCode)
  ) {
    return jsonResponse({ error: "Enter valid bank account details." }, 400);
  }

  let canVerifyAccount: boolean;
  try {
    canVerifyAccount = await consumeVendorVerificationRateLimit(
      request.headers,
      "bank_account",
      body.accountNumber,
    );
  } catch (error) {
    console.error("NUBAN verification rate limit failed", {
      reason:
        error instanceof VendorVerificationRateLimitError
          ? error.kind
          : "unexpected",
    });
    return jsonResponse(
      { error: "Bank verification is temporarily unavailable. Please try again." },
      503,
    );
  }
  if (!canVerifyAccount) {
    return jsonResponse(
      { error: "Too many bank verification attempts. Please wait before trying again." },
      429,
    );
  }

  try {
    const result = await verifyQoreIDNuban({
      firstname: body.firstname,
      lastname: body.lastname,
      accountNumber: body.accountNumber,
      bankCode: body.bankCode,
    });
    return jsonResponse({
      ...result,
      verificationReceipt: result.matched
        ? createVendorNubanVerificationReceipt(
            {
              firstname: body.firstname,
              lastname: body.lastname,
              accountNumber: body.accountNumber,
              bankCode: body.bankCode,
            },
            result.accountName,
          )
        : null,
    });
  } catch (error) {
    if (error instanceof QoreIDError) {
      if (error.diagnostic?.correlationId) {
        console.warn("QoreID NUBAN lookup failed", JSON.stringify({
          correlationId: error.diagnostic.correlationId,
          phase: error.diagnostic.phase,
          providerStatus: error.diagnostic.providerStatus,
          outcome: error.kind,
        }));
      }
      if (
        error.kind === "authentication" &&
        error.diagnostic?.phase === "nuban_request" &&
        error.diagnostic.providerStatus === 403
      ) {
        return jsonResponse(
          { error: "QoreID has not authorized NUBAN verification. Confirm NUBAN Regular access is active." },
          503,
        );
      }
      if (error.kind === "lookup_rejected") {
        const status = error.diagnostic?.providerStatus;
        const message = status === 404
          ? "QoreID could not find this bank account. Check the selected bank and account number."
          : `QoreID rejected this bank lookup (HTTP ${status ?? "unknown"}). Check the selected bank and 10-digit account number.`;
        return jsonResponse({ error: message }, 422);
      }
      if (error.kind === "timeout") {
        return jsonResponse({ error: "Bank verification timed out. Please try again." }, 504);
      }
      if (error.kind === "configuration") {
        return jsonResponse({ error: "Bank verification is not configured." }, 503);
      }
    }
    return jsonResponse(
      { error: "Bank verification is temporarily unavailable. Please try again." },
      502,
    );
  }
}
