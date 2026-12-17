import { getMerchantWarehousingAccess } from "@/lib/merchant-warehousing";
import { MerchantStudioPageHeading } from "@/components/merchant-studio-page-heading";

export const instant = false;

export default async function MerchantActivityPage() {
  const { vendor, supabase } = await getMerchantWarehousingAccess();
  const { data: movements, error } = await supabase
    .from("merchant_stock_movements")
    .select("id, sku, movement_type, quantity_delta, notes, created_at")
    .eq("vendor_id", vendor.userId)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw error;
  return (
    <main className="merchant-studio-page">
      <MerchantStudioPageHeading
        description="Auditable stock movements and operational records."
        label="ACTIVITY HISTORY"
        title="Warehouse activity"
      />
      <section className="warehouse-panel">
        {movements?.length ? (
          <div className="warehouse-table" role="table" aria-label="Stock activity">
            <div role="row" className="warehouse-table-row warehouse-table-head"><strong>When</strong><strong>SKU</strong><strong>Activity</strong><strong>Quantity</strong><strong>Details</strong></div>
            {movements.map((movement) => (
              <div role="row" className="warehouse-table-row" key={movement.id}>
                <span>{new Date(movement.created_at).toLocaleString("en-NG")}</span>
                <strong>{movement.sku}</strong>
                <span>{movement.movement_type.replaceAll("_", " ")}</span>
                <strong>{movement.quantity_delta > 0 ? "+" : ""}{movement.quantity_delta}</strong>
                <span>{movement.notes || "—"}</span>
              </div>
            ))}
          </div>
        ) : <p className="warehouse-empty">No warehouse activity has been recorded.</p>}
      </section>
    </main>
  );
}
