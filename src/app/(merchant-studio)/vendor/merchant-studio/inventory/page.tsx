import { getMerchantInventory } from "@/lib/merchant-warehousing";
import { MerchantStudioPageHeading } from "@/components/merchant-studio-page-heading";

export const instant = false;

export default async function MerchantInventoryPage() {
  const { inventory, hubs } = await getMerchantInventory();
  const hubNames = new Map(hubs.map((hub) => [hub.id, hub.name]));
  return (
    <main className="merchant-studio-page">
      <MerchantStudioPageHeading
        description="Available and reserved quantities in your subscribed storage."
        label="MY INVENTORY"
        title="Stored stock"
      />
      <section className="warehouse-panel">
        {inventory.length ? (
          <div className="warehouse-table" role="table" aria-label="Merchant inventory">
            <div role="row" className="warehouse-table-row warehouse-table-head">
              <strong>SKU</strong><strong>Barcode</strong><strong>Location</strong><strong>Available</strong><strong>Reserved</strong>
            </div>
            {inventory.map((row) => (
              <div role="row" className="warehouse-table-row" key={row.id}>
                <span>{row.sku}</span>
                <span>{row.barcode || "Pending"}</span>
                <span>{row.hub_id ? hubNames.get(row.hub_id) || "Unallocated" : "Central stock"}</span>
                <strong>{row.quantity - row.reserved_quantity}</strong>
                <span>{row.reserved_quantity}</span>
              </div>
            ))}
          </div>
        ) : <p className="warehouse-empty">Order Package in progress</p>}
      </section>
    </main>
  );
}
