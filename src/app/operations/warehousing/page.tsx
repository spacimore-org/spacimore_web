import Link from "next/link";
import { requireOperationsPermission } from "@/lib/operations-access";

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
