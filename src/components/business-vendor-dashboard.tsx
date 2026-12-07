import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight, BadgeCheck, BarChart3, CircleUserRound, ClipboardList, Eye, Headphones,
  House, LogOut, Package, ShoppingBag, ShoppingCart, Store, Tag, TrendingUp,
} from "lucide-react";
import { signOutAction } from "@/app/actions";
import type { VendorOrderSummary } from "@/lib/vendor-orders";
import "./business-vendor-dashboard.css";

type BusinessVendorDashboardProps = {
  businessName: string;
  verificationStatus: "pending" | "approved" | "rejected";
  metrics?: {
    totalProducts: number;
    liveProducts: number;
    pendingProducts: number;
    rejectedProducts: number;
    totalStock: number;
  };
  recentOrders?: VendorOrderSummary[];
};

const Clock = ({ size = 24, ...props }: { size?: number; [key: string]: unknown }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} {...props}>
    <circle cx={12} cy={12} r={10} />
    <polyline points="12 6 12 12 16 14" />
  </svg>
);

const metricDefinitions = [
  { label: "Total Products", icon: Package, key: "totalProducts" as const },
  { label: "Live Products", icon: Eye, key: "liveProducts" as const },
  { label: "Pending Review", icon: Clock, key: "pendingProducts" as const },
  { label: "Rejected Products", icon: Package, key: "rejectedProducts" as const },
  { label: "Available Stock", icon: ShoppingBag, key: "totalStock" as const },
];

const actions: { label: string; icon: typeof Package; href?: string }[] = [
  { label: "Add Products", icon: Package, href: "/vendor/products" },
  { label: "Manage Orders", icon: ClipboardList, href: "/vendor/orders" },
  { label: "Manage Promotions", icon: Tag },
  { label: "View Analytics", icon: BarChart3 },
];

export function BusinessVendorDashboard({ businessName, verificationStatus, metrics, recentOrders }: BusinessVendorDashboardProps) {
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
          <Link href="/vendor/products/manage"><Package aria-hidden="true" size={19} /> Products</Link>
          <Link href="/vendor/orders"><ShoppingCart aria-hidden="true" size={19} /> Orders</Link>
          <Link href="/vendor/profile"><CircleUserRound aria-hidden="true" size={19} /> Store profile</Link>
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
            {metricDefinitions.map(({ label, icon: Icon, key }) => (
              <div className="vendor-dashboard-metric" key={label}>
                <Icon aria-hidden="true" size={27} />
                <strong>{metrics?.[key] ?? "—"}</strong>
                <span>{label}</span>
              </div>
            ))}
          </section>
          {metrics && (
            <p className="vendor-dashboard-data-note">
              Your store has <strong>{metrics.totalProducts}</strong> product{metrics.totalProducts !== 1 ? "s" : ""} with <strong>{metrics.totalStock}</strong> item{metrics.totalStock !== 1 ? "s" : ""} in stock.
            </p>
          )}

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
              <Link className="vendor-dashboard-action" href="/vendor/profile">
                <CircleUserRound aria-hidden="true" size={28} /><span>Store Profile</span><small>Edit</small>
              </Link>
            </div>
          </section>

          <section aria-labelledby="vendor-recent-orders">
            <div className="vendor-dashboard-section-title"><h2 id="vendor-recent-orders">Recent Orders</h2></div>
            {recentOrders?.length ? (
              <div className="vendor-dashboard-orders vendor-dashboard-orders-list">
                {recentOrders.map((order) => (
                  <Link href={`/vendor/orders/${order.id}`} key={order.id}>
                    <strong>Order {order.id.slice(0, 8)}</strong>
                    <span>{order.itemCount} item{order.itemCount === 1 ? "" : "s"} · {order.paymentStatus} · {order.status}</span>
                  </Link>
                ))}
              </div>
            ) : <div className="vendor-dashboard-orders"><ClipboardList aria-hidden="true" size={27} /><p>No orders yet.</p></div>}
            <Link href="/vendor/orders">View all orders <ArrowRight aria-hidden="true" size={16} /></Link>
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
        <Link href="/vendor/profile"><CircleUserRound aria-hidden="true" size={20} /> Profile</Link>
        <Link href="/support"><Headphones aria-hidden="true" size={20} /> Support</Link>
      </nav>
    </main>
  );
}
