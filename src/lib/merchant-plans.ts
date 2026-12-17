export const MERCHANT_PLANS = {
  passive: {
    key: "passive",
    name: "Passive Space",
    amountNaira: 8500,
    image: "/passive2.svg",
  },
  active: {
    key: "active",
    name: "Active Hub",
    amountNaira: 19500,
    image: "/active2.svg",
  },
  full: {
    key: "full",
    name: "HFC Full Package",
    amountNaira: 58000,
    image: "/full2.svg",
  },
  premium: {
    key: "premium",
    name: "SFS Premium Merchant",
    amountNaira: 124000,
    image: "/premium2.svg",
  },
} as const;

export type MerchantPlanKey = keyof typeof MERCHANT_PLANS;

export type MerchantSubscriptionSummary = {
  planKey: MerchantPlanKey;
  amountKobo: number;
  status: "pending" | "active" | "past_due" | "expired" | "cancelled" | "failed";
  approvalStatus: "awaiting_payment" | "order_received" | "in_progress" | "activated" | "refund_pending" | "refunded" | null;
  renewalEnabled: boolean;
  requestedPlanKey: MerchantPlanKey | null;
  requestedPlanStatus: "requested" | "approved" | null;
  reference: string;
  lastPaymentAt: string | null;
};

export function isMerchantPlanKey(value: unknown): value is MerchantPlanKey {
  return typeof value === "string" && Object.hasOwn(MERCHANT_PLANS, value);
}

export function merchantPaidPeriodEnd(lastPaymentAt: string) {
  const timestamp = Date.parse(lastPaymentAt);
  if (!Number.isFinite(timestamp)) throw new Error("Invalid merchant subscription payment date.");
  return new Date(timestamp + 30 * 86_400_000).toISOString();
}

export function daysUntilMerchantRenewal(date: string, now = Date.now()) {
  const timestamp = Date.parse(date);
  if (!Number.isFinite(timestamp)) throw new Error("Invalid merchant subscription renewal date.");
  return Math.max(0, Math.ceil((timestamp - now) / 86_400_000));
}

export function hasMerchantSubscriptionAccess(
  status: string,
  approvalStatus: string | null,
  lastPaymentAt: string | null,
  now = Date.now(),
) {
  if (status !== "active") return false;
  if (approvalStatus === null) return true;
  if (approvalStatus !== "activated" || !lastPaymentAt) return false;
  const paymentTime = Date.parse(lastPaymentAt);
  return Number.isFinite(paymentTime) && paymentTime + 30 * 86_400_000 > now;
}
