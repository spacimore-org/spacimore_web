import { IndividualVendorDashboard } from "@/components/individual-vendor-dashboard";
import { MerchantStudio } from "@/components/merchant-studio";
import { VendorWorkspaceBackButton } from "@/components/vendor-workspace-back-button";
import { getVendorWorkspace } from "@/lib/vendor-workspace";

export const instant = false;

export default async function MerchantStudioPage() {
  const vendor = await getVendorWorkspace();
  if (vendor.sellerType === "business") {
    return (
      <main className="business-workspace-feature-page">
        <VendorWorkspaceBackButton />
        <section aria-label="Merchant Studio overview" className="business-dashboard-welcome">
          <div>
            <span className="business-dashboard-eyebrow">BUSINESS SELLER WORKSPACE</span>
            <h1>Merchant Studio</h1>
            <p>Choose the fulfillment plan that works best for {vendor.businessName}.</p>
          </div>
        </section>
        <MerchantStudio />
      </main>
    );
  }

  return (
    <IndividualVendorDashboard
      activePage="merchant-studio"
      storeName={vendor.storeName}
      verificationStatus={vendor.verificationStatus}
      unreadNotifications={vendor.unreadNotifications}
    />
  );
}
