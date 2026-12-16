import Link from "next/link";
import { ArrowRight, MapPin, Package, Settings, ShoppingBag } from "lucide-react";
import { WalletBalances } from "@/components/vendor-wallet-balances";
import { getCustomerAccount, getCustomerOrders } from "@/lib/customer-account";
import "./overview.css";

const currencyFormatter = new Intl.NumberFormat("en-NG", {
  style: "currency",
  currency: "NGN",
  maximumFractionDigits: 2,
});

function formatOrderId(id: string) {
  return id.slice(0, 8).toUpperCase();
}

function formatStatus(status: string) {
  return status.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default async function OverviewPage() {
  const { supabase, user, displayName } = await getCustomerAccount();
  const { orders, totalCount } = await getCustomerOrders(supabase, user.id, 5);

  return (
    <div className="overview-page">
      <section className="overview-welcome">
        <div>
          <span className="overview-eyebrow">YOUR SPACIMORE ACCOUNT</span>
          <h1>Account Overview</h1>
          <p>Welcome back, {displayName}. Manage your shopping and account details.</p>
        </div>
        <Link className="overview-shop-button" href="/dashboard">
          <ShoppingBag aria-hidden="true" size={18} />
          Continue shopping
        </Link>
      </section>

      <WalletBalances compact walletHref="/dashboard/account/wallet" />

      <section aria-label="Account summary" className="overview-summary-grid">
        <Link className="overview-summary-card" href="/dashboard/account/orders">
          <span className="overview-summary-icon"><Package aria-hidden="true" size={21} /></span>
          <span className="overview-summary-copy">
            <span>Orders placed</span>
            <strong>{totalCount}</strong>
          </span>
          <ArrowRight aria-hidden="true" className="overview-summary-arrow" size={18} />
        </Link>
        <Link className="overview-summary-card" href="/dashboard/account/addresses">
          <span className="overview-summary-icon"><MapPin aria-hidden="true" size={21} /></span>
          <span className="overview-summary-copy">
            <span>Address Book</span>
            <strong>Manage addresses</strong>
          </span>
          <ArrowRight aria-hidden="true" className="overview-summary-arrow" size={18} />
        </Link>
        <Link className="overview-summary-card" href="/dashboard/account/settings">
          <span className="overview-summary-icon"><Settings aria-hidden="true" size={21} /></span>
          <span className="overview-summary-copy">
            <span>Account details</span>
            <strong>Manage your profile</strong>
          </span>
          <ArrowRight aria-hidden="true" className="overview-summary-arrow" size={18} />
        </Link>
      </section>

      <section className="overview-orders-panel">
        <div className="overview-section-heading">
          <div>
            <h2>Recent orders</h2>
            <p>Your latest order activity</p>
          </div>
          {totalCount > 0 && (
            <Link href="/dashboard/account/orders">
              View all <ArrowRight aria-hidden="true" size={16} />
            </Link>
          )}
        </div>
        {orders.length === 0 ? (
          <div className="overview-empty-state">
            <span className="overview-empty-icon"><Package aria-hidden="true" size={24} /></span>
            <h3>No orders yet</h3>
            <p>Your orders will appear here after you shop on SpaciMore.</p>
            <Link className="overview-shop-button" href="/dashboard">Explore the marketplace</Link>
          </div>
        ) : (
          <div className="overview-order-list">
            {orders.map((order) => (
              <article className="overview-order-row" key={order.id}>
                <span className="overview-order-icon"><Package aria-hidden="true" size={19} /></span>
                <span className="overview-order-main">
                  <strong>Order #{formatOrderId(order.id)}</strong>
                  <small>
                    {new Intl.DateTimeFormat("en-NG", { dateStyle: "medium" }).format(new Date(order.created_at))}
                  </small>
                </span>
                <span className="account-order-statuses">
                  <span className={`overview-order-status status-${order.status}`}>
                    Order: {formatStatus(order.status)}
                  </span>
                  <span className={`overview-order-status payment-status-${order.payment_status}`}>
                    Payment: {formatStatus(order.payment_status)}
                  </span>
                </span>
                <strong className="overview-order-total">
                  {currencyFormatter.format(Number(order.total_kobo) / 100)}
                </strong>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
