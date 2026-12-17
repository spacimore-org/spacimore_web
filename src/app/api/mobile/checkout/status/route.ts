import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { dispatchCustomerNotifications } from "@/lib/customer-notifications";
import { PaystackApiError, verifyPaystackTransaction } from "@/lib/payments/paystack";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSupabaseEnv } from "@/lib/supabase/env";

const referencePattern = /^spm_[a-f0-9]{32}$/i;

export async function POST(request: Request) {
  const authorization = request.headers.get("authorization") ?? "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
  if (!token) return NextResponse.json({ error: "Sign in to check payment." }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid payment status request." }, { status: 400 });
  }
  if (
    typeof body !== "object" || body === null || !("reference" in body) ||
    typeof body.reference !== "string" || !referencePattern.test(body.reference)
  ) {
    return NextResponse.json({ error: "Invalid payment reference." }, { status: 400 });
  }
  const reference = body.reference;
  const { url, publishableKey } = getSupabaseEnv();
  const supabase = createSupabaseClient(url, publishableKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: auth, error: authError } = await supabase.auth.getUser(token);
  if (authError || !auth.user) {
    return NextResponse.json({ error: "Your session expired. Sign in again." }, { status: 401 });
  }
  const { data: order, error: orderError } = await supabase
    .from("orders")
    .select("id,payment_status,stock_conflict")
    .eq("paystack_reference", reference)
    .eq("buyer_id", auth.user.id)
    .maybeSingle();
  if (orderError) {
    console.error("Unable to load mobile payment status.", orderError);
    return NextResponse.json({ error: "Payment status is unavailable." }, { status: 503 });
  }
  if (!order) return NextResponse.json({ error: "Order not found." }, { status: 404 });

  if (order.payment_status !== "pending") {
    return NextResponse.json({ orderId: order.id, paymentStatus: order.payment_status, stockConflict: order.stock_conflict });
  }

  try {
    const transaction = await verifyPaystackTransaction(reference);
    if (transaction.status === "success") {
      const { data, error } = await createAdminClient().rpc("confirm_paystack_payment", {
        p_reference: reference,
        p_amount_kobo: transaction.amount,
        p_currency: transaction.currency,
      });
      if (error || !data || data.payment_status !== "paid") {
        console.error("Unable to confirm mobile payment.", error);
        return NextResponse.json({ error: "Payment confirmation is unavailable. Check again." }, { status: 503 });
      }
      try {
        await dispatchCustomerNotifications();
      } catch (notificationError) {
        console.error("Payment was confirmed, but customer email dispatch failed.", notificationError);
      }
      return NextResponse.json({ orderId: order.id, paymentStatus: "paid", stockConflict: data.stock_conflict });
    }
    if (transaction.status === "failed" || transaction.status === "abandoned") {
      const { error } = await supabase.rpc("fail_checkout_payment", {
        p_reference: reference,
        p_reason: "Paystack reports that payment was not completed.",
      });
      if (error) {
        console.error("Unable to record failed mobile payment.", error);
        return NextResponse.json({ error: "Payment status is unavailable. Check again." }, { status: 503 });
      }
      // Re-read in case the payment was confirmed concurrently by the webhook.
      const { data: updated, error: readError } = await supabase
        .from("orders")
        .select("payment_status,stock_conflict")
        .eq("id", order.id)
        .eq("buyer_id", auth.user.id)
        .single();
      if (readError || !updated) {
        console.error("Unable to reload mobile payment status.", readError);
        return NextResponse.json({ error: "Payment status is unavailable. Check again." }, { status: 503 });
      }
      return NextResponse.json({ orderId: order.id, paymentStatus: updated.payment_status, stockConflict: updated.stock_conflict });
    }
    return NextResponse.json({ orderId: order.id, paymentStatus: "pending", stockConflict: false });
  } catch (error) {
    console.error("Unable to verify mobile payment.", error);
    const message = error instanceof PaystackApiError && error.configurationError
      ? "Payment verification is not configured."
      : "Payment status is unavailable. Check again before retrying.";
    return NextResponse.json({ error: message }, { status: 503 });
  }
}
