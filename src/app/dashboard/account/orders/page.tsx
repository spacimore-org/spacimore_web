import Link from "next/link";
import { Package, ShoppingBag } from "lucide-react";
import { getCustomerAccount, getCustomerOrders } from "@/lib/customer-account";
import "./orders.css";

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

export default async function OrdersPage() {
  const { supabase, user } = await getCustomerAccount();
  const { orders, totalCount } = await getCustomerOrders(supabase, user.id, 50);

  return (
    <div className="orders-page">
      <header className="account-page-heading">
        <div>
          <span className="account-page-eyebrow">YOUR SHOPPING</span>
          <h1>My orders</h1>
          <p>Review the status and details of your orders.</p>
        </div>
        <Link className="overview-shop-button" href="/dashboard">
          <ShoppingBag aria-hidden="true" size={18} />
          Shop now
        </Link>
      </header>
      <section aria-label="Order history" className="account-panel">
        <div className="account-panel-heading">
          <h2>Order history</h2>
          <span>{totalCount} {totalCount === 1 ? "order" : "orders"}</span>
        </div>
        {orders.length === 0 ? (
          <div className="account-empty-state">
            <span className="overview-empty-icon"><Package aria-hidden="true" size={24} /></span>
            <h3>You haven’t placed an order yet</h3>
            <p>When you shop on SpaciMore, your order history and updates will show here.</p>
            <Link className="overview-shop-button" href="/dashboard">Browse the marketplace</Link>
          </div>
        ) : (
          <>
            <div className="account-order-list">
              {orders.map((order) => (
                <article className="account-order-row" key={order.id}>
                  <span className="overview-order-icon"><Package aria-hidden="true" size={19} /></span>
                  <span className="account-order-main">
                    <Link href={`/dashboard/account/orders/${order.id}`}>
                      <strong>Order #{formatOrderId(order.id)}</strong>
                    </Link>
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
            {totalCount > orders.length && (
              <p className="account-list-note">Showing the latest {orders.length} of {totalCount} orders.</p>
            )}
          </>
        )}
      </section>
    </div>
  );
}
