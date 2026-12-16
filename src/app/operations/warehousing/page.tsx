import Link from "next/link";
import { requireOperationsPermission } from "@/lib/operations-access";
import {
  allocateMerchantInboundItem,
  confirmMerchantInboundCharge,
  createMerchantStockTransfer,
  receiveMerchantInbound,
  receiveMerchantStockTransfer,
  updateInboundProcessingPricing,
  updateMerchantFulfilment,
  updateMerchantInboundItem,
} from "./actions";
import "../shipments/shipments.css";

export const instant = false;

type JsonRow = Record<string, unknown>;

function rows(value: unknown): JsonRow[] {
  return Array.isArray(value) ? value.filter((row): row is JsonRow => typeof row === "object" && row !== null) : [];
}

export default async function MerchantWarehousingOperationsPage() {
  const supabase = await requireOperationsPermission("warehousing.read");
  const { data, error } = await supabase.rpc("admin_list_merchant_warehousing");
  if (error) throw error;
  const record = typeof data === "object" && data !== null ? data as Record<string, unknown> : {};
  const merchants = rows(record.merchants);
  const hubs = rows(record.hubs);
  const inbound = rows(record.inbound);
  const fulfilment = rows(record.fulfilment);
  const transfers = rows(record.transfers);

  return (
    <main className="operations-shipments">
      <header className="operations-heading">
        <div><span>MARKETPLACE OPERATIONS</span><h1>Merchant Warehousing</h1><p>Review merchant tiers, inbound stock, fulfilment and hub transfers.</p></div>
        <Link href="/operations/shipments">Back to fulfilment</Link>
      </header>
      <section className="operations-panel">
        <h2>Merchants by operational tier</h2>
        {merchants.length ? (
          <ul className="operations-order-list">
            {merchants.map((row) => <li key={String(row.vendor_id)}><strong>{String(row.plan_key)}</strong><span>{String(row.status)}</span></li>)}
          </ul>
        ) : <p className="operations-empty">No active merchant subscriptions.</p>}
      </section>
      <section className="operations-panel">
        <h2>Warehouse hubs</h2>
        {hubs.length ? (
          <ul className="operations-order-list">
            {hubs.map((row) => <li key={String(row.id)}><strong>{String(row.name)}</strong><span>{String(row.code)}</span></li>)}
          </ul>
        ) : <p className="operations-empty">No configured warehouse hubs.</p>}
      </section>
      <section className="operations-panel">
        <h2>Operational controls</h2>
        <div className="operations-warehouse-controls">
          <form action={receiveMerchantInbound}>
            <strong>Receive inbound shipment</strong>
            <input name="inboundId" placeholder="Inbound shipment UUID" required />
            <input name="verifiedWeight" placeholder="Verified weight (kg)" step="0.001" type="number" min="0" required />
            <button type="submit">Receive &amp; start QC</button>
          </form>
          <form action={updateMerchantInboundItem}>
            <strong>Record QC / barcode</strong>
            <input name="itemId" placeholder="Inbound item UUID" required />
            <input name="received" placeholder="Received" type="number" min="0" required />
            <input name="accepted" placeholder="Accepted" type="number" min="0" required />
            <input name="rejected" placeholder="Rejected" type="number" min="0" required />
            <input name="damaged" placeholder="Damaged" type="number" min="0" required />
            <input name="barcode" placeholder="Barcode / SKU label" />
            <textarea name="notes" placeholder="QC notes" />
            <button type="submit">Save QC</button>
          </form>
          <form action={allocateMerchantInboundItem}>
            <strong>Allocate accepted stock</strong>
            <input name="itemId" placeholder="Inbound item UUID" required />
            <input name="hubId" placeholder="Destination hub UUID" required />
            <button type="submit">Allocate inventory</button>
          </form>
          <form action={confirmMerchantInboundCharge}>
            <strong>Confirm inbound charge</strong>
            <input name="inboundId" placeholder="Inbound shipment UUID" required />
            <button type="submit">Confirm calculated charge</button>
          </form>
          <form action={updateMerchantFulfilment}>
            <strong>Update fulfilment status</strong>
            <input name="jobId" placeholder="Fulfilment job UUID" required />
            <select name="status" defaultValue="picking">
              <option value="picking">Picking</option>
              <option value="packed">Packed</option>
              <option value="ready_for_dispatch">Ready for dispatch</option>
              <option value="dispatched">Dispatched</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>
            <input name="description" placeholder="Processing note" />
            <button type="submit">Update status</button>
          </form>
          <form action={createMerchantStockTransfer}>
            <strong>Create stock transfer</strong>
            <input name="vendorId" placeholder="Merchant vendor UUID" required />
            <input name="sourceHubId" placeholder="Source hub UUID" required />
            <input name="destinationHubId" placeholder="Destination hub UUID" required />
            <textarea name="items" placeholder={'[{\"inventory_id\":\"...\",\"quantity\":10}]'} required />
            <button type="submit">Dispatch transfer</button>
          </form>
          <form action={receiveMerchantStockTransfer}>
            <strong>Receive stock transfer</strong>
            <input name="transferId" placeholder="Stock transfer UUID" required />
            <button type="submit">Confirm receiving</button>
          </form>
          <form action={updateInboundProcessingPricing}>
            <strong>Inbound processing rate</strong>
            <input name="rateNaira" placeholder="NGN per kg (e.g. 1980)" type="text" required />
            <button type="submit">Confirm rate</button>
          </form>
        </div>
      </section>
      <section className="operations-panel">
        <h2>Inbound shipments</h2>
        {inbound.length ? (
          <ul className="operations-shipment-list">
            {inbound.map((row) => <li key={String(row.id)}><strong>{String(row.reference_number)}</strong><span>{String(row.status)}</span><small>Declared: {String(row.declared_weight_kg ?? "—")} kg · Verified: {String(row.verified_weight_kg ?? "Pending")}</small></li>)}
          </ul>
        ) : <p className="operations-empty">No inbound shipments.</p>}
      </section>
      <section className="operations-panel">
        <h2>Fulfilment jobs</h2>
        {fulfilment.length ? (
          <ul className="operations-shipment-list">
            {fulfilment.map((row) => <li key={String(row.id)}><strong>Order #{String(row.order_id).slice(0, 8).toUpperCase()}</strong><span>{String(row.status).replaceAll("_", " ")}</span></li>)}
          </ul>
        ) : <p className="operations-empty">No fulfilment jobs.</p>}
      </section>
      <section className="operations-panel">
        <h2>Stock transfers</h2>
        {transfers.length ? (
          <ul className="operations-shipment-list">
            {transfers.map((row) => <li key={String(row.id)}><strong>{String(row.reference_number)}</strong><span>{String(row.status)}</span></li>)}
          </ul>
        ) : <p className="operations-empty">No stock transfers.</p>}
      </section>
    </main>
  );
}
