import "server-only";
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
  customer?: { customer_code?: string } | null;
  subscription?: { subscription_code?: string } | null;
  authorization?: { authorization_code?: string; reusable?: boolean } | null;
  paid_at?: string | null;
  transaction_date?: string | null;
  plan?: string | { plan_code?: string } | null;
};

export type PaystackBank = {
  name: string;
  code: string;
};

export type PaystackResolvedAccount = {
  accountNumber: string;
  accountName: string;
};

export class PaystackApiError extends Error {
  constructor(
    message: string,
    readonly definitive: boolean,
    readonly configurationError = false,
    readonly statusCode?: number,
  ) {
    super(message);
    this.name = "PaystackApiError";
  }
}

function getSecretKey() {
  const secretKey = process.env.PAYSTACK_SECRET_KEY;
  if (!secretKey) throw new PaystackApiError("PAYSTACK_SECRET_KEY is not configured.", false, true);
  if (process.env.NODE_ENV !== "production" && !secretKey.startsWith("sk_test_")) {
    throw new PaystackApiError("Use a Paystack test secret key for local development.", false, true);
  }
  return secretKey;
}

function isDefinitivePaystackResponse(status: number) {
  return status === 400 || status === 404 || status === 422;
}

async function paystackRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const secretKey = getSecretKey();
  let response: Response;
  try {
    response = await fetch(`https://api.paystack.co${path}`, {
      ...init,
      cache: "no-store",
      headers: {
        Authorization: `Bearer ${secretKey}`,
        "Content-Type": "application/json",
        ...init?.headers,
      },
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new PaystackApiError("Paystack could not be reached.", false);
  }

  let envelope: PaystackEnvelope<T>;
  try {
    envelope = await response.json() as PaystackEnvelope<T>;
  } catch {
    throw new PaystackApiError(
      "Paystack returned an unreadable response.",
      isDefinitivePaystackResponse(response.status),
      false,
      response.status,
    );
  }

  if (!response.ok || !envelope.status || !envelope.data) {
    throw new PaystackApiError(
      typeof envelope.message === "string" ? envelope.message : "Paystack could not process the request.",
      isDefinitivePaystackResponse(response.status),
      false,
      response.status,
    );
  }
  return envelope.data;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function getPaystackBanks(): Promise<PaystackBank[]> {
  const data = await paystackRequest<unknown>("/bank?country=nigeria&currency=NGN");
  if (!Array.isArray(data)) {
    throw new PaystackApiError("Paystack returned an invalid bank list.", false);
  }

  const seenCodes = new Set<string>();
  const banks = data.flatMap((bank): PaystackBank[] => {
    if (
      !isRecord(bank) ||
      typeof bank.name !== "string" ||
      !bank.name.trim() ||
      typeof bank.code !== "string" ||
      !bank.code.trim() ||
      bank.active === false
    ) {
      return [];
    }

    const code = bank.code.trim();
    if (seenCodes.has(code)) return [];
    seenCodes.add(code);
    return [{ name: bank.name.trim(), code }];
  });
  if (!banks.length) {
    throw new PaystackApiError("Paystack returned an empty bank list.", false);
  }
  return banks;
}

export async function resolvePaystackAccount(
  accountNumber: string,
  bankCode: string,
): Promise<PaystackResolvedAccount> {
  if (!/^\d{10}$/.test(accountNumber) || !/^[A-Za-z0-9_-]{2,10}$/.test(bankCode)) {
    throw new PaystackApiError("Invalid bank account details.", true);
  }

  const query = new URLSearchParams({ account_number: accountNumber, bank_code: bankCode });
  const data = await paystackRequest<unknown>(`/bank/resolve?${query}`);
  if (
    !isRecord(data) ||
    data.account_number !== accountNumber ||
    typeof data.account_name !== "string" ||
    data.account_name.trim().length < 2 ||
    data.account_name.trim().length > 120
  ) {
    throw new PaystackApiError("Paystack returned invalid account details.", false);
  }
  return {
    accountNumber: data.account_number,
    accountName: data.account_name.trim(),
  };
}

export async function initializePaystackTransaction(input: {
  email: string;
  amountKobo: number;
  reference: string;
  orderId: string;
  mobile?: boolean;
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
        callback_url: `${siteUrl}${input.mobile ? "/api/mobile/checkout/return" : "/mp/checkout/complete"}`,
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

export async function initializeMerchantSubscriptionPayment(input: {
  email: string;
  amountKobo: number;
  reference: string;
  planKey: string;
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
        channels: ["card"],
        callback_url: `${siteUrl}/vendor/merchant-studio/checkout`,
        metadata: {
          type: "merchant_subscription",
          plan_key: input.planKey,
        },
      }),
    },
  );

  if (!data.authorization_url || data.reference !== input.reference) {
    throw new PaystackApiError("Paystack returned an invalid subscription checkout session.", false);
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
  const providerDetails: Array<{ field: string; details: unknown; codeField: string }> = [
    { field: "customer", details: transaction.customer, codeField: "customer_code" },
    { field: "subscription", details: transaction.subscription, codeField: "subscription_code" },
  ];
  for (const { field, details, codeField } of providerDetails) {
    if (
      details !== undefined &&
      details !== null &&
      (!isRecord(details) || (details[codeField] !== undefined && typeof details[codeField] !== "string"))
    ) {
      throw new PaystackApiError(`Paystack returned invalid ${field} details.`, false);
    }
  }
  if (
    transaction.authorization !== undefined &&
    transaction.authorization !== null &&
    (!isRecord(transaction.authorization) ||
      (transaction.authorization.authorization_code !== undefined &&
        typeof transaction.authorization.authorization_code !== "string") ||
      (transaction.authorization.reusable !== undefined &&
        typeof transaction.authorization.reusable !== "boolean"))
  ) {
    throw new PaystackApiError("Paystack returned invalid authorization details.", false);
  }
  for (const paymentDate of [transaction.paid_at, transaction.transaction_date]) {
    if (paymentDate !== undefined && paymentDate !== null &&
      (typeof paymentDate !== "string" || !Number.isFinite(Date.parse(paymentDate)))) {
      throw new PaystackApiError("Paystack returned an invalid payment date.", false);
    }
  }
  if (
    transaction.plan !== undefined &&
    transaction.plan !== null &&
    typeof transaction.plan !== "string" &&
    (!isRecord(transaction.plan) ||
      (transaction.plan.plan_code !== undefined && typeof transaction.plan.plan_code !== "string"))
  ) {
    throw new PaystackApiError("Paystack returned invalid plan details.", false);
  }
  if (typeof transaction.plan === "string" && !/^PLN_[A-Za-z0-9]+$/.test(transaction.plan)) {
    throw new PaystackApiError("Paystack returned invalid plan details.", false);
  }
  return transaction;
}

export function isValidPaystackSignature(body: string, signature: string | null) {
  if (!signature || !/^[a-f0-9]{128}$/i.test(signature)) return false;
  const expected = createHmac("sha512", getSecretKey()).update(body).digest();
  const received = Buffer.from(signature, "hex");
  return received.length === expected.length && timingSafeEqual(received, expected);
}
