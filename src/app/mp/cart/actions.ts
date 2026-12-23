"use server";

import { randomUUID } from "node:crypto";
import { isAuthSessionMissingError } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { initializePaystackTransaction, PaystackApiError } from "@/lib/payments/paystack";

export type CheckoutState = {
  error?: string;
  errorCode?: "authentication_required";
  authorizationUrl?: string;
  reference?: string;
};

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function readText(formData: FormData, key: string, maxLength: number) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function failCheckout(supabase: Awaited<ReturnType<typeof createClient>>, reference: string, reason: string) {
  return supabase.rpc("fail_checkout_payment", {
    p_reference: reference,
    p_reason: reason,
  });
}

export async function startCheckoutAction(
  _previousState: CheckoutState,
  formData: FormData,
): Promise<CheckoutState> {
  const supabase = await createClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError && !isAuthSessionMissingError(authError)) throw authError;
  const user = authData.user;

  if (!user) {
    return {
      error: "Sign in with a verified shopper account before checking out.",
      errorCode: "authentication_required",
    };
  }
  if (user.user_metadata.account_role !== "buyer") {
    return { error: "Checkout is only available to shopper accounts." };
  }
  if (user.user_metadata.account_verified !== true || !user.email_confirmed_at) {
    return { error: "Verify your shopper account before checking out." };
  }
  if (!user.email) {
    return { error: "Add a confirmed email address to your shopper account before checking out." };
  }

  const fullName = readText(formData, "full_name", 120);
  const phone = readText(formData, "phone", 24);
  const addressLine1 = readText(formData, "address_line_1", 160);
  const addressLine2 = readText(formData, "address_line_2", 160);
  const city = readText(formData, "city", 100);
  const state = readText(formData, "state", 100);
  const country = "Nigeria";
  if (
    fullName.length < 2 ||
    addressLine1.length < 4 ||
    !city ||
    !state
  ) {
    return { error: "Enter a valid recipient name, phone number, street address, city and state." };
  }
  if (!/^[0-9]{11}$/.test(phone)) {
    return { error: "Enter an 11-digit Nigerian phone number, for example 08122025500." };
  }

  const rawItems = readText(formData, "items", 30000);
  const voucherCode = readText(formData, "voucher_code", 32);
  let submittedItems: unknown;
  try {
    submittedItems = JSON.parse(rawItems);
  } catch {
    return { error: "Your cart could not be read. Refresh the page and try again." };
  }
  if (!Array.isArray(submittedItems) || submittedItems.length < 1 || submittedItems.length > 100) {
    return { error: "Your cart is empty or contains too many products." };
  }

  const quantities = new Map<string, { productId: string; quantity: number; variantId?: string; color?: string; size?: string }>();
  for (const item of submittedItems) {
    if (
      !item ||
      typeof item !== "object" ||
      !("productId" in item) ||
      !("quantity" in item) ||
      typeof item.productId !== "string" ||
      !uuidPattern.test(item.productId) ||
      typeof item.quantity !== "number" ||
      !Number.isInteger(item.quantity) ||
      item.quantity < 1 ||
      item.quantity > 100 ||
      ("variant_id" in item && item.variant_id !== undefined && (typeof item.variant_id !== "string" || !uuidPattern.test(item.variant_id))) ||
      ("color" in item && item.color !== undefined && (typeof item.color !== "string" || item.color.length > 40)) ||
      ("size" in item && item.size !== undefined && (typeof item.size !== "string" || item.size.length > 40))
    ) {
      return { error: "Your cart contains an invalid product or quantity. Refresh and try again." };
    }
    const color = typeof item.color === "string" ? item.color : undefined;
    const size = typeof item.size === "string" ? item.size : undefined;
    const variantId = typeof item.variant_id === "string" ? item.variant_id : undefined;
    if (variantId && (color || size)) return { error: "Choose either a product variant or legacy options, not both." };
    const selectionKey = JSON.stringify([item.productId, variantId ?? null, color ?? null, size ?? null]);
    const existing = quantities.get(selectionKey);
    const quantity = (existing?.quantity ?? 0) + item.quantity;
    if (quantity > 100) return { error: "A product quantity cannot exceed 100." };
    quantities.set(selectionKey, { productId: item.productId, quantity, variantId, color, size });
  }

  const reference = `spm_${randomUUID().replaceAll("-", "")}`;
  const { data: orderId, error: createError } = await supabase.rpc("create_checkout_order", {
    p_items: [...quantities.values()].map(({ productId, quantity, variantId, color, size }) => ({
      product_id: productId,
      quantity,
      ...(variantId ? { variant_id: variantId } : {}),
      ...(color ? { color } : {}),
      ...(size ? { size } : {}),
    })),
    p_delivery_address: {
      full_name: fullName,
      phone,
      address_line_1: addressLine1,
      address_line_2: addressLine2 || null,
      city,
      state,
      country,
    },
    p_paystack_reference: reference,
  });

  if (createError || typeof orderId !== "string") {
    if (createError?.code === "P0002") {
      return { error: "One or more products or selected options are no longer available. Review your cart." };
    }

    if (voucherCode) {
      const { data: voucherResult, error: voucherError } = await supabase.rpc("apply_customer_voucher", {
        p_order_id: orderId,
        p_code: voucherCode,
      });
      if (voucherError) {
        await failCheckout(supabase, reference, "The voucher could not be applied.");
        const message = voucherError.code === "P0002"
          ? "This voucher is invalid or inactive."
          : voucherError.code === "22023"
            ? "This voucher is not eligible for your cart."
            : "The voucher could not be applied. Please remove it and try again.";
        return { error: message };
      }
      if (!voucherResult) {
        await failCheckout(supabase, reference, "The voucher could not be applied.");
        return { error: "The voucher could not be applied. Please try again." };
      }
    }
    console.error("Unable to create checkout order.", createError);
    return { error: "Your order could not be prepared. Please try again." };
  }

  const { data: order, error: orderError } = await supabase
    .from("orders")
    .select("total_kobo, currency")
    .eq("id", orderId)
    .eq("buyer_id", user.id)
    .maybeSingle();

  const amountKobo = Number(order?.total_kobo);
  if (
    orderError ||
    !order ||
    order.currency !== "NGN" ||
    !Number.isSafeInteger(amountKobo) ||
    amountKobo < 1
  ) {
    console.error("Unable to read the prepared checkout order.", orderError);
    const { error: failError } = await failCheckout(supabase, reference, "Checkout could not be prepared.");
    if (failError) console.error("Unable to close the unprepared checkout order.", failError);
    return { error: "Your order total could not be verified. Please try again." };
  }

  try {
    const authorizationUrl = await initializePaystackTransaction({
      email: user.email,
      amountKobo,
      reference,
      orderId,
    });
    return { authorizationUrl };
  } catch (error) {
    console.error("Unable to initialize Paystack checkout.", error);
    if (error instanceof PaystackApiError && (error.definitive || error.configurationError)) {
      const { error: failError } = await failCheckout(supabase, reference, "Paystack could not initialize payment.");
      if (failError) console.error("Unable to record Paystack initialization failure.", failError);
      if (error.configurationError) {
        return {
          error: "Paystack checkout is not configured. Add your Paystack test secret to .env.local and restart the dev server. Your cart is unchanged.",
        };
      }
      return { error: "Paystack could not start the payment. Your cart is unchanged; please try again." };
    }
    return {
      error: "We could not confirm whether checkout started. Check payment status before retrying.",
      reference,
    };
  }
}
