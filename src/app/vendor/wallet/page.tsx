import { VendorWalletBalances } from "@/components/vendor-wallet-balances";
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
            <p>View your business wallet balances.</p>
          </div>
        </section>
        <VendorWalletBalances />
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
