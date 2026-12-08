import Link from "next/link";
import { notFound } from "next/navigation";
import { createOrderShipments } from "../../actions";
import { formatAddress, formatNaira, formatStatus, parseShipmentPlan } from "../../data";
import { requireOperationsPermission } from "@/lib/operations-access";
import "../../shipments.css";

export const instant = false;

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function ShipmentPlanPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!uuidPattern.test(id)) notFound();

  const supabase = await requireOperationsPermission("shipments.manage");
  const { data, error } = await supabase.rpc("admin_get_order_shipment_plan", { p_order_id: id });
  if (error) {
    if (error.code === "P0002") notFound();
    console.error("Unable to load the order shipment plan.", error);
    throw new Error("The shipment plan is temporarily unavailable.");
  }

  const plan = parseShipmentPlan(data);
  const action = createOrderShipments.bind(null, id);

  return (
    <main className="operations-shipments">
      <Link className="operations-back" href="/operations/shipments">← Back to fulfillment</Link>
      <header className="operations-heading">
        <div>
          <span>SHIPMENT PLANNING</span>
          <h1>Order #{plan.order.id.slice(0, 8).toUpperCase()}</h1>
          <p>Payment: {formatStatus(plan.order.payment_status)} · Order: {formatStatus(plan.order.status)}</p>
        </div>
      </header>

      <section className="operations-panel">
        <div className="operations-panel-heading">
          <div>
            <h2>Order summary</h2>
            <p>Delivery is charged once per customer order; shipment costs below are operational costs.</p>
          </div>
        </div>
        <dl className="operations-order-details">
          <div><dt>Items</dt><dd>{formatNaira(plan.order.subtotal_kobo)}</dd></div>
          <div><dt>Customer delivery fee</dt><dd>{formatNaira(plan.order.delivery_fee_kobo)}</dd></div>
          <div><dt>Paid total</dt><dd>{formatNaira(plan.order.total_kobo)}</dd></div>
          <div><dt>Deliver to</dt><dd>{formatAddress(plan.order.delivery_address)}</dd></div>
        </dl>
      </section>

      <section className="operations-panel" aria-labelledby="seller-shipments">
        <div className="operations-panel-heading">
          <div>
            <h2 id="seller-shipments">Seller shipments</h2>
            <p>Create one shipment per seller. You can update tracking and status after creation.</p>
          </div>
        </div>
        {plan.order.can_create ? (
          <form action={action} className="operations-plan-form">
            {plan.vendors.map((vendor) => (
              <fieldset className="operations-vendor-plan" key={vendor.vendor_id}>
                <legend>{vendor.vendor_name}</legend>
                <ul>
                  {vendor.items.map((item, index) => (
                    <li key={`${item.product_name}:${index}`}>{item.product_name} × {item.quantity}</li>
                  ))}
                </ul>
                <div className="operations-plan-fields">
                  <label>
                    Delivery method
                    <select defaultValue="spacimore" name={`delivery_method_${vendor.vendor_id}`}>
                      <option value="spacimore">SpaciMore delivery</option>
                      <option value="vendor">Seller delivery</option>
                      <option disabled={!plan.delivery_partners.length} value="third_party">Third-party courier</option>
                    </select>
                  </label>
                  <label>
                    Carrier cost (₦)
                    <input defaultValue="0" min="0" name={`delivery_fee_naira_${vendor.vendor_id}`} step="0.01" type="number" />
                  </label>
                  <label>
                    Delivery partner
                    <select defaultValue="" name={`delivery_partner_id_${vendor.vendor_id}`}>
                      <option value="">Select a partner</option>
                      {plan.delivery_partners.map((partner) => (
                        <option key={partner.id} value={partner.id}>{partner.company_name}</option>
                      ))}
                    </select>
                  </label>
                </div>
              </fieldset>
            ))}
            {plan.order.stock_conflict ? (
              <p className="operations-error" role="alert">This order has a stock conflict and must be reviewed before fulfillment.</p>
            ) : null}
            <button className="operations-primary-button" disabled={!plan.order.can_create || plan.order.stock_conflict} type="submit">
              Create shipments
            </button>
          </form>
        ) : (
          <p className="operations-empty">This order is not eligible for new shipment planning.</p>
        )}
      </section>
    </main>
  );
}
