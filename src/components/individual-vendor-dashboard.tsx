import Image from "next/image";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Banknote,
  Bell,
  BookOpen,
  Boxes,
  ChartNoAxesCombined,
  ChevronDown,
  CircleHelp,
  ClipboardList,
  Eye,
  Headphones,
  House,
  LogOut,
  Megaphone,
  Menu,
  Package,
  RotateCcw,
  Settings,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Store,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import { signOutAction } from "@/app/actions";
import { MerchantStudio } from "@/components/merchant-studio";
import type { MerchantSubscriptionSummary } from "@/lib/merchant-plans";
import type { VendorOrderSummary } from "@/lib/vendor-orders";
import "./business-vendor-dashboard.css";

type IndividualVendorPage = "dashboard" | "merchant-studio" | "wallet";

type DashboardNavItem = {
  label: string;
  href?: string;
  active?: boolean;
  logout?: boolean;
};

type DashboardNavSection = {
  label: string;
  Icon: LucideIcon;
  items: DashboardNavItem[];
};

const navigation: DashboardNavSection[] = [
  {
    label: "Dashboard",
    Icon: House,
    items: [
      { label: "Home", href: "/vendor/dashboard#vendor-overview" },
      { label: "Dashboard overview", href: "/vendor/dashboard", active: true },
      { label: "Sales summary", href: "/vendor/dashboard#vendor-summary-sales" },
      { label: "Orders summary", href: "/vendor/orders" },
      { label: "Product performance", href: "/vendor/dashboard#vendor-performance" },
      { label: "Seller performance" },
      { label: "Notifications", href: "/vendor/notifications" },
      { label: "Seller recommendations", href: "/vendor/dashboard#vendor-recommendations" },
    ],
  },
  {
    label: "Products",
    Icon: Package,
    items: [
      { label: "Manage products", href: "/vendor/products/manage", active: true },
      { label: "Add a product", href: "/vendor/products/addproduct" },
      { label: "Product catalogue", href: "/vendor/products/manage" },
      { label: "Product information" },
      { label: "Product variations" },
      { label: "Product images" },
      { label: "Product pricing" },
      { label: "Product stock", href: "/vendor/products/manage" },
      { label: "Product status", href: "/vendor/products/manage" },
      { label: "Pending approval", href: "/vendor/products/manage?status=pending" },
      { label: "Rejected products", href: "/vendor/products/manage?status=rejected" },
      { label: "Inactive products", href: "/vendor/products/manage?status=archived" },
      { label: "Product quality/content score" },
    ],
  },
  {
    label: "Orders",
    Icon: ShoppingCart,
    items: [
      { label: "Manage orders", href: "/vendor/orders", active: true },
      { label: "New orders" },
      { label: "Pending orders" },
      { label: "Ready to ship" },
      { label: "Shipped orders" },
      { label: "Delivered orders" },
      { label: "Cancelled orders" },
      { label: "Order details", href: "/vendor/orders" },
      { label: "Print invoices" },
      { label: "Shipping labels" },
      { label: "Order history", href: "/vendor/orders" },
    ],
  },
  {
    label: "Returns Management",
    Icon: RotateCcw,
    items: [
      { label: "Return requests" },
      { label: "Returned products" },
      { label: "Return status" },
      { label: "Return history" },
      { label: "Refund information" },
    ],
  },
  {
    label: "Inventory",
    Icon: Boxes,
    items: [
      { label: "Manage stock", href: "/vendor/products/manage" },
      { label: "Stock updates", href: "/vendor/products/manage" },
      { label: "Low stock" },
      { label: "Out of stock" },
      { label: "Stock movement" },
    ],
  },
  {
    label: "Promotions & Marketing",
    Icon: Megaphone,
    items: [
      { label: "Available campaigns" },
      { label: "Upcoming promotions" },
      { label: "Join a campaign" },
      { label: "Active promotions" },
      { label: "Sponsored products" },
      { label: "Promotion performance" },
    ],
  },
  {
    label: "Finance & Payments",
    Icon: Wallet,
    items: [
      { label: "Wallet", href: "/vendor/wallet" },
      { label: "Account statement" },
      { label: "Sales earnings" },
      { label: "Commission deductions" },
      { label: "Shipping fees" },
      { label: "Payment history" },
      { label: "Payment details" },
      { label: "Bank account information" },
      { label: "Settlement information" },
    ],
  },
  {
    label: "Merchant Studio",
    Icon: Store,
    items: [
      { label: "Plans & subscriptions", href: "/vendor/merchant-studio" },
      { label: "Merchant operations", href: "/vendor/merchant-studio/warehousing" },
    ],
  },
  {
    label: "Store Management",
    Icon: Store,
    items: [
      { label: "Store information", href: "/vendor/profile", active: true },
      { label: "Store name", href: "/vendor/profile" },
      { label: "Store logo" },
      { label: "Store description", href: "/vendor/profile" },
      { label: "Store contact details", href: "/vendor/profile" },
      { label: "Store status", href: "/vendor/profile" },
      { label: "Holiday mode" },
    ],
  },
  {
    label: "Performance",
    Icon: ChartNoAxesCombined,
    items: [
      { label: "Seller score" },
      { label: "Order fulfilment performance" },
      { label: "Cancellation performance" },
      { label: "Product quality" },
      { label: "Customer ratings" },
      { label: "Performance recommendations" },
    ],
  },
  {
    label: "Seller Learning",
    Icon: BookOpen,
    items: [
      { label: "New seller training" },
      { label: "Product listing tutorials" },
      { label: "Order management tutorials" },
      { label: "Promotions training" },
      { label: "Seller policies" },
    ],
  },
  {
    label: "Support",
    Icon: CircleHelp,
    items: [
      { label: "Raise a claim" },
      { label: "Open support requests" },
      { label: "Claim history" },
      { label: "Help centre", href: "/support", active: true },
      { label: "FAQs", href: "/support#support-faq-title" },
    ],
  },
  {
    label: "Account Settings",
    Icon: Settings,
    items: [
      { label: "Personal information", href: "/vendor/profile" },
      { label: "Verification details", href: "/vendor/profile" },
      { label: "Bank details" },
      { label: "Login and security" },
      { label: "Notifications", href: "/vendor/notifications" },
      { label: "Logout", logout: true },
    ],
  },
];

type IndividualVendorDashboardProps = {
  storeName: string;
  verificationStatus: "pending" | "approved" | "rejected";
  activePage?: IndividualVendorPage;
  unreadNotifications: number | null;
  merchantSubscription?: MerchantSubscriptionSummary | null;
  metrics?: {
    totalProducts: number;
    liveProducts: number;
    pendingProducts: number;
    rejectedProducts: number;
    totalStock: number;
    lowStockProducts: number;
    outOfStockProducts: number;
    totalOrders: number;
    grossSalesKobo: number;
  };
  recentOrders?: VendorOrderSummary[];
};

const naira = new Intl.NumberFormat("en-NG", {
  style: "currency",
  currency: "NGN",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function getInitials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

export function IndividualVendorDashboard({
  storeName,
  verificationStatus,
  unreadNotifications,
  metrics,
  recentOrders,
  activePage = "dashboard",
  merchantSubscription = null,
}: IndividualVendorDashboardProps) {
  const initials = getInitials(storeName) || "S";
  const dashboardClassName =
    activePage === "merchant-studio"
      ? "vendor-dashboard vendor-dashboard-individual vendor-dashboard-merchant-studio"
      : "vendor-dashboard vendor-dashboard-individual";

  return (
    <main className={dashboardClassName}>
      <input aria-controls="vendor-dashboard-sidebar" aria-label="Toggle seller navigation" className="vendor-individual-nav-toggle" id="vendor-navigation-toggle" type="checkbox" />
      <label aria-label="Close seller navigation" className="vendor-individual-backdrop" htmlFor="vendor-navigation-toggle" />
      <aside
        aria-label="Seller dashboard navigation"
        className="vendor-dashboard-sidebar vendor-individual-sidebar"
        id="vendor-dashboard-sidebar"
      >
        <div className="vendor-individual-brand">
          <Link aria-label="Go to SpaciMore home" href="/">
            <Image alt="SpaciMore" height={110} src="/header.png" width={344} priority />
          </Link>
          <label aria-label="Close seller navigation" className="vendor-individual-close" htmlFor="vendor-navigation-toggle">
            <X aria-hidden="true" size={20} />
          </label>
        </div>
        <div className="vendor-individual-store">
          <span aria-hidden="true" className="vendor-individual-avatar">{initials}</span>
          <span><strong>{storeName}</strong><small>Individual seller</small></span>
        </div>
        <nav aria-label="Seller workspace" className="vendor-individual-nav">
          <span className="vendor-individual-nav-label">SELLER WORKSPACE</span>
          {navigation.map(({ label, Icon, items }, index) => {
            const isCurrentSection = items.some(({ href }) => (
              (href === "/vendor/merchant-studio" && activePage === "merchant-studio")
              || (href === "/vendor/wallet" && activePage === "wallet")
            ));
            return (
              <details className={`vendor-individual-nav-section${isCurrentSection || (index === 0 && activePage === "dashboard") ? " is-current" : ""}`} key={label} open={isCurrentSection || (index === 0 && activePage === "dashboard")}>
                <summary>
                  <Icon aria-hidden="true" size={18} />
                  <span>{label}</span>
                  <ChevronDown aria-hidden="true" className="vendor-individual-nav-chevron" size={15} />
                </summary>
                <div className="vendor-individual-nav-children">
                  {items.map(({ label: itemLabel, href, active, logout }) => {
                    if (logout) {
                      return (
                        <form action={signOutAction} className="vendor-individual-nav-signout" key={itemLabel}>
                          <button type="submit"><LogOut aria-hidden="true" size={15} />{itemLabel}</button>
                        </form>
                      );
                    }
                    if (!href) {
                      return <span aria-disabled="true" className="vendor-individual-nav-disabled" key={itemLabel}>{itemLabel}<small>Coming soon</small></span>;
                    }
                    const isActive = (active && activePage === "dashboard")
                      || (href === "/vendor/merchant-studio" && activePage === "merchant-studio")
                      || (href === "/vendor/wallet" && activePage === "wallet");
                    return (
                      <Link
                        aria-current={isActive ? "page" : undefined}
                        className={`vendor-individual-nav-link${isActive ? " is-active" : ""}`}
                        href={href}
                        key={itemLabel}
                      >
                        {itemLabel}
                      </Link>
                    );
                  })}
                </div>
              </details>
            );
          })}
        </nav>
        <div className="vendor-individual-sidebar-footer">
          <Link href="/"><ShoppingBag aria-hidden="true" size={17} />Visit marketplace</Link>
          <form action={signOutAction}><button type="submit"><LogOut aria-hidden="true" size={17} />Sign out</button></form>
        </div>
      </aside>

      <div className="vendor-individual-workspace">
        <header className="vendor-individual-header">
          <label aria-label="Open seller navigation" className="vendor-individual-menu" htmlFor="vendor-navigation-toggle">
            <Menu aria-hidden="true" size={21} />
          </label>
          <div className="vendor-individual-header-title">
            <span>SELLER WORKSPACE</span>
            <strong>{activePage === "merchant-studio" ? "Merchant Studio" : activePage === "wallet" ? "Wallet" : "Dashboard overview"}</strong>
          </div>
          <Link className="vendor-individual-market-link" href="/">
            Visit marketplace <ArrowRight aria-hidden="true" size={16} />
          </Link>
          <Link
            aria-label={unreadNotifications === null
              ? "Notifications unavailable"
              : unreadNotifications ? `View notifications, ${unreadNotifications} unread` : "View notifications"}
            className="vendor-individual-header-notifications"
            href="/vendor/notifications"
            title="View notifications"
          >
            <Bell aria-hidden="true" size={19} />
            {unreadNotifications === null ? (
              <span className="vendor-individual-notification-count is-unavailable">!</span>
            ) : unreadNotifications ? (
              <span className="vendor-individual-notification-count">{unreadNotifications > 99 ? "99+" : unreadNotifications}</span>
            ) : null}
          </Link>
          <span aria-label={`${storeName} store`} className="vendor-individual-header-avatar">{initials}</span>
        </header>

        <div className="vendor-dashboard-content vendor-individual-content" id="vendor-overview">
          {activePage === "merchant-studio" ? (
            <>
              <section aria-label="Merchant Studio overview" className="vendor-individual-welcome">
                <div>
                  <span className="vendor-individual-eyebrow">YOUR SPACIMORE STORE</span>
                  <h1>Merchant Studio</h1>
                  <p>{merchantSubscription ? "Review your Merchant Studio subscription." : `Choose the fulfillment plan that works best for ${storeName}.`}</p>
                </div>
              </section>
              <MerchantStudio subscription={merchantSubscription} />
            </>
          ) : activePage === "wallet" ? (
            <>
              <section aria-label="Wallet overview" className="vendor-individual-welcome">
                <div>
                  <span className="vendor-individual-eyebrow">FINANCE &amp; PAYMENTS</span>
                  <h1>Wallet</h1>
                  <p>View your seller wallet and payment activity.</p>
                </div>
              </section>
              <section aria-label="Seller wallet" className="vendor-individual-panel vendor-individual-wallet">
                <span className="vendor-individual-summary-icon"><Wallet aria-hidden="true" size={22} /></span>
                <div>
                  <h2>Seller wallet coming soon</h2>
                  <p>Your seller balance and transaction history will appear here when wallet services are available.</p>
                </div>
              </section>
            </>
          ) : (
            <>
              <section aria-label="Dashboard welcome" className="vendor-individual-welcome">
                <div>
                  <span className="vendor-individual-eyebrow">YOUR SPACIMORE STORE</span>
                  <h1>Welcome back, {storeName}</h1>
                  <p>Keep track of your products, orders, and store activity from one place.</p>
                </div>
                {verificationStatus === "approved" ? (
                  <Link className="vendor-individual-primary-button" href="/vendor/merchant-studio">
                    <Store aria-hidden="true" size={18} /> Merchant Studio
                  </Link>
                ) : null}
              </section>

          <section
            aria-labelledby="vendor-notification-title"
            className={`vendor-individual-notification status-${verificationStatus}`}
            id="vendor-notifications"
          >
            <span className="vendor-individual-notification-icon"><Bell aria-hidden="true" size={19} /></span>
            <div>
              <h2 id="vendor-notification-title">
                {verificationStatus === "approved"
                  ? "Your seller account is approved"
                  : verificationStatus === "rejected"
                    ? "Your application needs attention"
                    : "Your seller application is under review"}
              </h2>
              <p>
                {verificationStatus === "approved"
                  ? "Your store is ready. Add products and keep your stock up to date."
                  : verificationStatus === "rejected"
                    ? "Your application was not approved. Contact seller support for help with next steps."
                    : "You can explore your dashboard while we review your application. Product listing unlocks after approval."}
              </p>
            </div>
            <span className="vendor-individual-status-pill">{verificationStatus}</span>
          </section>

          <section aria-label="Store summary" className="vendor-individual-summary">
            <Link className="vendor-individual-summary-card" href="/vendor/products/manage?status=live" id="vendor-performance">
              <span className="vendor-individual-summary-icon"><Package aria-hidden="true" size={20} /></span>
              <span><small>Live products</small><strong>{metrics?.liveProducts ?? 0}</strong></span>
              <ArrowRight aria-hidden="true" className="vendor-individual-summary-arrow" size={17} />
            </Link>
            <Link className="vendor-individual-summary-card" href="/vendor/products/manage?status=pending">
              <span className="vendor-individual-summary-icon"><Eye aria-hidden="true" size={20} /></span>
              <span><small>Pending approval</small><strong>{metrics?.pendingProducts ?? 0}</strong></span>
              <ArrowRight aria-hidden="true" className="vendor-individual-summary-arrow" size={17} />
            </Link>
            <Link className="vendor-individual-summary-card" href="/vendor/orders">
              <span className="vendor-individual-summary-icon"><ShoppingCart aria-hidden="true" size={20} /></span>
              <span><small>Orders received</small><strong>{metrics?.totalOrders ?? 0}</strong></span>
              <ArrowRight aria-hidden="true" className="vendor-individual-summary-arrow" size={17} />
            </Link>
            <Link className="vendor-individual-summary-card" href="/vendor/orders" id="vendor-summary-sales">
              <span className="vendor-individual-summary-icon"><Banknote aria-hidden="true" size={20} /></span>
              <span><small>Gross sales</small><strong>{naira.format((metrics?.grossSalesKobo ?? 0) / 100)}</strong></span>
              <ArrowRight aria-hidden="true" className="vendor-individual-summary-arrow" size={17} />
            </Link>
          </section>

          <section aria-labelledby="vendor-inventory-title" className="vendor-individual-panel">
            <div className="vendor-individual-section-heading">
              <div><h2 id="vendor-inventory-title">Product &amp; inventory health</h2><p>A quick view of your current catalogue.</p></div>
              <Link href="/vendor/products/manage">Manage products <ArrowRight aria-hidden="true" size={15} /></Link>
            </div>
            <div className="vendor-individual-inventory-grid">
              <div><span className="vendor-individual-inventory-icon"><Store aria-hidden="true" size={18} /></span><span><small>Total products</small><strong>{metrics?.totalProducts ?? 0}</strong></span></div>
              <div><span className="vendor-individual-inventory-icon"><ShieldCheck aria-hidden="true" size={18} /></span><span><small>Rejected</small><strong>{metrics?.rejectedProducts ?? 0}</strong></span></div>
              <div><span className="vendor-individual-inventory-icon"><Activity aria-hidden="true" size={18} /></span><span><small>Low stock (1–5)</small><strong>{metrics?.lowStockProducts ?? 0}</strong></span></div>
              <div><span className="vendor-individual-inventory-icon"><Boxes aria-hidden="true" size={18} /></span><span><small>Units in stock</small><strong>{metrics?.totalStock ?? 0}</strong></span></div>
            </div>
          </section>

          <section aria-labelledby="individual-recent-orders" className="vendor-individual-panel">
            <div className="vendor-individual-section-heading">
              <div><h2 id="individual-recent-orders">Recent orders</h2><p>Your latest order activity.</p></div>
              <Link href="/vendor/orders">View all <ArrowRight aria-hidden="true" size={15} /></Link>
            </div>
            {recentOrders?.length ? (
              <div className="vendor-dashboard-orders vendor-dashboard-orders-list vendor-individual-order-list">
                {recentOrders.map((order) => (
                  <Link href={`/vendor/orders/${order.id}`} key={order.id}>
                    <span className="vendor-individual-order-icon"><ClipboardList aria-hidden="true" size={18} /></span>
                    <span className="vendor-individual-order-copy">
                      <strong>Order #{order.id.slice(0, 8).toUpperCase()}</strong>
                      <small>{order.itemCount} item{order.itemCount === 1 ? "" : "s"} · {order.paymentStatus} · {order.status}</small>
                    </span>
                    <span className="vendor-individual-order-date">
                      {new Intl.DateTimeFormat("en-NG", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(order.createdAt))}
                    </span>
                    <ArrowRight aria-hidden="true" className="vendor-individual-summary-arrow" size={17} />
                  </Link>
                ))}
              </div>
            ) : (
              <div className="vendor-individual-empty-orders">
                <ShoppingCart aria-hidden="true" size={24} />
                <div><strong>No orders yet</strong><p>When customers order from your store, they will appear here.</p></div>
              </div>
            )}
          </section>

          <section aria-labelledby="vendor-recommendations-title" className="vendor-individual-recommendation" id="vendor-recommendations">
            <span className="vendor-individual-recommendation-icon"><ChartNoAxesCombined aria-hidden="true" size={20} /></span>
            <div>
              <span className="vendor-individual-eyebrow">SELLER RECOMMENDATION</span>
              <h2 id="vendor-recommendations-title">
                {verificationStatus !== "approved"
                  ? "Keep an eye on your application"
                  : metrics?.totalProducts === 0
                    ? "Add your first product"
                    : metrics?.outOfStockProducts
                      ? "Restock unavailable products"
                      : "Keep your catalogue up to date"}
              </h2>
              <p>
                {verificationStatus !== "approved"
                  ? "Product publishing becomes available as soon as your seller account is approved."
                  : metrics?.totalProducts === 0
                    ? "A complete, accurate listing helps customers discover your store."
                    : metrics?.outOfStockProducts
                      ? `${metrics.outOfStockProducts} live product${metrics.outOfStockProducts === 1 ? " is" : "s are"} out of stock. Update inventory to keep listings accurate.`
                      : "Review product details and stock levels regularly to keep your store ready for customers."}
              </p>
            </div>
            <Link href={verificationStatus === "approved" ? "/vendor/products/manage" : "/support"}>
              {verificationStatus === "approved" ? "Review products" : "Get help"} <ArrowRight aria-hidden="true" size={15} />
            </Link>
          </section>

          <section aria-label="Seller support" className="vendor-individual-support">
            <span><Headphones aria-hidden="true" size={20} /></span>
            <div><strong>Need a hand?</strong><p>Visit the help centre for answers about selling on SpaciMore.</p></div>
            <Link href="/support">Visit help centre <ArrowRight aria-hidden="true" size={15} /></Link>
          </section>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
