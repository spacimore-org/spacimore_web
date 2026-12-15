export const MERCHANT_PLANS = {
  passive: {
    key: "passive",
    name: "The Passive Space",
    amountNaira: 8500,
    image: "/passive2.svg",
  },
  active: {
    key: "active",
    name: "The Active Hub",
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
    name: "SFC Premium Merchant",
    amountNaira: 124000,
    image: "/premium2.svg",
  },
} as const;

export type MerchantPlanKey = keyof typeof MERCHANT_PLANS;

export function isMerchantPlanKey(value: unknown): value is MerchantPlanKey {
  return typeof value === "string" && Object.hasOwn(MERCHANT_PLANS, value);
}
