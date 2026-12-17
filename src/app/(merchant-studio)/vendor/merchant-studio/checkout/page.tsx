import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { getVendorWorkspace } from "@/lib/vendor-workspace";
import { PaystackApiError, verifyPaystackTransaction } from "@/lib/payments/paystack";
import "../../../../../components/merchant-studio.css";

type CheckoutResult = "failed" | "pending" | "unavailable" | "configuration-error";
type CheckoutPageProps = {
  searchParams: Promise<{ reference?: string }>;
};

export const instant = false;

const referencePattern = /^spm_sub_[a-f0-9]{32}$/;

export default function MerchantSubscriptionCheckoutPage(props: CheckoutPageProps) {
  return (
    <Suspense fallback={<main className="merchant-subscription-checkout"><p role="status">Checking subscription payment…</p></main>}>
      <MerchantSubscriptionCheckoutContent {...props} />
    </Suspense>
  );
}

async function MerchantSubscriptionCheckoutContent({ searchParams }: CheckoutPageProps) {
  await connection();
  const { reference } = await searchParams;
  const vendor = await getVendorWorkspace();
  if (!reference || !referencePattern.test(reference)) {
    return <CheckoutResultView result="failed" />;
  }

  const supabase = await createClient();
  const { data: subscription, error: subscriptionError } = await supabase
    .from("merchant_subscriptions")
    .select("status, approval_status")
    .eq("vendor_id", vendor.userId)
    .eq("paystack_reference", reference)
    .maybeSingle();
  if (subscriptionError) {
    console.error("Unable to load merchant subscription payment status.");
    return <CheckoutResultView result="unavailable" reference={reference} />;
  }
  if (!subscription) return <CheckoutResultView result="failed" />;
  if (subscription.approval_status && subscription.approval_status !== "awaiting_payment") {
    redirect("/vendor/merchant-studio/subscription");
  }
  if (subscription.status === "active") redirect("/vendor/merchant-studio");
  if (
    subscription.status !== "pending" &&
    !(subscription.status === "cancelled" && subscription.approval_status === "awaiting_payment")
  ) return <CheckoutResultView result="failed" />;

  let result: CheckoutResult = "pending";
  let paymentConfirmed = false;
  try {
    const transaction = await verifyPaystackTransaction(reference);
    if (transaction.status === "success") {
      const admin = createAdminClient();
      const { data: confirmation, error: confirmationError } = await admin.rpc(
        "confirm_merchant_subscription_payment_v2",
        {
          p_reference: reference,
          p_amount_kobo: transaction.amount,
          p_currency: transaction.currency,
          p_provider_customer_code: transaction.customer?.customer_code ?? null,
          p_provider_subscription_code: transaction.subscription?.subscription_code ?? null,
          p_authorization_code: transaction.authorization?.reusable === true
            ? transaction.authorization.authorization_code ?? null : null,
          p_paid_at: transaction.paid_at ?? transaction.transaction_date ?? null,
        },
      );
      if (confirmationError) {
        console.error("Unable to confirm verified merchant subscription payment.");
        result = "unavailable";
      } else if (
        typeof confirmation === "object" &&
        confirmation !== null &&
        "status" in confirmation &&
        (confirmation.status === "active" || confirmation.status === "order_received" ||
          confirmation.status === "in_progress" || confirmation.status === "activated" ||
          confirmation.status === "refund_pending")
      ) {
        paymentConfirmed = true;
      } else {
        result = "unavailable";
      }
    } else if (transaction.status === "failed" || transaction.status === "abandoned") {
      result = await markPaymentFailed(reference) ? "failed" : "unavailable";
    }
  } catch (error) {
    if (error instanceof PaystackApiError && error.definitive) {
      result = await markPaymentFailed(reference) ? "failed" : "unavailable";
    } else if (error instanceof PaystackApiError && error.configurationError) {
      result = "configuration-error";
    } else {
      console.error("Unable to verify merchant subscription payment.");
      result = "unavailable";
    }
  }

  if (paymentConfirmed) redirect("/vendor/merchant-studio");
  return <CheckoutResultView reference={reference} result={result} />;
}

async function markPaymentFailed(reference: string) {
  const admin = createAdminClient();
  const { error } = await admin.rpc("fail_merchant_subscription_payment", {
    p_reference: reference,
  });
  if (error) console.error("Unable to record failed merchant subscription payment.");
  return !error;
}

function CheckoutResultView({ result, reference }: { result: CheckoutResult; reference?: string }) {
  const content = {
    failed: {
      title: "Payment not completed",
      message: "Paystack did not complete this subscription payment. Your plan has not been activated.",
    },
    pending: {
      title: "Payment is still processing",
      message: "We have not received a final payment status yet. Check again shortly; do not pay twice while the status is pending.",
    },
    unavailable: {
      title: "We could not confirm payment yet",
      message: "Your subscription payment is preserved. Check this page again shortly before trying to pay again.",
    },
    "configuration-error": {
      title: "Payment status cannot be checked yet",
      message: "Subscription payment verification is not configured in this environment. Contact support before retrying.",
    },
  }[result];

  return (
    <main className="merchant-subscription-checkout">
      <p className="merchant-studio-current-status">SpaciMore subscription</p>
      <h1>{content.title}</h1>
      <p>{content.message}</p>
      <div className="merchant-subscription-checkout-links">
        {(result === "pending" || result === "unavailable" || result === "configuration-error") && reference ? (
          <Link href={`/vendor/merchant-studio/checkout?reference=${encodeURIComponent(reference)}`}>
            Check payment status
          </Link>
        ) : null}
        <Link href="/vendor/merchant-studio">Go to Merchant Studio</Link>
      </div>
    </main>
  );
}
