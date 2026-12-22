"use client";

import Image from "next/image";
import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { Boxes, Calculator, Check, PackageCheck, Sparkles, Warehouse, X, type LucideIcon } from "lucide-react";
import { beginMerchantSubscription, manageMerchantSubscription, type MerchantSubscriptionActionState } from "@/app/(merchant-studio)/vendor/merchant-studio/actions";
import { isMerchantPlanKey, MERCHANT_PLANS, type MerchantPlanKey, type MerchantSubscriptionSummary } from "@/lib/merchant-plans";
import "./merchant-studio.css";

const subscriptionPlans = Object.values(MERCHANT_PLANS);
const initialActionState: MerchantSubscriptionActionState = {};
const planIcons: Record<MerchantPlanKey, LucideIcon> = {
  passive: Warehouse,
  active: PackageCheck,
  full: Boxes,
  premium: Sparkles,
};
const planDescriptions: Record<MerchantPlanKey, string> = {
  passive: "Merchant handles direct item packing; SpaciMore provides storage.",
  active: "Full storage matching + automated host 20-min micro-packing array.",
  full: "Multi-state capillary cross-docking network mapping across hubs.",
  premium: "Completely hands-off. Ship bulk crates directly to our Central HQ. We handle unboxing, QC checks, SKU barcode printing, and all hub distribution.",
};
const planSubtitles: Record<MerchantPlanKey, string> = {
  passive: "Self Fulfillment Center",
  active: "Storage + Host Fulfillment",
  full: "Nationwide Reach",
  premium: "Merchant Hands-Free",
};
const planDisplayNames: Record<MerchantPlanKey, string> = {
  passive: "The Passive Space",
  active: "The Active Hub",
  full: "HFC Full Package",
  premium: "SFS Premium Merchant",
};
const planChecklist: Record<MerchantPlanKey, { label: string; included: boolean }[]> = {
  passive: [
    { label: "Temporary Storage Allocation", included: true },
    { label: "Direct Merchant Self-Packing", included: true },
    { label: "Host 20-Min Micro-Packing Array", included: false },
    { label: "Multi-State Cross-Docking Network", included: false },
    { label: "HQ Unboxing, QC & SKU Barcoding", included: false },
  ],
  active: [
    { label: "Temporary Storage Allocation", included: true },
    { label: "Full Storage Matching", included: true },
    { label: "Host 20-Min Micro-Packing Array", included: true },
    { label: "Multi-State Cross-Docking Network", included: false },
    { label: "HQ Unboxing, QC & SKU Barcoding", included: false },
  ],
  full: [
    { label: "Temporary Storage Allocation", included: true },
    { label: "Full Storage Matching", included: true },
    { label: "Host 20-Min Micro-Packing Array", included: true },
    { label: "Multi-State Cross-Docking Network", included: true },
    { label: "HQ Unboxing, QC & SKU Barcoding", included: false },
  ],
  premium: [
    { label: "Direct Central HQ Bulk Intake", included: true },
    { label: "Unboxing & Quality Control (QC)", included: true },
    { label: "SKU Barcode Printing Included", included: true },
    { label: "Full Hub Distribution Mapping", included: true },
    { label: "Variable Processing / Kg Billing", included: true },
  ],
};

function formatNaira(amount: number) {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatNairaKobo(amountKobo: number) {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 2,
  }).format(amountKobo / 100);
}

export function MerchantStudio({
  subscription,
  inboundProcessingRateKobo = null,
  paidPeriodEnd = null,
  daysRemaining = null,
}: {
  subscription: MerchantSubscriptionSummary | null;
  inboundProcessingRateKobo?: number | null;
  paidPeriodEnd?: string | null;
  daysRemaining?: number | null;
}) {
  const [selectedPlan, setSelectedPlan] = useState<MerchantPlanKey>("premium");
  const [weightKgInput, setWeightKgInput] = useState("12.5");
  const [actionState, formAction, isPending] = useActionState(
    beginMerchantSubscription,
    initialActionState,
  );
  const weightKg = Number(weightKgInput);
  const validWeight = weightKgInput.trim() !== "" &&
    Number.isFinite(weightKg) && weightKg >= 0 && weightKg <= 100000;
  const rawEstimateKobo = selectedPlan === "premium" &&
    inboundProcessingRateKobo !== null && validWeight
    ? Math.round(weightKg * inboundProcessingRateKobo)
    : null;
  const estimatedWeightChargeKobo = rawEstimateKobo !== null &&
    Number.isSafeInteger(rawEstimateKobo)
    ? rawEstimateKobo
    : null;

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
        <header className="merchant-studio-header merchant-studio-tier-intro">
          <span className="merchant-studio-tier-eyebrow">YOUR MERCHANT PLAN</span>
          <div>
            <h2 id="merchant-studio-plans-title">Your Preference Tier</h2>
            <p>View your current tier, payment status and renewal options.</p>
          </div>
        </header>
        <div className="merchant-studio-current-plan merchant-studio-current-plan--redesigned">
          <Image alt="" height={896} src={plan.image} width={592} />
          <div className="merchant-studio-current-plan-details">
            <p className="merchant-studio-current-status">{statusLabel}</p>
            {approvalLabel ? <p>{approvalLabel}</p> : null}
            <h3>{plan.name}</h3>
            <p>{formatNaira(subscription.amountKobo / 100)} per month</p>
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
                              {candidate.name} — {formatNaira(candidate.amountNaira)} per month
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
      <header className="merchant-studio-header merchant-studio-tier-intro">
        <span className="merchant-studio-tier-eyebrow">SPACIMORE MERCHANT STUDIO</span>
        <h2 id="merchant-studio-plans-title">Choose your operational tier, tailored to scale</h2>
        <p>Compare storage and fulfilment options, then choose the tier that fits how you work.</p>
      </header>
      {subscription?.approvalStatus === "refund_pending" ? (
        <p className="merchant-studio-feedback" role="status">Your full refund is awaiting Paystack processing.</p>
      ) : subscription?.approvalStatus === "refunded" ? (
        <p className="merchant-studio-feedback" role="status">Your full refund has been processed.</p>
      ) : subscription?.status === "expired" ? (
        <p className="merchant-studio-feedback" role="status">Your 30-day subscription period has ended. Choose a plan to subscribe again.</p>
      ) : null}

      <section aria-label="Preference tiers" className="merchant-studio-tier-grid">
        {subscriptionPlans.map((plan) => {
          const Icon = planIcons[plan.key];
          const isSelected = selectedPlan === plan.key;
          const isFeatured = plan.key === "premium";
          return (
            <article
              className={`merchant-studio-tier-card${isFeatured ? " is-featured" : ""}${isSelected ? " is-selected" : ""}`}
              key={plan.key}
            >
              {isFeatured ? <span className="merchant-studio-tier-badge">Best choice</span> : null}
              <div className="merchant-studio-tier-card-content">
                <div className="merchant-studio-tier-card-heading">
                  <span aria-hidden="true" className="merchant-studio-tier-icon"><Icon size={21} /></span>
                  <div>
                    <span className="merchant-studio-tier-name">{planDisplayNames[plan.key]}</span>
                    <span className="merchant-studio-tier-subtitle">{planSubtitles[plan.key]}</span>
                  </div>
                </div>
                <div className="merchant-studio-tier-price">
                  <strong>{formatNaira(plan.amountNaira)}</strong>
                  <span>Per month</span>
                </div>
                <div className="merchant-studio-tier-rate">
                  {plan.key === "premium" && inboundProcessingRateKobo !== null
                    ? `${formatNairaKobo(inboundProcessingRateKobo)} per verified kg`
                    : plan.key === "premium"
                      ? "Inbound rate not confirmed"
                      : "No per-kg rate for this tier"}
                </div>
                <p className="merchant-studio-tier-description">{planDescriptions[plan.key]}</p>
              </div>
              <ul className="merchant-studio-tier-features">
                {planChecklist[plan.key].map((feature) => (
                  <li className={feature.included ? "is-included" : "is-excluded"} key={feature.label}>
                    {feature.included
                      ? <Check aria-hidden="true" size={16} />
                      : <X aria-hidden="true" size={16} />}
                    <span>{feature.label}</span>
                  </li>
                ))}
              </ul>
              <button
                aria-pressed={isSelected}
                className="merchant-studio-tier-select"
                onClick={() => setSelectedPlan(plan.key)}
                type="button"
              >
                {isSelected ? "Selected tier" : `Choose ${plan.name}`}
              </button>
            </article>
          );
        })}
      </section>

      <section aria-label="Inbound cost estimator and payment summary" className="merchant-studio-estimator-grid">
        <div className="merchant-studio-weight-estimator">
          <div className="merchant-studio-estimator-heading">
            <Calculator aria-hidden="true" size={18} />
            <h3>Live Inbound Weight Cost Estimator</h3>
          </div>
          <p className="merchant-studio-estimator-description">
            Estimate SFS inbound processing from declared weight. The final processing charge is calculated from verified weight and billed separately from the monthly subscription.
          </p>
          <div className="merchant-studio-estimator-fields">
            <label>
              Selected Operational Tier
              <select
                onChange={(event) => {
                  if (isMerchantPlanKey(event.target.value)) setSelectedPlan(event.target.value);
                }}
                value={selectedPlan}
              >
                {subscriptionPlans.map((plan) => (
                  <option key={plan.key} value={plan.key}>
                    {planDisplayNames[plan.key]} — {planSubtitles[plan.key]} ({formatNaira(plan.amountNaira)} / mo)
                  </option>
                ))}
              </select>
            </label>
            <label className="merchant-studio-estimator-weight">
              Enter Size / Weight (kg)
              <input
                aria-invalid={!validWeight}
                max="100000"
                min="0"
                onChange={(event) => setWeightKgInput(event.target.value)}
                step="0.001"
                type="number"
                value={weightKgInput}
              />
            </label>
            <div className="merchant-studio-estimator-rate">
              <span>Confirmed Processing Rate</span>
              <strong>
                {selectedPlan !== "premium"
                  ? "Not applicable"
                  : inboundProcessingRateKobo === null
                    ? "Not confirmed"
                    : `${formatNairaKobo(inboundProcessingRateKobo)} / kg`}
              </strong>
            </div>
          </div>
          <div aria-live="polite" className="merchant-studio-estimator-calculation">
            {selectedPlan !== "premium" ? (
              <p>Inbound weight processing is available for SFS Premium only.</p>
            ) : inboundProcessingRateKobo === null ? (
              <p>No confirmed SFS processing rate is available; no estimate has been added.</p>
            ) : !validWeight ? (
              <p>Enter a weight from 0 to 100,000 kg to calculate an estimate.</p>
            ) : estimatedWeightChargeKobo === null ? (
              <p>This weight estimate is outside the supported amount range.</p>
            ) : (
              <p>
                {weightKg.toLocaleString("en-NG", { maximumFractionDigits: 3 })} kg ×{" "}
                {formatNairaKobo(inboundProcessingRateKobo)} / kg = Estimated inbound processing:{" "}
                {formatNairaKobo(estimatedWeightChargeKobo)}
              </p>
            )}
          </div>
        </div>

        <form action={formAction} className="merchant-studio-inbound-summary">
          <input name="planKey" type="hidden" value={selectedPlan} />
          <h3>System Automated Inbound Summary</h3>
          <dl>
            <div>
              <dt>Selected Operational Tier</dt>
              <dd>{planDisplayNames[selectedPlan]}</dd>
            </div>
            <div>
              <dt>Monthly Storage Subscription Fee</dt>
              <dd>{formatNaira(MERCHANT_PLANS[selectedPlan].amountNaira)}</dd>
            </div>
            <div>
              <dt>Estimated Weight Processing Charge</dt>
              <dd>
                {selectedPlan !== "premium"
                  ? "Not applicable"
                  : estimatedWeightChargeKobo === null
                    ? "Not available"
                    : `${formatNairaKobo(estimatedWeightChargeKobo)} (separate)`}
              </dd>
            </div>
            <div>
              <dt>Fixed Platform Service Fee</dt>
              <dd>Not configured</dd>
            </div>
          </dl>
          <div className="merchant-studio-inbound-total">
            <strong>Subscription Checkout Due Now</strong>
            <strong>{formatNaira(MERCHANT_PLANS[selectedPlan].amountNaira)}</strong>
          </div>
          <p className="merchant-studio-inbound-note">
            Checkout charges the monthly subscription only. Weight processing is estimated here and billed separately using verified weight; no fixed service fee or USD conversion is configured.
          </p>
          <button disabled={isPending} type="submit">
            {isPending ? "Starting secure checkout…" : "MAKE PAYMENT"}
          </button>
          {actionState.error ? <p className="merchant-studio-feedback" role="alert">{actionState.error}</p> : null}
          {actionState.message ? <p className="merchant-studio-feedback" role="status">{actionState.message}</p> : null}
          {actionState.reference ? (
            <Link href={`/vendor/merchant-studio/checkout?reference=${encodeURIComponent(actionState.reference)}`}>
              Check payment status
            </Link>
          ) : null}
        </form>
      </section>

      <section aria-labelledby="merchant-studio-tier-comparison-title" className="merchant-studio-tier-comparison">
        <div className="merchant-studio-tier-comparison-heading">
          <h3 id="merchant-studio-tier-comparison-title">Complete Tier Pricing Table</h3>
          <p>Side-by-side breakdown of preference tier subscription and operational pricing.</p>
        </div>
        <div className="merchant-studio-tier-table-scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Tier Name</th>
                <th scope="col">Monthly (NGN)</th>
                <th scope="col">Variable / Kg</th>
                <th scope="col">Billing Structure</th>
                <th scope="col">Operational Scope</th>
              </tr>
            </thead>
            <tbody>
              {subscriptionPlans.map((plan) => (
                <tr key={plan.key}>
                  <th scope="row">
                    <span>{planDisplayNames[plan.key]}</span>
                    <small>{planSubtitles[plan.key]}</small>
                  </th>
                  <td>{formatNaira(plan.amountNaira)}</td>
                  <td>
                    {plan.key !== "premium"
                      ? "—"
                      : inboundProcessingRateKobo === null
                        ? "Not confirmed"
                        : `${formatNairaKobo(inboundProcessingRateKobo)} / kg`}
                  </td>
                  <td>{plan.key === "premium" ? "Monthly + verified inbound weight" : "Monthly subscription"}</td>
                  <td>{planDescriptions[plan.key]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </section>
  );
}
