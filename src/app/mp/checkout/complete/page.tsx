import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { dispatchCustomerNotifications } from "@/lib/customer-notifications";
import { PaystackApiError, verifyPaystackTransaction } from "@/lib/payments/paystack";
import { CheckoutResultActions } from "./result-actions";
import "../../../marketplace.css";

type CheckoutResult = "paid" | "stock-conflict" | "failed" | "pending" | "unavailable" | "configuration-error";
type CheckoutCompletePageProps = {
  searchParams: Promise<{ reference?: string }>;
};

const referencePattern = /^spm_[a-f0-9]{32}$/i;

function isDefinitivePaystackTransactionFailure(error: unknown) {
  return error instanceof PaystackApiError
    ? error.definitive
    : typeof error === "object" &&
      error !== null &&
      "statusCode" in error &&
      (error.statusCode === 400 || error.statusCode === 404 || error.statusCode === 422);
}

export default function CheckoutCompletePage(props: CheckoutCompletePageProps) {
  return (
    <Suspense fallback={<main className="checkout-result-page"><p role="status">Checking payment status…</p></main>}>
      <CheckoutCompleteContent {...props} />
    </Suspense>
  );
}

async function CheckoutCompleteContent({ searchParams }: CheckoutCompletePageProps) {
  await connection();
  const { reference } = await searchParams;
  const supabase = await createClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError) throw authError;
  if (!authData.user) {
    return (
      <main className="checkout-result-page">
        <h1>Sign in to check your order</h1>
        <p>Payment details are only shown to the shopper who placed the order.</p>
        <Link href="/login">Sign in</Link>
      </main>
    );
  }
  if (!reference || !referencePattern.test(reference)) {
    return (
      <main className="checkout-result-page">
        <h1>Payment reference not found</h1>
        <p>Return to your cart to start a checkout.</p>
        <Link href="/mp/cart">Back to cart</Link>
      </main>
    );
  }

  const { data: order, error: orderError } = await supabase
    .from("orders")
    .select("id, buyer_id, total_kobo, currency, payment_status, stock_conflict")
    .eq("paystack_reference", reference)
    .eq("buyer_id", authData.user.id)
    .maybeSingle();

  if (orderError) {
    console.error("Unable to load checkout result order.", orderError);
    return <CheckoutResultView reference={reference} result="unavailable" />;
  }
  if (!order) {
    return (
      <main className="checkout-result-page">
        <h1>Order not found</h1>
        <p>This payment reference is not linked to your shopper account.</p>
        <Link href="/mp/cart">Return to cart</Link>
      </main>
    );
  }

  let result: CheckoutResult = "pending";
  if (order.payment_status === "paid") {
    result = order.stock_conflict ? "stock-conflict" : "paid";
  } else if (order.payment_status === "failed") {
    result = "failed";
  } else {
    try {
      const transaction = await verifyPaystackTransaction(reference);
      if (transaction.status === "success") {
        const admin = createAdminClient();
        const { data: confirmation, error: confirmationError } = await admin.rpc("confirm_paystack_payment", {
          p_reference: reference,
          p_amount_kobo: transaction.amount,
          p_currency: transaction.currency,
        });
        if (confirmationError) {
          console.error("Unable to confirm verified Paystack payment.", confirmationError);
          result = "unavailable";
        } else {
          const confirmationData = confirmation as { payment_status?: string; stock_conflict?: boolean } | null;
          if (confirmationData?.payment_status !== "paid") {
            result = "unavailable";
          } else {
            result = confirmationData.stock_conflict ? "stock-conflict" : "paid";
            try {
              await dispatchCustomerNotifications();
            } catch (notificationError) {
              console.error("Payment was confirmed, but customer email dispatch failed.", notificationError);
            }
          }
        }
      } else if (transaction.status === "failed" || transaction.status === "abandoned") {
        const { error: failError } = await supabase.rpc("fail_checkout_payment", {
          p_reference: reference,
          p_reason: "Paystack reports that payment was not completed.",
        });
        if (failError) {
          console.error("Unable to record failed Paystack payment.", failError);
          result = "unavailable";
        } else {
          result = "failed";
        }
      }
    } catch (error) {
      console.error("Unable to verify Paystack payment on the return page.", error);
      if (isDefinitivePaystackTransactionFailure(error)) {
        const { error: failError } = await supabase.rpc("fail_checkout_payment", {
          p_reference: reference,
          p_reason: "Paystack could not find a transaction for this reference.",
        });
        if (failError) {
          console.error("Unable to close checkout with no Paystack transaction.", failError);
          result = "unavailable";
        } else {
          result = "failed";
        }
      } else if (error instanceof PaystackApiError && error.configurationError) {
        result = "configuration-error";
      } else {
        result = "unavailable";
      }
    }
  }

  return (
    <CheckoutResultView
      orderId={order.id}
      reference={reference}
      result={result}
      total={(Number(order.total_kobo) / 100).toLocaleString("en-NG", { style: "currency", currency: "NGN" })}
    />
  );
}

function CheckoutResultView({
  orderId,
  reference,
  result,
  total,
}: {
  orderId?: string;
  reference?: string;
  result: CheckoutResult;
  total?: string;
}) {
  const content = {
    paid: {
      title: "Payment confirmed",
      message: "Your payment was verified with Paystack and your order is recorded.",
    },
    "stock-conflict": {
      title: "Payment received — order needs review",
      message: "Payment is verified, but stock changed during checkout. Our team needs to review fulfillment or a refund.",
    },
    failed: {
      title: "Payment not completed",
      message: "Paystack did not complete this payment. Your cart has not been cleared; you can review it and try again.",
    },
    pending: {
      title: "Payment is still processing",
      message: "We have not received a final payment status yet. Refresh this page in a moment; do not pay again while the status is pending.",
    },
    unavailable: {
      title: "We could not confirm payment yet",
      message: "Your order is preserved. Refresh this page shortly before trying to pay again.",
    },
    "configuration-error": {
      title: "Payment status cannot be checked yet",
      message: "Paystack is not configured in this environment. Add the Paystack secret for this environment, restart the app, and check this reference again before retrying.",
    },
  }[result];

  return (
    <main className="checkout-result-page">
      {result === "paid" || result === "stock-conflict" ? <CheckoutResultActions /> : null}
      <p className="checkout-result-eyebrow">SpaciMore checkout</p>
      <h1>{content.title}</h1>
      <p>{content.message}</p>
      {orderId ? <p>Order reference: <code>{orderId.slice(0, 8)}</code></p> : null}
      {total ? <p>Order total: <strong>{total}</strong></p> : null}
      <div className="checkout-result-links">
        {(result === "pending" || result === "unavailable" || result === "configuration-error") && reference
          ? <Link href={`/mp/checkout/complete?reference=${encodeURIComponent(reference)}`}>Check payment status</Link>
          : null}
        <Link href="/mp">Continue shopping</Link>
      </div>
    </main>
  );
}
