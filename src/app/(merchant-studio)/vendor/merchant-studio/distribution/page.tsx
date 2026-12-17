import { getMerchantWarehousingAccess } from "@/lib/merchant-warehousing";
import { MerchantStudioPageHeading } from "@/components/merchant-studio-page-heading";

export const instant = false;

export default async function MerchantDistributionPage() {
  const { vendor, supabase } = await getMerchantWarehousingAccess("fullOrPremium");
  const [{ data: inventory, error: inventoryError }, { data: hubs, error: hubsError }, { data: transfers, error: transfersError }] = await Promise.all([
    supabase.from("merchant_warehouse_inventory").select("sku, quantity, reserved_quantity, hub_id").eq("vendor_id", vendor.userId),
    supabase.from("warehouse_hubs").select("id, code, name").eq("is_active", true),
    supabase.from("merchant_stock_transfers").select("id, reference_number, status, source_hub_id, destination_hub_id, created_at").eq("vendor_id", vendor.userId).order("created_at", { ascending: false }),
  ]);
  if (inventoryError) throw inventoryError;
  if (hubsError) throw hubsError;
  if (transfersError) throw transfersError;
  const hubNames = new Map(hubs?.map((hub) => [hub.id, hub.name]) ?? []);
  return (
    <main className="merchant-studio-page">
      <MerchantStudioPageHeading
        description="Visibility into stock location and transfer progress for your full or premium tier."
        label="HUB DISTRIBUTION"
        title="Multi-hub inventory"
      />
      <section className="warehouse-panel">
        <h2>Inventory by hub</h2>
        {inventory?.length ? (
          <div className="warehouse-table" role="table" aria-label="Inventory by hub">
            <div role="row" className="warehouse-table-row warehouse-table-head"><strong>SKU</strong><strong>Hub</strong><strong>Available</strong><strong>Reserved</strong></div>
            {inventory.map((row, index) => (
              <div role="row" className="warehouse-table-row" key={`${row.sku}-${row.hub_id}-${index}`}>
                <strong>{row.sku}</strong><span>{row.hub_id ? hubNames.get(row.hub_id) || "Unknown hub" : "Central stock"}</span>
                <span>{row.quantity - row.reserved_quantity}</span><span>{row.reserved_quantity}</span>
              </div>
            ))}
          </div>
        ) : <p className="warehouse-empty">No hub allocations are registered.</p>}
      </section>
      <section className="warehouse-panel">
        <h2>Stock transfers</h2>
        {transfers?.length ? (
          <div className="warehouse-table" role="table" aria-label="Stock transfers">
            <div role="row" className="warehouse-table-row warehouse-table-head"><strong>Reference</strong><strong>From</strong><strong>To</strong><strong>Status</strong></div>
            {transfers.map((transfer) => (
              <div role="row" className="warehouse-table-row" key={transfer.id}>
                <strong>{transfer.reference_number}</strong>
                <span>{hubNames.get(transfer.source_hub_id) || "Unknown"}</span>
                <span>{hubNames.get(transfer.destination_hub_id) || "Unknown"}</span>
                <span>{transfer.status.replaceAll("_", " ")}</span>
              </div>
            ))}
          </div>
        ) : <p className="warehouse-empty">No stock transfers have been recorded.</p>}
      </section>
    </main>
  );
}
