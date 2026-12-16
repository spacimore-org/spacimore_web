import { getMerchantWarehousingAccess } from "@/lib/merchant-warehousing";

export const instant = false;

export default async function MerchantFulfilmentPage() {
  const { vendor, supabase } = await getMerchantWarehousingAccess();
  const { data: jobs, error } = await supabase
    .from("merchant_fulfilment_jobs")
    .select("id, order_id, status, created_at, picking_started_at, packed_at, ready_at, dispatched_at, completed_at")
    .eq("vendor_id", vendor.userId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (
    <main className="merchant-studio-page">
      <section className="merchant-studio-page-heading">
        <span>FULFILMENT ORDERS</span>
        <h1>Warehouse processing</h1>
        <p>Track picking, packing and dispatch progress for merchant orders.</p>
      </section>
      <section className="warehouse-panel">
        {jobs?.length ? (
          <div className="warehouse-table" role="table" aria-label="Fulfilment jobs">
            <div role="row" className="warehouse-table-row warehouse-table-head">
              <strong>Order</strong><strong>Status</strong><strong>Queued</strong><strong>Ready</strong><strong>Completed</strong>
            </div>
            {jobs.map((job) => (
              <div role="row" className="warehouse-table-row" key={job.id}>
                <strong>#{job.order_id.slice(0, 8).toUpperCase()}</strong>
                <span>{job.status.replaceAll("_", " ")}</span>
                <span>{new Date(job.created_at).toLocaleString("en-NG")}</span>
                <span>{job.ready_at ? new Date(job.ready_at).toLocaleString("en-NG") : "Pending"}</span>
                <span>{job.completed_at ? new Date(job.completed_at).toLocaleString("en-NG") : "Pending"}</span>
              </div>
            ))}
          </div>
        ) : <p className="warehouse-empty">No warehouse fulfilment jobs are registered.</p>}
      </section>
    </main>
  );
}
