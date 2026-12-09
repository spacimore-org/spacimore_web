import { isAuthSessionMissingError } from "@supabase/supabase-js";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getVendorOrders } from "@/lib/vendor-orders";
import "../../products/vendor-products.css";

const naira = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" });
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const instant = false;

export default async function VendorOrderDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!uuidPattern.test(id)) notFound();

  await connection();
  const supabase = await createClient();
  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError && !isAuthSessionMissingError(authError)) throw authError;
  if (!auth.user) redirect("/login");
  if (auth.user.user_metadata.account_role !== "seller") redirect("/dashboard");
  if (auth.user.user_metadata.account_verified !== true || !auth.user.email_confirmed_at) {
    redirect("/verify-account");
  }

  const { rows, error } = await getVendorOrders(supabase, id);
  if (error) {
    console.error("Unable to load vendor order details.", error);
    throw new Error("Order details are temporarily unavailable.");
  }
  if (!rows.length) notFound();

  const order = rows[0];
  const subtotal = rows.reduce((sum, item) => sum + Number(item.vendor_subtotal_kobo), 0);

  return (
    <main className="vendor-products">
      <Link href="/vendor/orders">← Back to orders</Link>
      <h1>Order {id.slice(0, 8)}</h1>
      <p className="vendor-products-note">
        Placed {new Intl.DateTimeFormat("en", { dateStyle: "long", timeZone: "UTC" }).format(new Date(order.created_at))}
        {" · "}Payment: <strong>{order.payment_status}</strong>
        {" · "}Order: <strong>{order.order_status}</strong>
      </p>
      <section aria-labelledby="vendor-order-items">
        <h2 id="vendor-order-items">Your items</h2>
        <ul className="vendor-product-list">
          {rows.map((item) => (
            <li key={item.item_id}>
              <div>
                <strong>{item.product_name}</strong>
                <span>{naira.format(Number(item.unit_price_kobo) / 100)} × {item.quantity}</span>
                {item.selected_options.color || item.selected_options.size ? (
                  <span>
                    {[item.selected_options.color && `Color: ${item.selected_options.color}`, item.selected_options.size && `Size: ${item.selected_options.size}`]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                ) : null}
              </div>
              <strong>{naira.format(Number(item.vendor_subtotal_kobo) / 100)}</strong>
            </li>
          ))}
        </ul>
        <p><strong>Your subtotal:</strong> {naira.format(subtotal / 100)} {order.currency}</p>
      </section>
      <p className="vendor-products-note">Order fulfillment status is managed centrally; vendors cannot change payment or shared order status.</p>
    </main>
  );
}
