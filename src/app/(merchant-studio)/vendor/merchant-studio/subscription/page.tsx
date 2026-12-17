import { MerchantStudio } from "@/components/merchant-studio";
import { MerchantStudioPageHeading } from "@/components/merchant-studio-page-heading";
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
      <MerchantStudioPageHeading
        description="Review your current plan or choose a subscription for your business."
        label="MERCHANT ACCOUNT"
        title="My Subscription"
      />
      <MerchantStudio daysRemaining={daysRemaining} paidPeriodEnd={paidPeriodEnd} subscription={subscription} />
    </main>
  );
}
