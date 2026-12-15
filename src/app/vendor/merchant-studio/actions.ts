"use server";

import { randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { isMerchantPlanKey } from "@/lib/merchant-plans";
import { getMerchantPlanPaymentDetails } from "@/lib/payments/merchant-subscriptions";
import { initializePaystackSubscription, PaystackApiError } from "@/lib/payments/paystack";

export type MerchantSubscriptionActionState = {
  authorizationUrl?: string;
  error?: string;
  message?: string;
  reference?: string;
};

export async function beginMerchantSubscription(
  _previousState: MerchantSubscriptionActionState,
  formData: FormData,
): Promise<MerchantSubscriptionActionState> {
  const planKey = formData.get("planKey");
  if (!isMerchantPlanKey(planKey)) {
    return { error: "Select a valid subscription plan." };
  }

  const supabase = await createClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError) {
    console.error("Unable to authenticate merchant subscription checkout.");
    return { error: "We could not confirm your account. Sign in again and retry." };
  }
  const user = authData.user;
  if (
    !user ||
    user.user_metadata.account_role !== "seller" ||
    user.user_metadata.account_verified !== true ||
    !user.email_confirmed_at ||
    !user.email
  ) {
    return { error: "A verified merchant account is required to subscribe." };
  }

  const { data: profile, error: profileError } = await supabase
    .from("vendor_profiles")
    .select("seller_type")
    .eq("user_id", user.id)
    .maybeSingle();
  if (profileError) {
    console.error("Unable to validate merchant subscription account.");
    return { error: "We could not confirm your merchant profile. Please retry." };
  }
  if (!profile || (profile.seller_type !== "individual" && profile.seller_type !== "business")) {
    return { error: "A valid merchant profile is required to subscribe." };
  }

  let plan: ReturnType<typeof getMerchantPlanPaymentDetails>;
  try {
    plan = getMerchantPlanPaymentDetails(planKey);
  } catch (error) {
    if (error instanceof PaystackApiError && error.configurationError) {
      return { error: "Subscription checkout is not configured for this environment. Contact support before retrying." };
    }
    throw error;
  }
  const admin = createAdminClient();
  const { data: existing, error: existingError } = await admin
    .from("merchant_subscriptions")
    .select("plan_key, status, checkout_url, paystack_reference")
    .eq("vendor_id", user.id)
    .in("status", ["pending", "active", "past_due"])
    .maybeSingle();
  if (existingError) {
    console.error("Unable to check merchant subscription status.");
    return { error: "We could not check your subscription. Please retry." };
  }
  if (existing?.status === "active" || existing?.status === "past_due") {
    return { message: "Your merchant plan is already active. Open Merchant Studio to continue." };
  }
  if (existing?.status === "pending") {
    if (existing.plan_key !== planKey) {
      return {
        error: "A payment is already in progress for a different plan. Check its status before selecting another plan.",
        reference: existing.paystack_reference,
      };
    }
    if (typeof existing.checkout_url === "string") {
      return { authorizationUrl: existing.checkout_url };
    }
    return {
      error: "Your payment is still being prepared. Check its status before trying again.",
      reference: existing.paystack_reference,
    };
  }

  const reference = `spm_sub_${randomUUID().replace(/-/g, "")}`;
  const { error: insertError } = await admin.from("merchant_subscriptions").insert({
    vendor_id: user.id,
    plan_key: plan.key,
    paystack_plan_code: plan.planCode,
    paystack_reference: reference,
    amount_kobo: plan.amountKobo,
    currency: "NGN",
    status: "pending",
  });
  if (insertError) {
    console.error("Unable to prepare merchant subscription checkout.");
    return { error: "We could not prepare your subscription. Please retry." };
  }

  try {
    const authorizationUrl = await initializePaystackSubscription({
      email: user.email,
      amountKobo: plan.amountKobo,
      reference,
      planCode: plan.planCode,
      planKey,
    });
    const { error: checkoutUrlError } = await admin
      .from("merchant_subscriptions")
      .update({ checkout_url: authorizationUrl, updated_at: new Date().toISOString() })
      .eq("paystack_reference", reference)
      .eq("status", "pending");
    if (checkoutUrlError) {
      console.error("Unable to save merchant subscription checkout URL.");
      return {
        error: "Checkout is ready but could not be saved. Check payment status before retrying.",
        reference,
      };
    }
    return { authorizationUrl };
  } catch (error) {
    if (error instanceof PaystackApiError) {
      if (error.definitive || error.configurationError) {
        const { error: failError } = await admin.rpc("fail_merchant_subscription_payment", {
          p_reference: reference,
        });
        if (failError) console.error("Unable to close rejected merchant subscription checkout.");
      }
      if (error.configurationError) {
        return {
          error: "Subscription checkout is not configured for this environment. Contact support before retrying.",
        };
      }
      if (error.definitive) {
        return { error: "Paystack could not start this payment. Your plan was not activated; please retry." };
      }
      console.error("Paystack subscription checkout could not be confirmed.");
      return {
        error: "We could not confirm whether checkout started. Check payment status before retrying.",
        reference,
      };
    }
    console.error("Unexpected error while starting merchant subscription checkout.");
    return {
      error: "We could not confirm whether checkout started. Check payment status before retrying.",
      reference,
    };
  }
}
