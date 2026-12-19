import "server-only";

import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";

export type VendorNubanVerificationInput = {
  firstname: string;
  lastname: string;
  accountNumber: string;
  bankCode: string;
};

type NubanReceiptPayload = {
  expiresAt: number;
  fingerprint: string;
  accountName: string;
  receiptId: string;
};

const RECEIPT_LIFETIME_MS = 10 * 60 * 1000;

function getSigningSecret(): string {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) throw new Error("NUBAN verification receipts are not configured.");
  return secret;
}

function getFingerprint(input: VendorNubanVerificationInput, secret: string): string {
  return createHmac("sha256", secret)
    .update(
      JSON.stringify([
        input.firstname.trim(),
        input.lastname.trim(),
        input.accountNumber.trim(),
        input.bankCode.trim(),
      ]),
    )
    .digest("hex");
}

function signPayload(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export function createVendorNubanVerificationReceipt(
  input: VendorNubanVerificationInput,
  accountName: string,
): string {
  const secret = getSigningSecret();
  const payload = Buffer.from(
    JSON.stringify({
      expiresAt: Date.now() + RECEIPT_LIFETIME_MS,
      fingerprint: getFingerprint(input, secret),
      accountName: accountName.trim(),
      receiptId: randomUUID(),
    } satisfies NubanReceiptPayload),
  ).toString("base64url");
  return `${payload}.${signPayload(payload, secret)}`;
}

export function readVendorNubanVerificationReceipt(
  receipt: string,
  input: VendorNubanVerificationInput,
): { accountName: string; receiptId: string } | null {
  if (!receipt || receipt.length > 2048) return null;
  const [encodedPayload, suppliedSignature, extra] = receipt.split(".");
  if (
    !encodedPayload ||
    !suppliedSignature ||
    extra !== undefined ||
    !/^[A-Za-z0-9_-]+$/.test(encodedPayload) ||
    !/^[A-Za-z0-9_-]+$/.test(suppliedSignature)
  ) {
    return null;
  }

  const secret = getSigningSecret();
  const expectedSignature = signPayload(encodedPayload, secret);
  const suppliedSignatureBytes = Buffer.from(suppliedSignature);
  const expectedSignatureBytes = Buffer.from(expectedSignature);
  if (
    suppliedSignatureBytes.length !== expectedSignatureBytes.length ||
    !timingSafeEqual(suppliedSignatureBytes, expectedSignatureBytes)
  ) {
    return null;
  }

  let payload: unknown;
  try {
    payload = JSON.parse(Buffer.from(encodedPayload, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (
    typeof payload !== "object" ||
    payload === null ||
    !("expiresAt" in payload) ||
    typeof payload.expiresAt !== "number" ||
    payload.expiresAt <= Date.now() ||
    payload.expiresAt > Date.now() + RECEIPT_LIFETIME_MS ||
    !("fingerprint" in payload) ||
    typeof payload.fingerprint !== "string" ||
    !/^[0-9a-f]{64}$/.test(payload.fingerprint) ||
    !("accountName" in payload) ||
    typeof payload.accountName !== "string" ||
    payload.accountName.trim().length < 2 ||
    payload.accountName.trim().length > 120 ||
    !("receiptId" in payload) ||
    typeof payload.receiptId !== "string" ||
    !/^[0-9a-f-]{36}$/i.test(payload.receiptId)
  ) {
    return null;
  }

  const expectedFingerprint = getFingerprint(input, secret);
  const suppliedFingerprintBytes = Buffer.from(payload.fingerprint, "hex");
  const expectedFingerprintBytes = Buffer.from(expectedFingerprint, "hex");
  if (!timingSafeEqual(suppliedFingerprintBytes, expectedFingerprintBytes)) return null;

  return { accountName: payload.accountName.trim(), receiptId: payload.receiptId };
}

export async function consumeVendorNubanVerificationReceipt(
  receiptId: string,
): Promise<boolean> {
  const secret = getSigningSecret();
  const receiptHash = createHmac("sha256", secret)
    .update(`nuban-receipt:${receiptId}`)
    .digest("hex");
  const { data, error } = await createAdminClient().rpc(
    "consume_vendor_nuban_verification_receipt",
    { p_receipt_hash: receiptHash },
  );
  if (error || typeof data !== "boolean") {
    throw new Error("NUBAN verification receipt could not be claimed.");
  }
  return data;
}
