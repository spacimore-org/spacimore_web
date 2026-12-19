import Link from "next/link";
import { notFound } from "next/navigation";
import { updateShipmentEta, updateShipmentStatus, updateShipmentTracking } from "../actions";
import { formatAddress, formatNaira, formatStatus, parseShipmentDetail } from "../data";
import { ShipbubbleBookingPanel } from "../shipbubble-booking-panel";
import { requireOperationsPermission } from "@/lib/operations-access";
import "../shipments.css";

export const instant = false;

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const allowedNextStatuses: Record<string, string[]> = {
  awaiting_vendor: ["ready_for_pickup", "assigned", "in_transit"],
  ready_for_pickup: ["assigned", "picked_up", "in_transit", "delivery_failed"],
  assigned: ["picked_up", "delivery_failed"],
  picked_up: ["in_transit", "delivery_failed"],
  in_transit: ["delivered", "delivery_failed", "returned"],
  delivery_failed: ["assigned", "picked_up", "in_transit", "returned"],
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-NG", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

export default async function ShipmentDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!uuidPattern.test(id)) notFound();

  const supabase = await requireOperationsPermission("shipments.manage");
  const { data, error } = await supabase.rpc("admin_get_shipment", { p_shipment_id: id });
  if (error) {
    if (error.code === "P0002") notFound();
    console.error("Unable to load shipment details.", error);
    throw new Error("Shipment details are temporarily unavailable.");
  }

  const shipment = parseShipmentDetail(data);
  const { data: rawShipbubbleInfo, error: shipbubbleInfoError } = await supabase.rpc(
    "admin_get_shipbubble_booking_info",
    { p_shipment_id: id },
  );
  if (shipbubbleInfoError) {
    console.error("Unable to load Shipbubble booking status.", shipbubbleInfoError);
    throw new Error("Shipbubble booking status is temporarily unavailable.");
  }
  const shipbubbleInfo = rawShipbubbleInfo && typeof rawShipbubbleInfo === "object"
    ? rawShipbubbleInfo as Record<string, unknown>
    : {};
  const shipbubbleBookingState = typeof shipbubbleInfo.booking_state === "string"
    ? shipbubbleInfo.booking_state
    : "not_booked";
  const pickupDate = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const nextStatuses = allowedNextStatuses[shipment.status] ?? [];
  const etaAction = updateShipmentEta.bind(null, shipment.id);
  const statusAction = updateShipmentStatus.bind(null, shipment.id);
  const trackingAction = updateShipmentTracking.bind(null, shipment.id);

  return (
    <main className="operations-shipments">
      <Link className="operations-back" href="/operations/shipments">← Back to fulfillment</Link>
      <header className="operations-heading">
        <div>
          <span>SHIPMENT DETAILS</span>
          <h1>Order #{shipment.order_id.slice(0, 8).toUpperCase()}</h1>
          <p>{shipment.vendor_name} · Created {formatDate(shipment.created_at)}</p>
        </div>
        <span className="operations-status status-current">{formatStatus(shipment.status)}</span>
      </header>

      <section className="operations-panel" aria-labelledby="shipment-summary">
        <div className="operations-panel-heading">
          <div>
            <h2 id="shipment-summary">Delivery details</h2>
            <p>Payment: {formatStatus(shipment.payment_status)} · Order: {formatStatus(shipment.order_status)}</p>
          </div>
        </div>
        <dl className="operations-order-details">
          <div><dt>SpaciMore reference</dt><dd>{shipment.tracking_number}</dd></div>
          <div><dt>Delivery method</dt><dd>{formatStatus(shipment.delivery_partner_name ?? shipment.delivery_method)}</dd></div>
          {typeof shipbubbleInfo.courier_name === "string" ? (
            <div><dt>Shipbubble courier</dt><dd>{shipbubbleInfo.courier_name}</dd></div>
          ) : null}
          {typeof shipbubbleInfo.order_id === "string" ? (
            <div><dt>Shipbubble label</dt><dd>{shipbubbleInfo.order_id}</dd></div>
          ) : null}
          {typeof shipbubbleInfo.status === "string" ? (
            <div><dt>Courier status</dt><dd>{formatStatus(shipbubbleInfo.status)}</dd></div>
          ) : null}
          <div><dt>Carrier cost</dt><dd>{formatNaira(shipment.delivery_fee_kobo)}</dd></div>
          <div><dt>Deliver to</dt><dd>{formatAddress(shipment.delivery_address)}</dd></div>
          {shipment.estimated_delivery_date ? (
            <div><dt>Estimated delivery</dt><dd>{new Intl.DateTimeFormat("en-NG", { dateStyle: "medium" }).format(new Date(`${shipment.estimated_delivery_date}T00:00:00`))}</dd></div>
          ) : null}
          <div><dt>Items</dt><dd>{shipment.items.map((item) => `${item.product_name} × ${item.quantity}`).join(", ")}</dd></div>
          {typeof shipbubbleInfo.waybill_url === "string" ? (
            <div><dt>Waybill</dt><dd><a href={shipbubbleInfo.waybill_url} rel="noopener noreferrer" target="_blank">Download waybill</a></dd></div>
          ) : null}
        </dl>
      </section>

      <ShipbubbleBookingPanel
        bookingState={shipbubbleBookingState}
        pickupDate={pickupDate}
        shipmentId={shipment.id}
      />

      {shipment.status !== "delivered" && shipment.status !== "returned" ? (
        <section className="operations-panel" aria-labelledby="shipment-eta">
          <div className="operations-panel-heading">
            <div>
              <h2 id="shipment-eta">Estimated delivery</h2>
              <p>Set or revise the date shown to the customer.</p>
            </div>
          </div>
          <form action={etaAction} className="operations-form">
            <label>
              Estimated date
              <input defaultValue={shipment.estimated_delivery_date ?? ""} name="estimated_delivery_date" type="date" />
            </label>
            <button className="operations-primary-button" type="submit">Save estimated date</button>
          </form>
        </section>
      ) : null}

      {nextStatuses.length ? (
        <section className="operations-panel" aria-labelledby="shipment-status-update">
          <div className="operations-panel-heading">
            <div>
              <h2 id="shipment-status-update">Update delivery status</h2>
              <p>Order status changes to Shipped at pickup/in transit, and Delivered when every shipment is delivered.</p>
            </div>
          </div>
          <form action={statusAction} className="operations-form">
            <label>
              New status
              <select defaultValue={nextStatuses[0]} name="status" required>
                {nextStatuses.map((status) => <option key={status} value={status}>{formatStatus(status)}</option>)}
              </select>
            </label>
            <label>
              Internal operations note (optional)
              <textarea maxLength={500} name="description" rows={3} />
            </label>
            <button className="operations-primary-button" type="submit">Save status update</button>
          </form>
        </section>
      ) : null}

      {shipment.status !== "delivered" && shipment.status !== "returned" ? (
        <section className="operations-panel" aria-labelledby="shipment-tracking">
          <div className="operations-panel-heading">
            <div>
              <h2 id="shipment-tracking">Carrier tracking</h2>
              <p>Add the courier reference and secure tracking link customers can use.</p>
            </div>
          </div>
          <form action={trackingAction} className="operations-form">
            <label>
              Carrier tracking number
              <input defaultValue={shipment.carrier_tracking_number ?? ""} maxLength={120} name="carrier_tracking_number" />
            </label>
            <label>
              HTTPS tracking link
              <input defaultValue={shipment.tracking_url ?? ""} maxLength={2048} name="tracking_url" type="url" />
            </label>
            <button className="operations-primary-button" type="submit">Save tracking details</button>
          </form>
        </section>
      ) : null}

      <section className="operations-panel" aria-labelledby="shipment-history">
        <div className="operations-panel-heading">
          <div>
            <h2 id="shipment-history">Status history</h2>
            <p>Most recent activity first.</p>
          </div>
        </div>
        {shipment.events.length ? (
          <ol className="operations-event-list">
            {shipment.events.map((event, index) => (
              <li key={`${event.status}:${event.created_at}:${index}`}>
                <span className="operations-status status-current">{formatStatus(event.status)}</span>
                <div><strong>{event.description}</strong><small>{formatDate(event.created_at)}</small></div>
              </li>
            ))}
          </ol>
        ) : <p className="operations-empty">No status updates have been recorded.</p>}
      </section>
    </main>
  );
}
