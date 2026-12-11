import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { dispatchCustomerNotifications } from "@/lib/customer-notifications";
import { isValidPaystackSignature, verifyPaystackTransaction } from "@/lib/payments/paystack";

const referencePattern = /^spm_[a-f0-9]{32}$/i;

export async function POST(request: Request) {
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > 64 * 1024) {
    return NextResponse.json({ error: "Webhook payload is too large." }, { status: 413 });
  }

  const rawBody = await request.text();
  let validSignature: boolean;
  try {
    validSignature = isValidPaystackSignature(rawBody, request.headers.get("x-paystack-signature"));
  } catch (error) {
    console.error("Paystack webhook signature validation is not configured.", error);
    return NextResponse.json({ error: "Webhook validation is unavailable." }, { status: 500 });
  }
  if (!validSignature) {
    return NextResponse.json({ error: "Invalid webhook signature." }, { status: 401 });
  }

  let payload: { event?: unknown; data?: { reference?: unknown } };
  try {
    payload = JSON.parse(rawBody) as typeof payload;
  } catch {
    return NextResponse.json({ error: "Invalid webhook payload." }, { status: 400 });
  }

  if (payload.event !== "charge.success") {
    return NextResponse.json({ received: true });
  }

  const reference = payload.data?.reference;
  if (typeof reference !== "string" || !referencePattern.test(reference)) {
    return NextResponse.json({ error: "Invalid payment reference." }, { status: 400 });
  }

  try {
    const transaction = await verifyPaystackTransaction(reference);
    if (transaction.status !== "success") {
      return NextResponse.json({ error: "Payment is not yet verified as successful." }, { status: 503 });
    }

    const supabase = createAdminClient();
    const { error } = await supabase.rpc("confirm_paystack_payment", {
      p_reference: reference,
      p_amount_kobo: transaction.amount,
      p_currency: transaction.currency,
    });
    if (error) {
      console.error("Unable to record verified Paystack webhook payment.", error);
      return NextResponse.json({ error: "Payment confirmation could not be recorded." }, { status: 500 });
    }
    try {
      await dispatchCustomerNotifications();
    } catch (notificationError) {
      console.error("Payment was recorded, but customer email dispatch failed.", notificationError);
    }
  } catch (error) {
    console.error("Unable to process Paystack webhook.", error);
    return NextResponse.json({ error: "Payment verification is temporarily unavailable." }, { status: 503 });
  }

  return NextResponse.json({ received: true });
}
