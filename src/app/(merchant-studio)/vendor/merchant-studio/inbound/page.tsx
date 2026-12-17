import { InboundShipmentForm } from "@/components/inbound-shipment-form";
import { MerchantStudioPageHeading } from "@/components/merchant-studio-page-heading";
import { getMerchantWarehousingAccess } from "@/lib/merchant-warehousing";

export const instant = false;

export default async function MerchantInboundPage() {
  const { vendor, supabase } = await getMerchantWarehousingAccess("premium");
  const [{ data: shipments, error: shipmentsError }, { data: processingPricing, error: pricingError }] = await Promise.all([
    supabase
      .from("merchant_inbound_shipments")
      .select("id, reference_number, status, declared_weight_kg, verified_weight_kg, created_at")
      .eq("vendor_id", vendor.userId)
      .order("created_at", { ascending: false }),
    supabase
      .from("merchant_operational_pricing")
      .select("amount_kobo, confirmed")
      .eq("setting_key", "premium_inbound_processing_per_kg_kobo")
      .maybeSingle(),
  ]);
  if (shipmentsError) throw shipmentsError;
  if (pricingError) throw pricingError;

  const rate = processingPricing?.confirmed ? Number(processingPricing.amount_kobo) : null;
  return (
    <main className="merchant-studio-page">
      <MerchantStudioPageHeading
        description="Submit bulk stock for warehouse receiving, QC, barcode registration and distribution."
        label="SFS PREMIUM MERCHANT"
        title="Inbound shipments"
      />
      <section className="warehouse-panel">
        <h2>Processing rate</h2>
        {rate === null ? (
          <p className="warehouse-empty">No confirmed inbound processing rate is available. No charge is calculated or added.</p>
        ) : (
          <p><strong>{new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(rate / 100)}</strong> per kg, billed using confirmed weight.</p>
        )}
        <InboundShipmentForm />
      </section>
      <section className="warehouse-panel">
        <h2>Shipment history</h2>
        {shipments?.length ? (
          <div className="warehouse-table" role="table" aria-label="Inbound shipment history">
            <div role="row" className="warehouse-table-row warehouse-table-head">
              <strong>Reference</strong><strong>Status</strong><strong>Declared kg</strong><strong>Verified kg</strong><strong>Submitted</strong>
            </div>
            {shipments.map((row) => (
              <div role="row" className="warehouse-table-row" key={row.id}>
                <strong>{row.reference_number}</strong>
                <span>{row.status.replaceAll("_", " ")}</span>
                <span>{row.declared_weight_kg ?? "—"}</span>
                <span>{row.verified_weight_kg ?? "Pending"}</span>
                <span>{new Date(row.created_at).toLocaleDateString("en-NG")}</span>
              </div>
            ))}
          </div>
        ) : <p className="warehouse-empty">No inbound shipment requests have been submitted.</p>}
      </section>
    </main>
  );
}
