import Link from "next/link";
import { MerchantStudio } from "@/components/merchant-studio";
import { getMerchantStudioWorkspace } from "@/lib/merchant-studio";
import { MERCHANT_PLANS } from "@/lib/merchant-plans";
import { getMerchantWarehousingOverview } from "@/lib/merchant-warehousing";

export const instant = false;

export default async function MerchantStudioPage() {
  const { vendor, subscription } = await getMerchantStudioWorkspace();

  if (!subscription) {
    return (
      <main className="merchant-studio-page">
        <section aria-label="Merchant Studio overview" className="merchant-studio-page-heading">
          <span>WELCOME, {vendor.sellerType === "business" ? vendor.businessName : vendor.storeName}</span>
          <h1>Merchant Studio</h1>
          <p>Choose a monthly plan to get started with your Merchant Studio services.</p>
        </section>
        <MerchantStudio subscription={null} />
      </main>
    );
  }

  const plan = MERCHANT_PLANS[subscription.planKey];
  const monthlyPrice = new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format(subscription.amountKobo / 100);
  const statusLabel = subscription.status === "past_due"
    ? "Payment issue"
    : subscription.status === "pending"
      ? "Payment pending"
      : subscription.status === "expired"
        ? "Expired"
        : subscription.status === "cancelled"
          ? "Cancelled"
          : subscription.status === "failed"
            ? "Failed"
            : "Active";
  const warehouse = subscription.status === "active"
    ? await getMerchantWarehousingOverview()
    : null;

  return (
    <main className="merchant-studio-page">
      <section aria-label="Merchant Studio overview" className="merchant-studio-page-heading">
        <span>WELCOME, {vendor.sellerType === "business" ? vendor.businessName : vendor.storeName}</span>
        <h1>Merchant Studio</h1>
        <p>Your Merchant Studio plan at a glance.</p>
      </section>

      <section aria-label="Subscription summary" className="merchant-studio-overview-cards">
        <article className="merchant-studio-overview-card">
          <span>Current plan</span>
          <strong>{plan.name}</strong>
        </article>
        <article className="merchant-studio-overview-card">
          <span>Monthly price</span>
          <strong>{monthlyPrice}<small> / month</small></strong>
        </article>
        <article className="merchant-studio-overview-card">
          <span>Subscription status</span>
          <strong className={`merchant-studio-status is-${subscription.status}`}>{statusLabel}</strong>
        </article>
        {warehouse ? (
          <>
            <article className="merchant-studio-overview-card"><span>Stored inventory</span><strong>{warehouse.storedInventory}</strong></article>
            <article className="merchant-studio-overview-card"><span>Pending inbound shipments</span><strong>{warehouse.pendingInboundShipments}</strong></article>
            <article className="merchant-studio-overview-card"><span>Awaiting fulfilment</span><strong>{warehouse.ordersAwaitingFulfilment}</strong></article>
            <article className="merchant-studio-overview-card"><span>Being processed</span><strong>{warehouse.ordersInFulfilment}</strong></article>
            <article className="merchant-studio-overview-card"><span>Completed fulfilment</span><strong>{warehouse.completedFulfilment}</strong></article>
            <article className="merchant-studio-overview-card"><span>Outstanding operational charges</span><strong>{new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(warehouse.outstandingOperationalChargesKobo / 100)}</strong></article>
          </>
        ) : null}
      </section>

      <div className="warehouse-links">
        <Link className="merchant-studio-overview-action" href="/vendor/merchant-studio/subscription">View my subscription</Link>
        {subscription.status === "active" ? <Link className="merchant-studio-overview-action" href="/vendor/merchant-studio/warehousing">Open warehousing</Link> : null}
      </div>
    </main>
  );
}
