import { isAuthSessionMissingError } from "@supabase/supabase-js";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getVendorOrders, summarizeVendorOrders } from "@/lib/vendor-orders";
import "../products/vendor-products.css";

const naira = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" });

export const instant = false;

export default async function VendorOrdersPage() {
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
    <main className="vendor-products">
      <Link href="/vendor/dashboard">← Back to dashboard</Link>
      <h1>Orders</h1>
      <p className="vendor-products-note">Orders are limited to items from your store. Customer delivery details are not shown here.</p>

      {error ? (
        <p className="vendor-product-error" role="alert">Your orders are not available right now. Please try again later.</p>
      ) : orders.length ? (
        <div className="vendor-orders-list">
          <div className="vendor-orders-header">
            <div>Order</div>
            <div>Date</div>
            <div>Your products</div>
            <div>Payment / status</div>
            <div>Your subtotal</div>
          </div>
          {orders.map((order) => (
            <div className="vendor-order-row" key={order.id}>
              <div>
                <Link href={`/vendor/orders/${order.id}`}><strong>{order.id.slice(0, 8)}</strong></Link>
                <small>{order.itemCount} item{order.itemCount !== 1 ? "s" : ""}</small>
              </div>
              <div>{new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(order.createdAt))}</div>
              <div>{order.products.map((product) => <span key={product}>{product}</span>)}</div>
              <div>
                <span className={`vendor-product-status status-${order.paymentStatus}`}>
                  Payment: {order.paymentStatus}
                </span>
                <small>Order: {order.status}</small>
              </div>
              <div className="vendor-order-earnings">{naira.format(order.vendorSubtotalKobo / 100)}</div>
            </div>
          ))}
        </div>
      ) : (
        <p className="vendor-products-note">You have no orders yet.</p>
      )}
    </main>
  );
}
