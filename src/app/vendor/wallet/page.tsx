import { Wallet } from "lucide-react";
import { IndividualVendorDashboard } from "@/components/individual-vendor-dashboard";
import { VendorWorkspaceBackButton } from "@/components/vendor-workspace-back-button";
import { getVendorWorkspace } from "@/lib/vendor-workspace";

export const instant = false;

export default async function VendorWalletPage() {
  const vendor = await getVendorWorkspace();
  if (vendor.sellerType === "business") {
    return (
      <main className="business-workspace-feature-page">
        <VendorWorkspaceBackButton />
        <section aria-label="Wallet overview" className="business-dashboard-welcome">
          <div>
            <span className="business-dashboard-eyebrow">FINANCE &amp; ACCOUNTING</span>
            <h1>Wallet</h1>
            <p>View your business wallet balance and payment activity.</p>
          </div>
        </section>
        <section aria-label="Business wallet" className="business-dashboard-section business-vendor-wallet">
          <span className="business-vendor-wallet-icon"><Wallet aria-hidden="true" size={22} /></span>
          <div>
            <h2>Business wallet coming soon</h2>
            <p>Your business balance and transaction history will appear here when wallet services are available.</p>
          </div>
        </section>
      </main>
    );
  }

  return (
    <IndividualVendorDashboard
      activePage="wallet"
      storeName={vendor.storeName}
      verificationStatus={vendor.verificationStatus}
      unreadNotifications={vendor.unreadNotifications}
    />
  );
}
