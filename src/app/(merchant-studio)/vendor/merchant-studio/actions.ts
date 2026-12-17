"use server";

import { randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { isMerchantPlanKey } from "@/lib/merchant-plans";
import { getMerchantPlanPaymentDetails } from "@/lib/payments/merchant-subscriptions";
import { initializeMerchantSubscriptionPayment, PaystackApiError } from "@/lib/payments/paystack";
import { revalidatePath } from "next/cache";
import { getMerchantWarehousingAccess } from "@/lib/merchant-warehousing";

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
    .select("plan_key, status, checkout_url, paystack_reference, approval_status")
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
    if (existing.approval_status && existing.approval_status !== "awaiting_payment") {
      return { message: "Your payment is confirmed. Your subscription is awaiting review." };
    }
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
    approval_status: "awaiting_payment",
  });
  if (insertError) {
    console.error("Unable to prepare merchant subscription checkout.");
    return { error: "We could not prepare your subscription. Please retry." };
  }

  try {
    const authorizationUrl = await initializeMerchantSubscriptionPayment({
      email: user.email,
      amountKobo: plan.amountKobo,
      reference,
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

export async function manageMerchantSubscription(formData: FormData): Promise<void> {
  const action = formData.get("action");
  const planKey = formData.get("planKey");
  if (action !== "cancel" && action !== "upgrade") {
    throw new Error("Invalid subscription action.");
  }
  if (action === "upgrade" && !isMerchantPlanKey(planKey)) {
    throw new Error("Select a valid upgrade plan.");
  }

  const supabase = await createClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError) throw authError;
  if (
    !authData.user ||
    authData.user.user_metadata.account_role !== "seller" ||
    authData.user.user_metadata.account_verified !== true
  ) {
    throw new Error("A verified merchant account is required to manage a subscription.");
  }
  const { error } = await supabase.rpc("vendor_manage_merchant_subscription", {
    p_action: action,
    p_plan_key: action === "upgrade" ? planKey : null,
  });
  if (error) {
    console.error("Unable to manage merchant subscription.", error);
    throw new Error("The subscription could not be updated. Refresh and retry.");
  }
  revalidatePath("/vendor/merchant-studio");
  revalidatePath("/vendor/merchant-studio/subscription");
}

export type CreateInboundState = {
  error?: string;
  message?: string;
  reference?: string;
};

export async function createInboundShipment(
  _previousState: CreateInboundState,
  formData: FormData,
): Promise<CreateInboundState> {
  const { supabase, tier } = await getMerchantWarehousingAccess("premium");
  if (tier !== "premium") return { error: "SFS Premium Merchant tier required." };

  const weightValue = String(formData.get("declaredWeight") ?? "").trim();
  const weight = Number(weightValue);
  if (!/^(?:\d+(?:\.\d{1,3})?|\d*\.\d{1,3})$/.test(weightValue) || !Number.isFinite(weight) || weight < 0 || weight > 100000) {
    return { error: "Enter a valid declared weight in kilograms." };
  }
  const notes = String(formData.get("notes") ?? "").trim();
  if (notes.length > 1000) return { error: "Notes are limited to 1000 characters." };

  const skuLines = String(formData.get("items") ?? "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (!skuLines.length) return { error: "Add at least one expected SKU and quantity." };

  const items = skuLines.map((line) => {
    const match = /^(.+?)\s*[|:,]\s*(\d{1,7})$/.exec(line);
    if (!match) throw new Error("Use one line per SKU, for example SKU-001 | 25.");
    const sku = match[1].trim();
    const quantity = Number(match[2]);
    if (sku.length > 120 || quantity < 1 || quantity > 1000000) {
      throw new Error("Use a valid SKU and quantity.");
    }
    return { sku, quantity };
  });

  const { data, error } = await supabase.rpc("merchant_create_inbound_shipment", {
    p_declared_weight_kg: weight,
    p_notes: notes,
    p_items: items,
  });
  if (error) return { error: "We could not create the inbound shipment. Verify your details and tier." };
  if (typeof data !== "object" || data === null) return { error: "The inbound shipment result was unavailable." };
  const result = data as Record<string, unknown>;
  revalidatePath("/vendor/merchant-studio/inbound");
  revalidatePath("/vendor/merchant-studio");
  return {
    message: "Inbound shipment request submitted.",
    reference: typeof result.reference_number === "string" ? result.reference_number : undefined,
  };
}
