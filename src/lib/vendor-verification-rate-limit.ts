import "server-only";

import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { createAdminClient } from "@/lib/supabase/admin";

type HeaderReader = Pick<Headers, "get">;
type VerificationSubject = "nin" | "bank_account";
type RateLimitFailure = "client_ip" | "configuration" | "storage";

export class VendorVerificationRateLimitError extends Error {
  constructor(readonly kind: RateLimitFailure) {
    super("Vendor verification rate limiting is unavailable.");
    this.name = "VendorVerificationRateLimitError";
  }
}

function getClientIp(requestHeaders: HeaderReader): string {
  const forwardedIp =
    requestHeaders.get("x-vercel-forwarded-for") ??
    requestHeaders.get("x-forwarded-for") ??
    requestHeaders.get("x-real-ip");
  const clientIp = forwardedIp?.trim();
  if (clientIp && isIP(clientIp)) return clientIp;

  const host = requestHeaders.get("host")?.toLowerCase();
  const isLoopbackHost =
    host === "localhost" ||
    host?.startsWith("localhost:") ||
    host === "127.0.0.1" ||
    host?.startsWith("127.0.0.1:") ||
    host === "[::1]" ||
    host?.startsWith("[::1]:");
  if (
    process.env.NODE_ENV !== "production" ||
    (process.env.VERCEL !== "1" && isLoopbackHost)
  ) {
    return "127.0.0.1";
  }
  throw new VendorVerificationRateLimitError("client_ip");
}

function hashIdentifier(secret: string, value: string): string {
  return createHmac("sha256", secret).update(value).digest("hex");
}

export async function consumeVendorVerificationRateLimit(
  requestHeaders: HeaderReader,
  subject: VerificationSubject,
  subjectValue: string,
): Promise<boolean> {
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceRoleKey) {
    if (process.env.NODE_ENV === "development") return true;
    throw new VendorVerificationRateLimitError("configuration");
  }

  const clientHash = hashIdentifier(serviceRoleKey, `ip:${getClientIp(requestHeaders)}`);
  const subjectHash = hashIdentifier(
    serviceRoleKey,
    `${subject}:${subjectValue.trim()}`,
  );
  const { data, error } = await createAdminClient().rpc(
    "consume_vendor_verification_rate_limit",
    {
      p_client_hash: clientHash,
      p_subject_hash: subjectHash,
    },
  );

  if (error || typeof data !== "boolean") {
    throw new VendorVerificationRateLimitError("storage");
  }
  return data;
}
