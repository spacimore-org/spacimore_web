import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight, BadgeCheck, BarChart3, ClipboardList, Eye, Headphones,
  House, LogOut, Package, ShoppingBag, ShoppingCart, Star, Store, Tag, TrendingUp,
} from "lucide-react";
import { signOutAction } from "@/app/actions";
import "./business-vendor-dashboard.css";

type BusinessVendorDashboardProps = {
  businessName: string;
  verificationStatus: "pending" | "approved" | "rejected";
};

const metrics = [
  { label: "Total Sales", icon: ShoppingBag },
  { label: "Total Orders", icon: ShoppingCart },
  { label: "Store Views", icon: Eye },
  { label: "Store Rating", icon: Star },
];

const actions: { label: string; icon: typeof Package; href?: string }[] = [
  { label: "Add Products", icon: Package, href: "/vendor/products" },
  { label: "Manage Orders", icon: ClipboardList },
  { label: "Manage Promotions", icon: Tag },
  { label: "View Analytics", icon: BarChart3 },
];

export function BusinessVendorDashboard({ businessName, verificationStatus }: BusinessVendorDashboardProps) {
  return (
    <main className="vendor-dashboard">
      <header className="vendor-dashboard-header">
        <Link aria-label="Go to marketplace home" href="/"><Image alt="MarketPlace: Shop, Sell, Grow" height={110} src="/header.png" width={344} priority /></Link>
        <div className="vendor-dashboard-header-actions">
          <Link className="vendor-dashboard-market-link" href="/">Explore Marketplace <ArrowRight aria-hidden="true" size={16} /></Link>
          <form action={signOutAction}><button type="submit"><LogOut aria-hidden="true" size={18} /> Sign out</button></form>
        </div>
      </header>

      <div className="vendor-dashboard-layout">
        <aside aria-label="Vendor dashboard navigation" className="vendor-dashboard-sidebar">
          <span className="vendor-dashboard-side-label">YOUR BUSINESS</span>
          <span aria-current="page" className="vendor-dashboard-side-active"><House aria-hidden="true" size={19} /> Dashboard</span>
          <Link href="/vendor/products"><Package aria-hidden="true" size={19} /> Products</Link>
          <Link href="/"><ShoppingBag aria-hidden="true" size={19} /> Marketplace</Link>
          <Link href="/support"><Headphones aria-hidden="true" size={19} /> Support</Link>
        </aside>

        <div className="vendor-dashboard-content">
          <div className="vendor-dashboard-heading">
            <div><p>BUSINESS VENDOR</p><h1>Dashboard</h1></div>
            <span>Welcome back</span>
          </div>
          <section aria-label="Your business" className="vendor-dashboard-welcome">
            <span className="vendor-dashboard-store-icon"><Store aria-hidden="true" size={35} /></span>
            <div>
              <h2>Welcome, <strong>{businessName}</strong> {verificationStatus === "approved" && <BadgeCheck aria-label="Business verified" size={20} />}</h2>
              <p>Business verification: <span>{verificationStatus}</span></p>
            </div>
          </section>

          <section aria-label="Store performance" className="vendor-dashboard-metrics">
            {metrics.map(({ label, icon: Icon }) => (
              <div className="vendor-dashboard-metric" key={label}>
                <Icon aria-hidden="true" size={27} />
                <strong aria-label={`${label} unavailable`}>—</strong>
                <span>{label}</span>
              </div>
            ))}
          </section>
          <p className="vendor-dashboard-data-note">Store performance data is not available yet.</p>

          <section className="vendor-dashboard-promo">
            <div><h2>Grow Your Store</h2><p>Marketing tools and promotions are coming soon.</p></div>
            <TrendingUp aria-hidden="true" className="vendor-dashboard-promo-icon" size={100} strokeWidth={1.4} />
          </section>

          <section aria-labelledby="vendor-quick-actions">
            <div className="vendor-dashboard-section-title"><h2 id="vendor-quick-actions">Quick Actions</h2><span>Coming soon</span></div>
            <div className="vendor-dashboard-actions">
              {actions.map(({ label, icon: Icon, href }) => href ? (
                <Link className="vendor-dashboard-action" href={href} key={label}>
                  <Icon aria-hidden="true" size={28} /><span>{label}</span><small>Open</small>
                </Link>
              ) : (
                <div className="vendor-dashboard-action" key={label}>
                  <Icon aria-hidden="true" size={28} /><span>{label}</span><small>Coming soon</small>
                </div>
              ))}
            </div>
          </section>

          <section aria-labelledby="vendor-recent-orders">
            <div className="vendor-dashboard-section-title"><h2 id="vendor-recent-orders">Recent Orders</h2></div>
            <div className="vendor-dashboard-orders"><ClipboardList aria-hidden="true" size={27} /><p>Order information is not available yet.</p></div>
          </section>

          <section className="vendor-dashboard-support">
            <Headphones aria-hidden="true" size={32} />
            <div><h2>Need Help?</h2><p>Our support team is here for you.</p></div>
            <Link href="/support">Contact Support <ArrowRight aria-hidden="true" size={17} /></Link>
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
