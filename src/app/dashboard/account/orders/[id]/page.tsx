import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { getCustomerAccount } from "@/lib/customer-account";
import { submitCustomerOrderRequest } from "./actions";
import "./order-detail.css";

type JsonRecord = Record<string, unknown>;
type CustomerOrderDetailPageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ request?: string; request_error?: string; notification?: string }>;
};

type OrderItem = {
  order_item_id: string | null;
  product_name: string;
  quantity: number;
  unit_price_kobo: number;
  line_total_kobo: number;
  selected_options: JsonRecord;
};

type ShipmentEvent = {
  status: string;
  created_at: string;
};

type CustomerShipment = {
  id: string;
  vendor_name: string;
  tracking_number: string;
  carrier_tracking_number: string | null;
  tracking_url: string | null;
  delivery_method: string;
  delivery_partner_name: string | null;
  status: string;
  estimated_delivery_date: string | null;
  created_at: string;
  delivered_at: string | null;
  events: ShipmentEvent[];
};

type CustomerOrder = {
  id: string;
  status: string;
  payment_status: string;
  subtotal_kobo: number;
  delivery_fee_kobo: number;
  total_kobo: number;
  currency: string;
  delivery_address: JsonRecord;
  created_at: string;
  items: OrderItem[];
  shipments: CustomerShipment[];
};

type CustomerOrderRequest = {
  id: string;
  request_type: "cancellation" | "return";
  status: string;
  reason: string;
  resolution_note: string | null;
  refund_amount_kobo: number;
  created_at: string;
  items: { order_item_id: string; product_name: string; quantity: number }[];
};

const currencyFormatter = new Intl.NumberFormat("en-NG", {
  style: "currency",
  currency: "NGN",
  maximumFractionDigits: 2,
});

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requiredString(record: JsonRecord, key: string) {
  const value = record[key];
  if (typeof value !== "string") throw new Error(`Invalid order tracking data: ${key}.`);
  return value;
}

function optionalString(record: JsonRecord, key: string) {
  const value = record[key];
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") throw new Error(`Invalid order tracking data: ${key}.`);
  return value;
}

function requiredNumber(record: JsonRecord, key: string) {
  const value = Number(record[key]);
  if (!Number.isSafeInteger(value) || value < 0) throw new Error(`Invalid order tracking data: ${key}.`);
  return value;
}

function parseOrder(value: unknown): CustomerOrder {
  if (!isRecord(value) || !isRecord(value.delivery_address) || !Array.isArray(value.items) || !Array.isArray(value.shipments)) {
    throw new Error("Invalid order tracking response.");
  }

  const items = value.items.map((item): OrderItem => {
    if (!isRecord(item) || !isRecord(item.selected_options)) throw new Error("Invalid order item response.");
    return {
      order_item_id: optionalString(item, "order_item_id"),
      product_name: requiredString(item, "product_name"),
      quantity: requiredNumber(item, "quantity"),
      unit_price_kobo: requiredNumber(item, "unit_price_kobo"),
      line_total_kobo: requiredNumber(item, "line_total_kobo"),
      selected_options: item.selected_options,
    };
  });

  const shipments = value.shipments.map((shipment): CustomerShipment => {
    if (!isRecord(shipment) || !Array.isArray(shipment.events)) throw new Error("Invalid shipment response.");
    const events = shipment.events.map((event): ShipmentEvent => {
      if (!isRecord(event)) throw new Error("Invalid shipment event response.");
      return {
        status: requiredString(event, "status"),
        created_at: requiredString(event, "created_at"),
      };
    });

    return {
      id: requiredString(shipment, "id"),
      vendor_name: requiredString(shipment, "vendor_name"),
      tracking_number: requiredString(shipment, "tracking_number"),
      carrier_tracking_number: optionalString(shipment, "carrier_tracking_number"),
      tracking_url: optionalString(shipment, "tracking_url"),
      delivery_method: requiredString(shipment, "delivery_method"),
      delivery_partner_name: optionalString(shipment, "delivery_partner_name"),
      status: requiredString(shipment, "status"),
      estimated_delivery_date: optionalString(shipment, "estimated_delivery_date"),
      created_at: requiredString(shipment, "created_at"),
      delivered_at: optionalString(shipment, "delivered_at"),
      events,
    };
  });

  return {
    id: requiredString(value, "id"),
    status: requiredString(value, "status"),
    payment_status: requiredString(value, "payment_status"),
    subtotal_kobo: requiredNumber(value, "subtotal_kobo"),
    delivery_fee_kobo: requiredNumber(value, "delivery_fee_kobo"),
    total_kobo: requiredNumber(value, "total_kobo"),
    currency: requiredString(value, "currency"),
    delivery_address: value.delivery_address,
    created_at: requiredString(value, "created_at"),
    items,
    shipments,
  };
}

function parseOrderRequests(value: unknown): CustomerOrderRequest[] {
  if (!Array.isArray(value)) throw new Error("Invalid order request response.");
  return value.map((request): CustomerOrderRequest => {
    if (!isRecord(request) || !Array.isArray(request.items)) throw new Error("Invalid order request response.");
    const items = request.items.map((item) => {
      if (!isRecord(item)) throw new Error("Invalid order request item response.");
      return {
        order_item_id: requiredString(item, "order_item_id"),
        product_name: requiredString(item, "product_name"),
        quantity: requiredNumber(item, "quantity"),
      };
    });
    const requestType = requiredString(request, "request_type");
    if (requestType !== "cancellation" && requestType !== "return") {
      throw new Error("Invalid order request type.");
    }
    return {
      id: requiredString(request, "id"),
      request_type: requestType,
      status: requiredString(request, "status"),
      reason: requiredString(request, "reason"),
      resolution_note: optionalString(request, "resolution_note"),
      refund_amount_kobo: requiredNumber(request, "refund_amount_kobo"),
      created_at: requiredString(request, "created_at"),
      items,
    };
  });
}

function formatStatus(status: string) {
  return status.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatShipmentStatus(status: string) {
  const labels: Record<string, string> = {
    awaiting_vendor: "Order received",
    ready_for_pickup: "Ready for pickup",
    assigned: "Courier assigned",
    picked_up: "Picked up",
    in_transit: "On the way",
    delivered: "Delivered",
    delivery_failed: "Delivery attempt failed",
    returned: "Returned",
  };
  return labels[status] ?? formatStatus(status);
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-NG", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

function addressLine(address: JsonRecord) {
  return [
    address.address_line_1,
    address.address_line_2,
    address.city,
    address.state,
    address.country,
  ].filter((part): part is string => typeof part === "string" && Boolean(part.trim())).join(", ");
}

function getRequestErrorMessage(error: string | undefined) {
  switch (error) {
    case "invalid":
    case "select-items":
      return "Select at least one valid item and quantity, and provide a reason.";
    case "forbidden":
      return "Sign in with a verified shopper account to request a cancellation or return.";
    case "order-unavailable":
      return "This order is not available in your account.";
    case "not-eligible":
      return "This order is no longer eligible for that request. Refresh the page to see its latest status.";
    case "save-failed":
      return "We could not submit your request. Please try again.";
    default:
      return null;
  }
}

export default function CustomerOrderDetailPage(props: CustomerOrderDetailPageProps) {
  return (
    <Suspense fallback={<main className="customer-order-detail"><p role="status">Loading order details…</p></main>}>
      <CustomerOrderDetailContent {...props} />
    </Suspense>
  );
}

async function CustomerOrderDetailContent({ params, searchParams }: CustomerOrderDetailPageProps) {
  await connection();
  const [{ id }, paramsResult] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) notFound();

  const { supabase } = await getCustomerAccount();
  const [{ data, error }, requestResult] = await Promise.all([
    supabase.rpc("get_customer_order_tracking", { p_order_id: id }),
    supabase.rpc("get_customer_order_requests", { p_order_id: id }),
  ]);
  if (error) {
    if (error.code === "P0002") notFound();
    console.error("Unable to load customer order tracking.", error);
    throw new Error("Order details are temporarily unavailable.");
  }
  if (!data) notFound();
  const requestFeaturesAvailable = !requestResult.error;
  if (requestResult.error && !["PGRST202", "PGRST205", "42P01"].includes(requestResult.error.code)) {
    console.error("Unable to load customer order requests.", requestResult.error);
    throw new Error("Order request details are temporarily unavailable.");
  }
  if (requestResult.error) console.error("Customer order request migration is not available.", requestResult.error);

  const order = parseOrder(data);
  const requests = requestFeaturesAvailable ? parseOrderRequests(requestResult.data) : [];
  const address = order.delivery_address;
  const cancellationRequested = requests.some((request) => (
    request.request_type === "cancellation" && request.status !== "rejected"
  ));
  const cancellationAvailable = order.payment_status === "paid"
    && ["paid", "processing"].includes(order.status)
    && !cancellationRequested
    && !order.shipments.some((shipment) => ["picked_up", "in_transit", "delivered", "returned"].includes(shipment.status));
  const lastDeliveredAt = order.shipments
    .map((shipment) => shipment.delivered_at)
    .filter((value): value is string => value !== null)
    .map((value) => new Date(value).getTime())
    .reduce<number | null>((latest, value) => (latest === null || value > latest ? value : latest), null);
  const returnAvailable = ["paid", "partially_refunded"].includes(order.payment_status)
    && order.status === "delivered"
    && lastDeliveredAt !== null
    // `connection()` above makes this an intentional request-time eligibility check.
    // eslint-disable-next-line react-hooks/purity
    && Date.now() <= lastDeliveredAt + 7 * 24 * 60 * 60 * 1000;
  const returnQuantities = new Map<string, number>();
  for (const request of requests) {
    if (request.request_type !== "return" || request.status === "rejected") continue;
    for (const item of request.items) {
      returnQuantities.set(item.order_item_id, (returnQuantities.get(item.order_item_id) ?? 0) + item.quantity);
    }
  }
  const returnItemsAvailable = order.items.some(
    (item) => item.order_item_id !== null
      && item.quantity > (returnQuantities.get(item.order_item_id) ?? 0),
  );
  const cancellationAction = submitCustomerOrderRequest.bind(null, order.id);
  const returnAction = submitCustomerOrderRequest.bind(null, order.id);

  return (
    <main className="customer-order-detail">
      <Link className="customer-order-back" href="/dashboard/account/orders">← Back to my orders</Link>
      <header className="customer-order-heading">
        <div>
          <span className="account-page-eyebrow">ORDER DETAILS</span>
          <h1>Order #{order.id.slice(0, 8).toUpperCase()}</h1>
          <p>Placed {formatDate(order.created_at)}</p>
        </div>
        <span className={`overview-order-status status-${order.status}`}>{formatStatus(order.status)}</span>
      </header>

      <section className="account-panel customer-order-panel" aria-labelledby="customer-order-items">
        <div className="account-panel-heading">
          <h2 id="customer-order-items">Items</h2>
          <span>Payment: {formatStatus(order.payment_status)}</span>
        </div>
        <div className="customer-order-items">
          {order.items.map((item, index) => {
            const options = Object.entries(item.selected_options)
              .filter((entry): entry is [string, string] => typeof entry[1] === "string")
              .map(([key, value]) => `${formatStatus(key)}: ${value}`);
            return (
              <article className="customer-order-item" key={`${item.product_name}:${index}`}>
                <div>
                  <strong>{item.product_name}</strong>
                  {options.length ? <small>{options.join(" · ")}</small> : null}
                  <small>{currencyFormatter.format(item.unit_price_kobo / 100)} × {item.quantity}</small>
                </div>
                <strong>{currencyFormatter.format(item.line_total_kobo / 100)}</strong>
              </article>
            );
          })}
        </div>
        <dl className="customer-order-totals">
          <div><dt>Items subtotal</dt><dd>{currencyFormatter.format(order.subtotal_kobo / 100)}</dd></div>
          <div><dt>Delivery</dt><dd>{currencyFormatter.format(order.delivery_fee_kobo / 100)}</dd></div>
          <div className="customer-order-grand-total"><dt>Order total</dt><dd>{currencyFormatter.format(order.total_kobo / 100)}</dd></div>
        </dl>
      </section>

      <section className="account-panel customer-order-panel" aria-labelledby="customer-order-delivery">
        <div className="account-panel-heading">
          <h2 id="customer-order-delivery">Delivery address</h2>
        </div>
        <div className="customer-order-address">
          <strong>{typeof address.full_name === "string" ? address.full_name : "Recipient"}</strong>
          <span>{addressLine(address)}</span>
          {typeof address.phone === "string" ? <span>{address.phone}</span> : null}
        </div>
      </section>

      <section className="account-panel customer-order-panel" aria-labelledby="customer-order-tracking">
        <div className="account-panel-heading">
          <h2 id="customer-order-tracking">Delivery tracking</h2>
          <span>{order.shipments.length} {order.shipments.length === 1 ? "shipment" : "shipments"}</span>
        </div>
        {order.shipments.length ? (
          <div className="customer-shipment-list">
            {order.shipments.map((shipment) => (
              <article className="customer-shipment" key={shipment.id}>
                <div className="customer-shipment-heading">
                  <div>
                    <strong>{shipment.vendor_name}</strong>
                    <small>{shipment.delivery_partner_name ?? formatStatus(shipment.delivery_method)}</small>
                  </div>
                  <span className={`overview-order-status status-${shipment.status}`}>{formatShipmentStatus(shipment.status)}</span>
                </div>
                <dl className="customer-shipment-details">
                  <div><dt>SpaciMore reference</dt><dd>{shipment.tracking_number}</dd></div>
                  {shipment.carrier_tracking_number || shipment.tracking_url ? (
                    <div>
                      <dt>Carrier tracking</dt>
                      <dd>
                        {shipment.tracking_url
                          ? <a href={shipment.tracking_url} rel="noopener noreferrer" target="_blank">{shipment.carrier_tracking_number ?? "Track shipment"}</a>
                          : shipment.carrier_tracking_number}
                      </dd>
                    </div>
                  ) : null}
                  {shipment.estimated_delivery_date ? (
                    <div><dt>Estimated delivery</dt><dd>{new Intl.DateTimeFormat("en-NG", { dateStyle: "medium" }).format(new Date(`${shipment.estimated_delivery_date}T00:00:00`))}</dd></div>
                  ) : null}
                </dl>
                <ol className="customer-shipment-events">
                  {shipment.events.map((event, index) => (
                    <li key={`${event.status}:${event.created_at}:${index}`}>
                      <span className="customer-shipment-event-dot" />
                      <span><strong>{formatShipmentStatus(event.status)}</strong><small>{formatDate(event.created_at)}</small></span>
                    </li>
                  ))}
                </ol>
              </article>
            ))}
          </div>
        ) : (
          <p className="customer-order-pending">Your payment is confirmed. Operations will prepare your shipment and add tracking updates here.</p>
        )}
      </section>

      <section className="account-panel customer-order-panel" aria-labelledby="customer-order-requests">
        <div className="account-panel-heading">
          <h2 id="customer-order-requests">Cancellations and returns</h2>
          <span>Refunds are handled manually through your original payment method.</span>
        </div>
        {paramsResult.request === "submitted" ? (
          <p className="customer-order-notice" role="status">
            Your request was submitted. {paramsResult.notification === "pending"
              ? "The email update is queued and will be retried."
              : "We’ll email you when there is an update."}
          </p>
        ) : null}
        {getRequestErrorMessage(paramsResult.request_error) ? (
          <p className="customer-order-error" role="alert">{getRequestErrorMessage(paramsResult.request_error)}</p>
        ) : null}
        {!requestFeaturesAvailable ? (
          <p className="customer-order-error" role="status">Cancellation and return requests are temporarily unavailable while the order workflow is being updated.</p>
        ) : null}
        {requests.length ? (
          <div className="customer-request-list">
            {requests.map((request) => (
              <article className="customer-request" key={request.id}>
                <div className="customer-request-heading">
                  <strong>{formatStatus(request.request_type)} request</strong>
                  <span className={`overview-order-status status-${request.status}`}>{formatStatus(request.status)}</span>
                </div>
                <p>{request.reason}</p>
                {request.items.length ? (
                  <ul>{request.items.map((item) => <li key={item.order_item_id}>{item.product_name} × {item.quantity}</li>)}</ul>
                ) : null}
                <small>Submitted {formatDate(request.created_at)} · Refund amount {currencyFormatter.format(request.refund_amount_kobo / 100)}</small>
                {request.resolution_note ? <p className="customer-request-note">{request.resolution_note}</p> : null}
              </article>
            ))}
          </div>
        ) : <p className="customer-order-pending">No cancellation or return requests have been made for this order.</p>}

        {requestFeaturesAvailable && cancellationAvailable ? (
          <form action={cancellationAction} className="customer-order-request-form">
            <input name="request_type" type="hidden" value="cancellation" />
            <h3>Request cancellation</h3>
            <p>Cancellation requests are available until a shipment has been dispatched. Approved cancellations are refunded in full, including the original delivery fee.</p>
            <label>
              Reason
              <textarea maxLength={1000} name="reason" required rows={3} />
            </label>
            <button type="submit">Submit cancellation request</button>
          </form>
        ) : null}

        {requestFeaturesAvailable && returnAvailable && returnItemsAvailable ? (
          <form action={returnAction} className="customer-order-request-form">
            <input name="request_type" type="hidden" value="return" />
            <h3>Request a return</h3>
            <p>Request a return within 7 days of delivery for unused items. Tell us if an item is wrong or damaged. Original delivery fees are not refunded.</p>
            <fieldset>
              <legend>Select items and quantities</legend>
              {order.items.map((item) => {
                const itemId = item.order_item_id;
                if (!itemId) return null;
                const alreadyRequested = returnQuantities.get(itemId) ?? 0;
                const availableQuantity = Math.max(0, item.quantity - alreadyRequested);
                if (!availableQuantity) return null;
                return (
                  <label className="customer-return-item" key={itemId}>
                    <span>
                      <input name="return_item_id" type="checkbox" value={itemId} />
                      {item.product_name} (up to {availableQuantity})
                    </span>
                    <input
                      aria-label={`Quantity to return for ${item.product_name}`}
                      defaultValue={availableQuantity}
                      max={availableQuantity}
                      min="1"
                      name={`return_quantity_${itemId}`}
                      type="number"
                    />
                  </label>
                );
              })}
            </fieldset>
            <label>
              Reason
              <textarea maxLength={1000} name="reason" required rows={3} />
            </label>
            <button type="submit">Submit return request</button>
          </form>
        ) : null}
      </section>
    </main>
  );
}
