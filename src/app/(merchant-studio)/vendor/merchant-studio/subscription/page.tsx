import { MerchantStudio } from "@/components/merchant-studio";
import { daysUntilMerchantRenewal, merchantPaidPeriodEnd } from "@/lib/merchant-plans";
import { getMerchantStudioWorkspace } from "@/lib/merchant-studio";

export const instant = false;

export default async function MerchantStudioSubscriptionPage() {
  const { subscription } = await getMerchantStudioWorkspace();
  const paidPeriodEnd = subscription?.lastPaymentAt
    ? merchantPaidPeriodEnd(subscription.lastPaymentAt)
    : null;
  const daysRemaining = paidPeriodEnd ? daysUntilMerchantRenewal(paidPeriodEnd) : null;

  return (
    <main className="merchant-studio-page">
      <section aria-label="Subscription overview" className="merchant-studio-page-heading">
        <span>MERCHANT ACCOUNT</span>
        <h1>My Subscription</h1>
        <p>Review your current plan or choose a subscription for your business.</p>
      </section>
      <MerchantStudio daysRemaining={daysRemaining} paidPeriodEnd={paidPeriodEnd} subscription={subscription} />
    </main>
  );
}
