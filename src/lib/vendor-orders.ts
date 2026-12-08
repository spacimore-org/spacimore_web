import type { createClient } from "@/lib/supabase/server";

export type VendorOrderRow = {
  order_id: string;
  order_status: string;
  payment_status: string;
  created_at: string;
  currency: string;
  item_id: string;
  product_id: string | null;
  product_name: string;
  unit_price_kobo: number;
  quantity: number;
  line_total_kobo: number;
  vendor_subtotal_kobo: number;
  selected_options: { color?: string; size?: string };
};

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export async function getVendorOrders(supabase: SupabaseServerClient, orderId: string | null = null) {
  const { data, error } = await supabase.rpc("get_vendor_orders", { p_order_id: orderId });
  return { rows: (data ?? []) as VendorOrderRow[], error };
}

export type VendorOrderSummary = {
  id: string;
  status: string;
  paymentStatus: string;
  createdAt: string;
  vendorSubtotalKobo: number;
  itemCount: number;
  products: string[];
};

export function summarizeVendorOrders(rows: VendorOrderRow[], limit = Number.POSITIVE_INFINITY) {
  const orders = new Map<string, VendorOrderSummary>();
  for (const row of rows) {
    let order = orders.get(row.order_id);
    if (!order) {
      order = {
        id: row.order_id,
        status: row.order_status,
        paymentStatus: row.payment_status,
        createdAt: row.created_at,
        vendorSubtotalKobo: 0,
        itemCount: 0,
        products: [],
      };
      orders.set(row.order_id, order);
    }
    order.vendorSubtotalKobo += Number(row.vendor_subtotal_kobo);
    order.itemCount += 1;
    order.products.push(`${row.product_name} × ${row.quantity}`);
  }
  return [...orders.values()].slice(0, limit);
}
