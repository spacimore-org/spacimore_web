import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Headphones, House, LogOut, Package, ShoppingBag, Store } from "lucide-react";
import { signOutAction } from "@/app/actions";
import "./business-vendor-dashboard.css";

type IndividualVendorDashboardProps = {
  storeName: string;
  verificationStatus: "pending" | "approved" | "rejected";
};

export function IndividualVendorDashboard({
  storeName,
  verificationStatus,
}: IndividualVendorDashboardProps) {
  return (
    <main className="vendor-dashboard">
      <header className="vendor-dashboard-header">
        <Link aria-label="Go to marketplace home" href="/">
          <Image alt="MarketPlace: Shop, Sell, Grow" height={110} src="/header.png" width={344} priority />
        </Link>
        <div className="vendor-dashboard-header-actions">
          <Link className="vendor-dashboard-market-link" href="/">Explore Marketplace <ArrowRight aria-hidden="true" size={16} /></Link>
          <form action={signOutAction}><button type="submit"><LogOut aria-hidden="true" size={18} /> Sign out</button></form>
        </div>
      </header>
      <div className="vendor-dashboard-layout">
        <aside aria-label="Vendor dashboard navigation" className="vendor-dashboard-sidebar">
          <span className="vendor-dashboard-side-label">YOUR STORE</span>
          <span aria-current="page" className="vendor-dashboard-side-active"><House aria-hidden="true" size={19} /> Dashboard</span>
          <Link href="/vendor/products"><Package aria-hidden="true" size={19} /> Products</Link>
          <Link href="/"><ShoppingBag aria-hidden="true" size={19} /> Marketplace</Link>
          <Link href="/support"><Headphones aria-hidden="true" size={19} /> Support</Link>
        </aside>
        <div className="vendor-dashboard-content">
          <div className="vendor-dashboard-heading">
            <div><p>INDIVIDUAL VENDOR</p><h1>Dashboard</h1></div>
            <span>Welcome to SpaciMore</span>
          </div>
          <section aria-label="Your store" className="vendor-dashboard-welcome">
            <span className="vendor-dashboard-store-icon"><Store aria-hidden="true" size={35} /></span>
            <div>
              <h2>Welcome, <strong>{storeName}</strong></h2>
              <p>Vendor application: <span>{verificationStatus}</span></p>
            </div>
          </section>
          <section className="vendor-dashboard-promo">
            <div>
              <h2>{verificationStatus === "approved" ? "Your store is ready" : "Your application is being reviewed"}</h2>
              <p>
                {verificationStatus === "approved"
                  ? "Add products to start building your storefront."
                  : verificationStatus === "rejected"
                    ? "Your application was not approved. Contact support for assistance."
                    : "You can explore your dashboard while we review your vendor application. Product listing is available after approval."}
              </p>
            </div>
            <Store aria-hidden="true" className="vendor-dashboard-promo-icon" size={100} strokeWidth={1.4} />
          </section>
          <section aria-labelledby="individual-vendor-actions">
            <div className="vendor-dashboard-section-title"><h2 id="individual-vendor-actions">Quick Actions</h2></div>
            <div className="vendor-dashboard-actions">
              <Link className="vendor-dashboard-action" href="/vendor/products">
                <Package aria-hidden="true" size={28} /><span>Manage Products</span><small>Open</small>
              </Link>
            </div>
          </section>
        </div>
      </div>
      <nav aria-label="Vendor navigation" className="vendor-dashboard-mobile-nav">
        <span aria-current="page"><House aria-hidden="true" size={20} /> Dashboard</span>
        <Link href="/"><ShoppingBag aria-hidden="true" size={20} /> Marketplace</Link>
        <Link href="/support"><Headphones aria-hidden="true" size={20} /> Support</Link>
      </nav>
    </main>
  );
}
