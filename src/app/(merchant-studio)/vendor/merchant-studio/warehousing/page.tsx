import Link from "next/link";
import { MerchantStudioPageHeading } from "@/components/merchant-studio-page-heading";
import { MERCHANT_PLANS } from "@/lib/merchant-plans";
import {
  getMerchantWarehousingAccess,
  getMerchantWarehousingOverview,
} from "@/lib/merchant-warehousing";

export const instant = false;

export default async function MerchantWarehousingPage() {
  const { tier } = await getMerchantWarehousingAccess();
  const overview = await getMerchantWarehousingOverview();
  const plan = MERCHANT_PLANS[tier];
  return (
    <main className="merchant-studio-page">
      <MerchantStudioPageHeading
        description="Storage and operational activity for your active merchant tier."
        label="WAREHOUSING & FULFILMENT"
        title={plan.name}
      />
      <section className="merchant-studio-overview-cards">
        <article className="merchant-studio-overview-card"><span>Stored inventory</span><strong>{overview.storedInventory}</strong></article>
        <article className="merchant-studio-overview-card"><span>Pending inbound shipments</span><strong>{overview.pendingInboundShipments}</strong></article>
        <article className="merchant-studio-overview-card"><span>Orders awaiting fulfilment</span><strong>{overview.ordersAwaitingFulfilment}</strong></article>
        <article className="merchant-studio-overview-card"><span>Orders being processed</span><strong>{overview.ordersInFulfilment}</strong></article>
        <article className="merchant-studio-overview-card"><span>Completed fulfilment</span><strong>{overview.completedFulfilment}</strong></article>
        <article className="merchant-studio-overview-card"><span>Outstanding operational charges</span><strong>{new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(overview.outstandingOperationalChargesKobo / 100)}</strong></article>
      </section>
      <div className="warehouse-links">
        <Link href="/vendor/merchant-studio/inventory">My inventory</Link>
        <Link href="/vendor/merchant-studio/fulfilment">Fulfilment orders</Link>
        {tier === "premium" ? <Link href="/vendor/merchant-studio/inbound">Inbound shipments</Link> : null}
        {tier === "full" || tier === "premium" ? <Link href="/vendor/merchant-studio/distribution">Hub distribution</Link> : null}
        <Link href="/vendor/merchant-studio/activity">Activity history</Link>
      </div>
    </main>
  );
}
