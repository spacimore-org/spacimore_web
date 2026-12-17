"use client";

import Image from "next/image";
import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { beginMerchantSubscription, manageMerchantSubscription, type MerchantSubscriptionActionState } from "@/app/(merchant-studio)/vendor/merchant-studio/actions";
import { MERCHANT_PLANS, type MerchantPlanKey, type MerchantSubscriptionSummary } from "@/lib/merchant-plans";
import "./merchant-studio.css";

const subscriptionPlans = Object.values(MERCHANT_PLANS);
const initialActionState: MerchantSubscriptionActionState = {};
const planDescriptions: Record<MerchantPlanKey, string> = {
  passive: "Merchant-managed picking and packing, with SpaciMore storage and inventory tracking.",
  active: "SpaciMore storage, picking, packing and warehouse fulfilment through to dispatch.",
  full: "Multi-hub storage and distribution with inventory allocation and stock transfers.",
  premium: "Hands-free inbound stock receiving, QC, barcode/SKU registration and fulfilment.",
};

export function MerchantStudio({
  subscription,
  paidPeriodEnd = null,
  daysRemaining = null,
}: {
  subscription: MerchantSubscriptionSummary | null;
  paidPeriodEnd?: string | null;
  daysRemaining?: number | null;
}) {
  const [selectedPlan, setSelectedPlan] = useState<MerchantPlanKey | null>(null);
  const [actionState, formAction, isPending] = useActionState(
    beginMerchantSubscription,
    initialActionState,
  );

  useEffect(() => {
    if (actionState.authorizationUrl) {
      window.location.assign(actionState.authorizationUrl);
    }
  }, [actionState.authorizationUrl]);

  if (subscription && ["pending", "active", "past_due"].includes(subscription.status)) {
    const plan = MERCHANT_PLANS[subscription.planKey];
    const statusLabel = subscription.status === "active"
      ? "Active"
      : subscription.status === "past_due"
        ? "Payment issue"
        : subscription.status === "pending"
          ? "Payment pending"
          : subscription.status === "expired"
            ? "Expired"
            : subscription.status === "cancelled"
              ? "Cancelled"
              : "Failed";
    const approvalLabel = subscription.approvalStatus === "order_received"
      ? "Order received — awaiting review"
      : subscription.approvalStatus === "in_progress"
        ? "In progress — operations review"
        : subscription.approvalStatus === "refund_pending"
          ? "Refund in progress"
          : subscription.approvalStatus === "refunded"
            ? "Refunded"
            : subscription.approvalStatus === "awaiting_payment"
              ? "Awaiting payment"
              : null;
    return (
      <section aria-labelledby="merchant-studio-plans-title" className="merchant-studio-content">
        <header className="merchant-studio-header">
          <div>
            <h2 id="merchant-studio-plans-title">Your subscription</h2>
            <p>Your Merchant Studio plan and billing status.</p>
          </div>
        </header>
        <div className="merchant-studio-current-plan">
          <Image alt="" height={896} src={plan.image} width={592} />
          <div>
            <p className="merchant-studio-current-status">{statusLabel}</p>
            {approvalLabel ? <p>{approvalLabel}</p> : null}
            <h3>{plan.name}</h3>
            <p>
              {new Intl.NumberFormat("en-NG", {
                style: "currency",
                currency: "NGN",
                maximumFractionDigits: 0,
              }).format(subscription.amountKobo / 100)} per month
            </p>
            {subscription.status === "active" ||
            subscription.approvalStatus === "order_received" ||
            subscription.approvalStatus === "in_progress" ? (
              paidPeriodEnd && daysRemaining !== null ? (
                <p>
                  Paid through {new Intl.DateTimeFormat("en-NG", { dateStyle: "medium", timeZone: "Africa/Lagos" }).format(new Date(paidPeriodEnd))}
                  {" "}({daysRemaining} days remaining)
                </p>
              ) : (
                <p>Payment date is unavailable. Please contact support if this persists.</p>
              )
            ) : null}
            {subscription.status === "pending" ? (
              subscription.approvalStatus === "awaiting_payment" ? (
                <Link href={`/vendor/merchant-studio/checkout?reference=${encodeURIComponent(subscription.reference)}`}>
                  Check payment status
                </Link>
              ) : (
                <p>Your paid request will be activated only after operations approval.</p>
              )
            ) : null}
            {subscription.status === "pending" && subscription.approvalStatus === "awaiting_payment" ? (
              <form action={manageMerchantSubscription}>
                <input name="action" type="hidden" value="cancel" />
                <button
                  onClick={(event) => {
                    if (!window.confirm("Cancel this unpaid subscription request?")) event.preventDefault();
                  }}
                  type="submit"
                >
                  Cancel request
                </button>
              </form>
            ) : null}
            {subscription.status === "pending" && ["order_received", "in_progress"].includes(subscription.approvalStatus ?? "") ? (
              <form action={manageMerchantSubscription}>
                <input name="action" type="hidden" value="cancel" />
                <button
                  onClick={(event) => {
                    if (!window.confirm("Cancel this paid request and submit it for a full refund?")) event.preventDefault();
                  }}
                  type="submit"
                >
                  Cancel request and request full refund
                </button>
              </form>
            ) : null}
            {subscription.status === "active" && subscription.approvalStatus === "activated" ? (
              <>
                <p>{subscription.renewalEnabled ? "Automatic renewal is enabled." : "Automatic renewal is off; access ends on the paid-through date."}</p>
                {subscription.requestedPlanKey ? (
                  <p>
                    Upgrade to {MERCHANT_PLANS[subscription.requestedPlanKey].name} is
                    {" "}{subscription.requestedPlanStatus === "approved" ? "approved and scheduled" : "awaiting operations approval"} for the next renewal.
                  </p>
                ) : null}
                {subscription.renewalEnabled ? (
                  <form action={manageMerchantSubscription}>
                    <input name="action" type="hidden" value="cancel" />
                    <button
                      onClick={(event) => {
                        if (!window.confirm("Turn off renewal? You will keep access until the paid-through date.")) event.preventDefault();
                      }}
                      type="submit"
                    >
                      Opt out of renewal
                    </button>
                  </form>
                ) : null}
                {subscription.renewalEnabled && paidPeriodEnd && daysRemaining !== null ? (
                  <form action={manageMerchantSubscription}>
                    <input name="action" type="hidden" value="upgrade" />
                    <label>
                      Upgrade at next renewal
                      <select defaultValue="" name="planKey" required>
                        <option disabled value="">Choose a higher plan</option>
                        {subscriptionPlans
                          .filter((candidate) =>
                            ["passive", "active", "full", "premium"].indexOf(candidate.key) >
                            ["passive", "active", "full", "premium"].indexOf(subscription.planKey))
                          .map((candidate) => (
                            <option key={candidate.key} value={candidate.key}>
                              {candidate.name} — {new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 }).format(candidate.amountNaira)} per month
                            </option>
                          ))}
                      </select>
                    </label>
                    <p>
                      Effective date: {new Intl.DateTimeFormat("en-NG", {
                        dateStyle: "medium",
                        timeZone: "Africa/Lagos",
                      }).format(new Date(paidPeriodEnd))}
                    </p>
                    <p>No upgrade charge is taken now. If approved, the higher price applies at the next renewal.</p>
                    <button type="submit">Schedule upgrade</button>
                  </form>
                ) : null}
              </>
            ) : null}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section aria-labelledby="merchant-studio-plans-title" className="merchant-studio-content">
      <header className="merchant-studio-header">
        <div>
          <h2 id="merchant-studio-plans-title">Choose a plan</h2>
          <p>Select the subscription that best fits your fulfillment needs.</p>
        </div>
      </header>
      {subscription?.approvalStatus === "refund_pending" ? (
        <p className="merchant-studio-feedback" role="status">Your full refund is awaiting Paystack processing.</p>
      ) : subscription?.approvalStatus === "refunded" ? (
        <p className="merchant-studio-feedback" role="status">Your full refund has been processed.</p>
      ) : subscription?.status === "expired" ? (
        <p className="merchant-studio-feedback" role="status">Your 30-day subscription period has ended. Choose a plan to subscribe again.</p>
      ) : null}

      <div aria-label="Subscription plans" className="merchant-studio-plans">
        {subscriptionPlans.map((plan, index) => (
          <button
            aria-label={`Select ${plan.name}, ${plan.amountNaira.toLocaleString("en-NG")} naira per month`}
            aria-pressed={selectedPlan === plan.key}
            className={`merchant-studio-plan${selectedPlan === plan.key ? " is-selected" : ""}`}
            key={plan.key}
            onClick={() => setSelectedPlan(plan.key)}
            type="button"
          >
            <Image
              alt=""
              height={896}
              loading={index % 2 === 0 ? "eager" : "lazy"}
              src={plan.image}
              width={592}
            />
            <span className="merchant-studio-plan-description">{planDescriptions[plan.key]}</span>
          </button>
        ))}
      </div>

      {selectedPlan ? (
        <form action={formAction} className="merchant-studio-checkout">
          <input name="planKey" type="hidden" value={selectedPlan} />
          <p aria-live="polite" className="merchant-studio-selection">
            {MERCHANT_PLANS[selectedPlan].name} selected —{" "}
            {new Intl.NumberFormat("en-NG", {
              style: "currency",
              currency: "NGN",
              maximumFractionDigits: 0,
            }).format(MERCHANT_PLANS[selectedPlan].amountNaira)} per month
          </p>
          <button disabled={isPending} type="submit">
            {isPending ? "Starting secure checkout…" : "Continue to secure payment"}
          </button>
          <p className="merchant-studio-billing-note">Your card payment starts a 30-day period. Operations must approve access. If approved, renewal is charged 30 days after payment through Paystack.</p>
          {actionState.error ? <p className="merchant-studio-feedback" role="alert">{actionState.error}</p> : null}
          {actionState.message ? <p className="merchant-studio-feedback" role="status">{actionState.message}</p> : null}
          {actionState.reference ? (
            <Link href={`/vendor/merchant-studio/checkout?reference=${encodeURIComponent(actionState.reference)}`}>
              Check payment status
            </Link>
          ) : null}
        </form>
      ) : null}
    </section>
  );
}
