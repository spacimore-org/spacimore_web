import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { dispatchCustomerNotifications } from "@/lib/customer-notifications";
import { isValidPaystackSignature, verifyPaystackTransaction } from "@/lib/payments/paystack";

const orderReferencePattern = /^spm_[a-f0-9]{32}$/i;
const subscriptionReferencePattern = /^spm_sub_[a-f0-9]{32}$/;
const renewalReferencePattern = /^spm_renew_[a-f0-9]{32}_\d{14}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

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

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody) as unknown;
  } catch {
    return NextResponse.json({ error: "Invalid webhook payload." }, { status: 400 });
  }

  if (!isRecord(payload)) {
    return NextResponse.json({ error: "Invalid webhook payload." }, { status: 400 });
  }
  const event = payload.event;
  const data = isRecord(payload.data) ? payload.data : null;
  if (event === "subscription.create") {
    const customer = data && isRecord(data.customer) ? data.customer : null;
    const plan = data && isRecord(data.plan) ? data.plan : null;
    const nestedSubscription = data && isRecord(data.subscription) ? data.subscription : null;
    const customerCode = customer?.customer_code;
    const planCode = plan?.plan_code;
    const subscriptionCode = data?.subscription_code ?? nestedSubscription?.subscription_code;
    if (
      typeof customerCode !== "string" ||
      typeof planCode !== "string" ||
      typeof subscriptionCode !== "string"
    ) {
      return NextResponse.json({ received: true });
    }

    const admin = createAdminClient();
    const { error } = await admin.rpc("link_merchant_subscription_provider", {
      p_customer_code: customerCode,
      p_plan_code: planCode,
      p_subscription_code: subscriptionCode,
    });
    if (error) {
      console.error("Unable to link Paystack merchant subscription.");
      return NextResponse.json({ error: "Subscription update could not be recorded." }, { status: 500 });
    }
    return NextResponse.json({ received: true });
  }

  if (event === "subscription.disable" || event === "invoice.payment_failed") {
    const nestedSubscription = data && isRecord(data.subscription) ? data.subscription : null;
    const subscriptionCode = data?.subscription_code ?? nestedSubscription?.subscription_code;
    if (typeof subscriptionCode !== "string") {
      return NextResponse.json({ received: true });
    }

    const admin = createAdminClient();
    const { error } = await admin.rpc("set_merchant_subscription_provider_status", {
      p_subscription_code: subscriptionCode,
      p_status: event === "subscription.disable" ? "cancelled" : "past_due",
    });
    if (error) {
      console.error("Unable to update Paystack merchant subscription status.");
      return NextResponse.json({ error: "Subscription update could not be recorded." }, { status: 500 });
    }
    return NextResponse.json({ received: true });
  }

  if (event !== "charge.success") {
    return NextResponse.json({ received: true });
  }

  const reference = data?.reference;
  if (typeof reference !== "string") {
    return NextResponse.json({ error: "Invalid payment reference." }, { status: 400 });
  }

  try {
    const transaction = await verifyPaystackTransaction(reference);
    if (transaction.status !== "success") {
      return NextResponse.json({ error: "Payment is not yet verified as successful." }, { status: 503 });
    }

    const supabase = createAdminClient();
    if (subscriptionReferencePattern.test(reference)) {
      const { error } = await supabase.rpc("confirm_merchant_subscription_payment_v2", {
        p_reference: reference,
        p_amount_kobo: transaction.amount,
        p_currency: transaction.currency,
        p_provider_customer_code: transaction.customer?.customer_code ?? null,
        p_provider_subscription_code: transaction.subscription?.subscription_code ?? null,
        p_authorization_code: transaction.authorization?.reusable === true
          ? transaction.authorization.authorization_code ?? null : null,
        p_paid_at: transaction.paid_at ?? transaction.transaction_date ?? null,
      });
      if (error) {
        console.error("Unable to record verified merchant subscription payment.");
        return NextResponse.json({ error: "Subscription payment could not be recorded." }, { status: 500 });
      }
      return NextResponse.json({ received: true });
    }
    if (renewalReferencePattern.test(reference)) {
      const { error } = await supabase.rpc("record_merchant_subscription_renewal_v2", {
        p_reference: reference,
        p_amount_kobo: transaction.amount,
        p_currency: transaction.currency,
        p_paid_at: transaction.paid_at ?? transaction.transaction_date ?? null,
      });
      if (error) {
        console.error("Unable to record verified merchant subscription renewal.");
        return NextResponse.json({ error: "Subscription renewal could not be recorded." }, { status: 500 });
      }
      return NextResponse.json({ received: true });
    }

    if (!orderReferencePattern.test(reference)) {
      const customerCode = transaction.customer?.customer_code;
      const planCode = typeof transaction.plan === "string"
        ? transaction.plan
        : transaction.plan?.plan_code;
      const providerSubscriptionCode = transaction.subscription?.subscription_code;
      if (typeof planCode === "string" && (typeof customerCode === "string" || typeof providerSubscriptionCode === "string")) {
        const { error } = await supabase.rpc("record_merchant_subscription_renewal", {
          p_customer_code: customerCode ?? null,
          p_plan_code: planCode,
          p_subscription_code: providerSubscriptionCode ?? null,
          p_amount_kobo: transaction.amount,
          p_currency: transaction.currency,
        });
        if (error) {
          console.error("Unable to record verified merchant subscription renewal.");
          return NextResponse.json({ error: "Subscription payment could not be recorded." }, { status: 500 });
        }
      }
      return NextResponse.json({ received: true });
    }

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
