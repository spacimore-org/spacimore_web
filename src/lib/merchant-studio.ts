import { cache } from "react";
import { getVendorWorkspace } from "@/lib/vendor-workspace";
import { isMerchantPlanKey, type MerchantSubscriptionSummary } from "@/lib/merchant-plans";
import { createClient } from "@/lib/supabase/server";

export const getMerchantStudioWorkspace = cache(async function getMerchantStudioWorkspace() {
  const vendor = await getVendorWorkspace();
  const supabase = await createClient();
  const { data: subscriptionRow, error: subscriptionError } = await supabase
    .from("merchant_subscriptions")
    .select("plan_key, status, paystack_reference, amount_kobo, last_payment_at, approval_status, renewal_enabled, requested_plan_key, requested_plan_status")
    .eq("vendor_id", vendor.userId)
    .in("status", ["pending", "active", "past_due", "expired", "cancelled", "failed"])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (subscriptionError) throw subscriptionError;

  let subscription: MerchantSubscriptionSummary | null = null;
  if (subscriptionRow) {
    const amountKobo = Number(subscriptionRow.amount_kobo);
    if (
      !isMerchantPlanKey(subscriptionRow.plan_key) ||
      (subscriptionRow.status !== "pending"
        && subscriptionRow.status !== "active"
        && subscriptionRow.status !== "past_due"
        && subscriptionRow.status !== "expired"
        && subscriptionRow.status !== "cancelled"
        && subscriptionRow.status !== "failed") ||
      typeof subscriptionRow.paystack_reference !== "string" ||
      (subscriptionRow.approval_status !== null &&
        !["awaiting_payment", "order_received", "in_progress", "activated", "refund_pending", "refunded"].includes(subscriptionRow.approval_status)) ||
      typeof subscriptionRow.renewal_enabled !== "boolean" ||
      (subscriptionRow.requested_plan_key !== null && !isMerchantPlanKey(subscriptionRow.requested_plan_key)) ||
      (subscriptionRow.requested_plan_status !== null &&
        subscriptionRow.requested_plan_status !== "requested" &&
        subscriptionRow.requested_plan_status !== "approved") ||
      (subscriptionRow.last_payment_at !== null &&
        (typeof subscriptionRow.last_payment_at !== "string" ||
          !Number.isFinite(Date.parse(subscriptionRow.last_payment_at)))) ||
      !Number.isSafeInteger(amountKobo) ||
      amountKobo < 1
    ) {
      throw new Error("Merchant subscription record is invalid.");
    }
    subscription = {
      planKey: subscriptionRow.plan_key,
      amountKobo,
      status: subscriptionRow.status,
      approvalStatus: subscriptionRow.approval_status,
      renewalEnabled: subscriptionRow.renewal_enabled,
      requestedPlanKey: subscriptionRow.requested_plan_key,
      requestedPlanStatus: subscriptionRow.requested_plan_status,
      reference: subscriptionRow.paystack_reference,
      lastPaymentAt: subscriptionRow.last_payment_at,
    };
  }

  return { vendor, subscription };
});
