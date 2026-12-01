import { createHmac, timingSafeEqual } from "node:crypto";
import { getSiteUrl } from "@/lib/supabase/env";

type PaystackEnvelope<T> = {
  status: boolean;
  message?: string;
  data?: T;
};

export type PaystackTransaction = {
  reference: string;
  status: "success" | "failed" | "abandoned" | string;
  amount: number;
  currency: string;
};

export class PaystackApiError extends Error {
  constructor(message: string, readonly definitive: boolean) {
    super(message);
    this.name = "PaystackApiError";
  }
}

function getSecretKey() {
  const secretKey = process.env.PAYSTACK_SECRET_KEY;
  if (!secretKey) throw new Error("PAYSTACK_SECRET_KEY is not configured.");
  if (process.env.NODE_ENV !== "production" && !secretKey.startsWith("sk_test_")) {
    throw new Error("Use a Paystack test secret key for local development.");
  }
  return secretKey;
}

async function paystackRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`https://api.paystack.co${path}`, {
    ...init,
    cache: "no-store",
    headers: {
      Authorization: `Bearer ${getSecretKey()}`,
      "Content-Type": "application/json",
      ...init?.headers,
    },
    signal: AbortSignal.timeout(15000),
  });

  let envelope: PaystackEnvelope<T>;
  try {
    envelope = await response.json() as PaystackEnvelope<T>;
  } catch {
    throw new PaystackApiError("Paystack returned an unreadable response.", response.status < 500);
  }

  if (!response.ok || !envelope.status || !envelope.data) {
    throw new PaystackApiError(
      typeof envelope.message === "string" ? envelope.message : "Paystack could not process the request.",
      response.status < 500,
    );
  }
  return envelope.data;
}

export async function initializePaystackTransaction(input: {
  email: string;
  amountKobo: number;
  reference: string;
  orderId: string;
}) {
  const siteUrl = getSiteUrl().replace(/\/+$/, "");
  const data = await paystackRequest<{ authorization_url: string; reference: string }>(
    "/transaction/initialize",
    {
      method: "POST",
      body: JSON.stringify({
        email: input.email,
        amount: input.amountKobo,
        currency: "NGN",
        reference: input.reference,
        callback_url: `${siteUrl}/checkout/complete`,
        metadata: { order_id: input.orderId },
      }),
    },
  );

  if (!data.authorization_url || data.reference !== input.reference) {
    throw new PaystackApiError("Paystack returned an invalid checkout session.", false);
  }
  let authorizationUrl: URL;
  try {
    authorizationUrl = new URL(data.authorization_url);
  } catch {
    throw new PaystackApiError("Paystack returned an invalid checkout URL.", false);
  }
  if (
    authorizationUrl.protocol !== "https:" ||
    (authorizationUrl.hostname !== "paystack.com" && !authorizationUrl.hostname.endsWith(".paystack.com"))
  ) {
    throw new PaystackApiError("Paystack returned an invalid checkout URL.", false);
  }
  return data.authorization_url;
}

export async function verifyPaystackTransaction(reference: string) {
  const transaction = await paystackRequest<PaystackTransaction>(
    `/transaction/verify/${encodeURIComponent(reference)}`,
  );
  if (transaction.reference !== reference) {
    throw new PaystackApiError("Paystack returned a mismatched payment reference.", false);
  }
  if (
    typeof transaction.status !== "string" ||
    !Number.isSafeInteger(transaction.amount) ||
    transaction.amount <= 0 ||
    typeof transaction.currency !== "string" ||
    !/^[A-Z]{3}$/.test(transaction.currency)
  ) {
    throw new PaystackApiError("Paystack returned invalid transaction details.", false);
  }
  return transaction;
}

export function isValidPaystackSignature(body: string, signature: string | null) {
  if (!signature || !/^[a-f0-9]{128}$/i.test(signature)) return false;
  const expected = createHmac("sha512", getSecretKey()).update(body).digest();
  const received = Buffer.from(signature, "hex");
  return received.length === expected.length && timingSafeEqual(received, expected);
}
