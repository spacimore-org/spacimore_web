import Link from "next/link";
import {
  ArrowRight, BadgeCheck, BarChart3, Bell, ClipboardList, Eye, Headphones,
  Package, ShoppingBag, ShoppingCart, Store, Tag,
} from "lucide-react";
import type { VendorOrderSummary } from "@/lib/vendor-orders";
import { VendorWalletBalances } from "@/components/vendor-wallet-balances";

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
  { label: "Add Products", icon: Package, href: "/vendor/products/addproduct" },
  { label: "Manage Orders", icon: ClipboardList, href: "/vendor/orders" },
  { label: "Manage Promotions", icon: Tag },
  { label: "View Analytics", icon: BarChart3 },
];

export function BusinessVendorDashboard({ businessName, verificationStatus, metrics, recentOrders }: BusinessVendorDashboardProps) {
  const statusHeading = verificationStatus === "approved"
    ? "Your business account is approved"
    : verificationStatus === "rejected"
      ? "Your business application needs attention"
      : "Your business application is under review";
  const statusDescription = verificationStatus === "approved"
    ? "Your store is ready. Keep your catalogue and stock up to date."
    : verificationStatus === "rejected"
      ? "Review your application status and contact seller support for next steps."
      : "You can explore your business workspace while the verification review is in progress.";

  return (
    <main className="business-dashboard-page">
      <section aria-label="Business overview" className="business-dashboard-welcome">
        <div>
          <span className="business-dashboard-eyebrow">YOUR BUSINESS OVERVIEW</span>
          <h1>Welcome back, {businessName}</h1>
          <p>Keep track of your catalogue, orders, and store activity in one place.</p>
        </div>
        <Link className="business-dashboard-primary-link" href="/vendor/merchant-studio">
          <Store aria-hidden="true" size={18} /> Merchant Studio
        </Link>
      </section>

      <VendorWalletBalances compact walletHref="/vendor/wallet" />

      <section
        aria-labelledby="business-status-title"
        className={`business-dashboard-status status-${verificationStatus}`}
        id="vendor-notifications"
      >
        <span className="business-dashboard-status-icon">
          {verificationStatus === "approved" ? <BadgeCheck aria-hidden="true" size={19} /> : <Bell aria-hidden="true" size={19} />}
        </span>
        <div className="business-dashboard-status-copy">
          <h2 id="business-status-title">{statusHeading}</h2>
          <p>{statusDescription}</p>
        </div>
        <span className="business-dashboard-status-pill">{verificationStatus}</span>
      </section>

      <section aria-label="Store performance" className="business-dashboard-metrics" id="vendor-performance">
        {metricDefinitions.map(({ label, icon: Icon, key }) => {
          const href = key === "liveProducts"
            ? "/vendor/products/manage?status=live"
            : key === "pendingProducts"
              ? "/vendor/products/manage?status=pending"
              : key === "rejectedProducts"
                ? "/vendor/products/manage?status=rejected"
                : "/vendor/products/manage";
          return (
            <Link className="business-dashboard-metric" href={href} key={label}>
              <span className="business-dashboard-metric-icon"><Icon aria-hidden="true" size={19} /></span>
              <span className="business-dashboard-metric-copy">
                <small>{label}</small>
                <strong>{metrics?.[key] ?? "—"}</strong>
              </span>
            </Link>
          );
        })}
      </section>

      <section aria-labelledby="business-quick-actions" className="business-dashboard-section">
        <div className="business-dashboard-section-heading">
          <h2 id="business-quick-actions">Quick actions</h2>
        </div>
        <div className="business-dashboard-actions">
          {actions.map(({ label, icon: Icon, href }) => href ? (
            <Link className="business-dashboard-action" href={href} key={label}>
              <Icon aria-hidden="true" size={19} /><span>{label}</span><small>Open</small>
            </Link>
          ) : (
            <div className="business-dashboard-action" key={label}>
              <Icon aria-hidden="true" size={19} /><span>{label}</span><small>Coming soon</small>
            </div>
          ))}
          <Link className="business-dashboard-action" href="/vendor/profile">
            <Store aria-hidden="true" size={19} /><span>Store profile</span><small>Edit</small>
          </Link>
        </div>
      </section>

      <section aria-labelledby="vendor-recent-orders" className="business-dashboard-section">
        <div className="business-dashboard-section-heading">
          <h2 id="vendor-recent-orders">Recent orders</h2>
          <Link href="/vendor/orders">View all <ArrowRight aria-hidden="true" size={15} /></Link>
        </div>
        {recentOrders?.length ? (
          <div className="business-dashboard-orders business-dashboard-orders-list">
            {recentOrders.map((order) => (
              <Link href={`/vendor/orders/${order.id}`} key={order.id}>
                <span className="business-dashboard-orders-empty-icon"><ClipboardList aria-hidden="true" size={18} /></span>
                <span className="business-dashboard-order-copy">
                  <strong>Order #{order.id.slice(0, 8).toUpperCase()}</strong>
                  <small>{order.itemCount} item{order.itemCount === 1 ? "" : "s"} · {order.paymentStatus} · {order.status}</small>
                </span>
                <span className="business-dashboard-order-date">{order.status}</span>
                <ArrowRight aria-hidden="true" size={16} />
              </Link>
            ))}
          </div>
        ) : (
          <div className="business-dashboard-orders business-dashboard-orders-empty">
            <span className="business-dashboard-empty-icon"><ShoppingCart aria-hidden="true" size={20} /></span>
            <div><strong>No orders yet</strong><p>New customer orders will appear here.</p></div>
          </div>
        )}
      </section>

      <section aria-labelledby="vendor-recommendations-title" className="business-dashboard-support" id="vendor-recommendations">
        <Headphones aria-hidden="true" size={22} />
        <div>
          <h2 id="vendor-recommendations-title">Need help growing your business?</h2>
          <p>{verificationStatus === "approved" ? "Explore your catalogue and keep your store information current." : "Check your business status or contact seller support if you need assistance."}</p>
        </div>
        <Link href="/vendor/support">Business support <ArrowRight aria-hidden="true" size={15} /></Link>
      </section>
    </main>
  );
}
