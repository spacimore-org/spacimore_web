import { MerchantStudio } from "@/components/merchant-studio";
import { MerchantStudioPageHeading } from "@/components/merchant-studio-page-heading";
import { daysUntilMerchantRenewal, merchantPaidPeriodEnd } from "@/lib/merchant-plans";
import { getMerchantStudioWorkspace } from "@/lib/merchant-studio";
import { createAdminClient } from "@/lib/supabase/admin";

export const instant = false;

export default async function MerchantStudioSubscriptionPage() {
  const { subscription } = await getMerchantStudioWorkspace();
  const admin = createAdminClient();
  const { data: processingPricing, error: pricingError } = await admin
    .from("merchant_operational_pricing")
    .select("amount_kobo, confirmed")
    .eq("setting_key", "premium_inbound_processing_per_kg_kobo")
    .maybeSingle();
  if (pricingError) throw pricingError;
  const configuredRateKobo = processingPricing?.confirmed
    ? Number(processingPricing.amount_kobo)
    : null;
  if (
    configuredRateKobo !== null &&
    (!Number.isSafeInteger(configuredRateKobo) || configuredRateKobo < 0)
  ) {
    throw new Error("The confirmed inbound processing rate is invalid.");
  }
  const paidPeriodEnd = subscription?.lastPaymentAt
    ? merchantPaidPeriodEnd(subscription.lastPaymentAt)
    : null;
  const daysRemaining = paidPeriodEnd ? daysUntilMerchantRenewal(paidPeriodEnd) : null;

  return (
    <main className="merchant-studio-page">
      <MerchantStudioPageHeading
        description="Compare operational tiers, review your current status, and choose the right fit for your business."
        label="MERCHANT ACCOUNT"
        title="Preference Tier"
      />
      <MerchantStudio
        daysRemaining={daysRemaining}
        inboundProcessingRateKobo={configuredRateKobo}
        paidPeriodEnd={paidPeriodEnd}
        subscription={subscription}
      />
    </main>
  );
}
