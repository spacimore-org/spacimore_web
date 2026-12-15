import "server-only";
import { MERCHANT_PLANS, type MerchantPlanKey } from "@/lib/merchant-plans";
import { PaystackApiError } from "@/lib/payments/paystack";

const planCodeEnvironmentKeys: Record<MerchantPlanKey, string> = {
  passive: "PAYSTACK_PLAN_PASSIVE",
  active: "PAYSTACK_PLAN_ACTIVE",
  full: "PAYSTACK_PLAN_FULL",
  premium: "PAYSTACK_PLAN_PREMIUM",
};

export function getMerchantPlanPaymentDetails(planKey: MerchantPlanKey) {
  const plan = MERCHANT_PLANS[planKey];
  const planCode = process.env[planCodeEnvironmentKeys[planKey]];
  if (!planCode || !/^PLN_[A-Za-z0-9]+$/.test(planCode)) {
    throw new PaystackApiError("The selected merchant plan is not configured.", false, true);
  }

  return {
    ...plan,
    amountKobo: plan.amountNaira * 100,
    planCode,
  };
}
