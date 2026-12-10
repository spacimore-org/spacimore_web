import { isAuthSessionMissingError } from "@supabase/supabase-js";
import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getVendorOrders, summarizeVendorOrders } from "@/lib/vendor-orders";
import "../products/vendor-products.css";

const naira = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" });

export const instant = false;

export default async function VendorOrdersPage() {
  await connection();
  const supabase = await createClient();
  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError && !isAuthSessionMissingError(authError)) throw authError;
  if (!auth.user) redirect("/login");
  if (auth.user.user_metadata.account_role !== "seller") redirect("/dashboard");
  if (auth.user.user_metadata.account_verified !== true || !auth.user.email_confirmed_at) {
    redirect("/verify-account");
  }

  const { rows, error } = await getVendorOrders(supabase);
  if (error) console.error("Unable to load vendor order summaries.", error);
  const orders = summarizeVendorOrders(rows);

  return (
    <main className="vendor-products vendor-orders-page">
      <header className="vendor-orders-intro">
        <div>
          <Link className="vendor-orders-back" href="/vendor/dashboard">
            <span aria-hidden="true" className="vendor-orders-back-icon"><ChevronLeft size={20} strokeWidth={2.5} /></span>
            Back to dashboard
          </Link>
          <p className="vendor-orders-eyebrow">Store management</p>
          <h1>Orders</h1>
          <p className="vendor-orders-description">Review your sales and track the items customers ordered from your store.</p>
          <p className="vendor-orders-privacy">Customer delivery details are not shown here.</p>
        </div>
        {!error ? <span className="vendor-orders-count">{orders.length} {orders.length === 1 ? "order" : "orders"}</span> : null}
      </header>

      {error ? (
        <p className="vendor-product-error" role="alert">Your orders are not available right now. Please try again later.</p>
      ) : orders.length ? (
        <div className="vendor-orders-list">
          <div className="vendor-orders-header">
            <div>Order</div>
            <div>Date</div>
            <div>Products</div>
            <div>Payment & status</div>
            <div>Your subtotal</div>
          </div>
          {orders.map((order) => (
            <div className="vendor-order-row" key={order.id}>
              <div className="vendor-order-number" data-label="Order">
                <Link href={`/vendor/orders/${order.id}`}><strong>{order.id.slice(0, 8)}</strong></Link>
                <small>{order.itemCount} item{order.itemCount !== 1 ? "s" : ""}</small>
              </div>
              <div className="vendor-order-date" data-label="Date">
                {new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(order.createdAt))}
              </div>
              <div className="vendor-order-products" data-label="Products">
                {order.products.map((product) => <span key={product}>{product}</span>)}
              </div>
              <div className="vendor-order-payment" data-label="Payment & status">
                <span className={`vendor-product-status status-${order.paymentStatus}`}>
                  Payment: {order.paymentStatus}
                </span>
                <small>Order: {order.status}</small>
              </div>
              <div className="vendor-order-earnings" data-label="Your subtotal">{naira.format(order.vendorSubtotalKobo / 100)}</div>
            </div>
          ))}
        </div>
      ) : (
        <div className="vendor-orders-empty">
          <strong>No orders yet</strong>
          <p>When customers order from your store, you’ll find them here.</p>
        </div>
      )}
    </main>
  );
}
