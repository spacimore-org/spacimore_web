import { IndividualVendorDashboard } from "@/components/individual-vendor-dashboard";
import { MerchantStudio, type MerchantSubscriptionSummary } from "@/components/merchant-studio";
import { VendorWorkspaceBackButton } from "@/components/vendor-workspace-back-button";
import { getVendorWorkspace } from "@/lib/vendor-workspace";
import { createClient } from "@/lib/supabase/server";
import { isMerchantPlanKey } from "@/lib/merchant-plans";

export const instant = false;

export default async function MerchantStudioPage() {
  const vendor = await getVendorWorkspace();
  const supabase = await createClient();
  const { data: subscriptionRow, error: subscriptionError } = await supabase
    .from("merchant_subscriptions")
    .select("plan_key, status, paystack_reference, amount_kobo")
    .eq("vendor_id", vendor.userId)
    .in("status", ["pending", "active", "past_due"])
    .maybeSingle();
  if (subscriptionError) throw subscriptionError;

  let subscription: MerchantSubscriptionSummary | null = null;
  if (subscriptionRow) {
    const amountKobo = Number(subscriptionRow.amount_kobo);
    if (
      !isMerchantPlanKey(subscriptionRow.plan_key) ||
      (subscriptionRow.status !== "pending"
        && subscriptionRow.status !== "active"
        && subscriptionRow.status !== "past_due") ||
      typeof subscriptionRow.paystack_reference !== "string" ||
      !Number.isSafeInteger(amountKobo) ||
      amountKobo < 1
    ) {
      throw new Error("Merchant subscription record is invalid.");
    }
    subscription = {
      planKey: subscriptionRow.plan_key,
      amountKobo,
      status: subscriptionRow.status,
      reference: subscriptionRow.paystack_reference,
    };
  }

  if (vendor.sellerType === "business") {
    return (
      <main className="business-workspace-feature-page business-merchant-studio-page">
        <VendorWorkspaceBackButton />
        <section aria-label="Merchant Studio overview" className="business-dashboard-welcome">
          <div>
            <span className="business-dashboard-eyebrow">BUSINESS SELLER WORKSPACE</span>
            <h1>Merchant Studio</h1>
            <p>{subscription ? "Review your Merchant Studio subscription." : `Choose the fulfillment plan that works best for ${vendor.businessName}.`}</p>
          </div>
        </section>
        <MerchantStudio subscription={subscription} />
      </main>
    );
  }

  return (
    <IndividualVendorDashboard
      activePage="merchant-studio"
      storeName={vendor.storeName}
      verificationStatus={vendor.verificationStatus}
      unreadNotifications={vendor.unreadNotifications}
      merchantSubscription={subscription}
    />
  );
}
