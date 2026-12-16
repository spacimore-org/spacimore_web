import Link from "next/link";
import {
  formatNaira,
  formatStatus,
  parseFulfillmentOrders,
  parseOperationsShipments,
} from "./data";
import { requireOperationsPermission } from "@/lib/operations-access";
import "./shipments.css";

export const instant = false;

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-NG", { dateStyle: "medium" }).format(new Date(value));
}

export default async function OperationsShipmentsPage() {
  const supabase = await requireOperationsPermission("shipments.manage");
  const [ordersResult, shipmentsResult] = await Promise.all([
    supabase.rpc("admin_list_orders_needing_fulfillment"),
    supabase.rpc("admin_list_shipments", {
      p_search: null,
      p_status: null,
      p_delivery_method: null,
      p_page: 1,
      p_page_size: 50,
    }),
  ]);

  if (ordersResult.error) {
    console.error("Unable to load orders needing fulfillment.", ordersResult.error);
    throw new Error("Orders needing fulfillment are temporarily unavailable.");
  }
  if (shipmentsResult.error) {
    console.error("Unable to load shipment summaries.", shipmentsResult.error);
    throw new Error("Shipment summaries are temporarily unavailable.");
  }

  const orders = parseFulfillmentOrders(ordersResult.data);
  const shipments = parseOperationsShipments(shipmentsResult.data);

  return (
    <main className="operations-shipments">
      <header className="operations-heading">
        <div>
          <span>MARKETPLACE OPERATIONS</span>
          <h1>Fulfillment</h1>
          <p>Prepare paid orders, create seller shipments, and keep delivery statuses current.</p>
        </div>
        <Link href="/dashboard">Back to marketplace</Link>
      </header>
      <nav className="operations-panel" aria-label="Warehouse operations">
        <Link className="operations-action-link" href="/operations/warehousing">Merchant warehousing &amp; fulfilment</Link>
      </nav>

      <section className="operations-panel" aria-labelledby="fulfillment-orders">
        <div className="operations-panel-heading">
          <div>
            <h2 id="fulfillment-orders">Orders needing fulfillment</h2>
            <p>Only paid orders with stock confirmed are listed.</p>
          </div>
          <span>{orders.length}</span>
        </div>
        {orders.length ? (
          <ul className="operations-order-list">
            {orders.map((order) => (
              <li key={order.id}>
                <div>
                  <Link href={`/operations/shipments/orders/${order.id}`}>
                    <strong>Order #{order.id.slice(0, 8).toUpperCase()}</strong>
                  </Link>
                  <small>{formatDate(order.created_at)} · {order.item_count} item{order.item_count === 1 ? "" : "s"} · {order.vendor_count} seller{order.vendor_count === 1 ? "" : "s"}</small>
                </div>
                <div className="operations-order-total">
                  <strong>{formatNaira(order.total_kobo)}</strong>
                  <small>Customer delivery: {formatNaira(order.delivery_fee_kobo)}</small>
                </div>
                <Link className="operations-action-link" href={`/operations/shipments/orders/${order.id}`}>Plan delivery</Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="operations-empty">No paid orders are waiting for shipment planning.</p>
        )}
      </section>

      <section className="operations-panel" aria-labelledby="shipment-list">
        <div className="operations-panel-heading">
          <div>
            <h2 id="shipment-list">Recent shipments</h2>
            <p>Update delivery progress and carrier tracking details.</p>
          </div>
          <span>{shipments.length}</span>
        </div>
        {shipments.length ? (
          <ul className="operations-shipment-list">
            {shipments.map((shipment) => (
              <li key={shipment.id}>
                <div>
                  <Link href={`/operations/shipments/${shipment.id}`}>
                    <strong>Order #{shipment.order_id.slice(0, 8).toUpperCase()}</strong>
                  </Link>
                  <small>{shipment.vendor_name} · {shipment.tracking_number}</small>
                </div>
                <span className={`operations-status status-${shipment.status}`}>{formatStatus(shipment.status)}</span>
                <small>{formatStatus(shipment.delivery_partner_name ?? shipment.delivery_method)}</small>
              </li>
            ))}
          </ul>
        ) : (
          <p className="operations-empty">No shipments have been created yet.</p>
        )}
      </section>
    </main>
  );
}
