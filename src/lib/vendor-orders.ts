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

export type VendorProductMetrics = {
  totalProducts: number;
  liveProducts: number;
  pendingProducts: number;
  rejectedProducts: number;
  totalStock: number;
  lowStockProducts: number;
  outOfStockProducts: number;
};

export type VendorDashboardSummary = {
  products: VendorProductMetrics;
  totalOrders: number;
  grossSalesKobo: number;
  recentOrders: VendorOrderSummary[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readNonNegativeInteger(value: unknown): number | null {
  const parsed = typeof value === "number"
    ? value
    : typeof value === "string" && value.trim()
      ? Number(value)
      : Number.NaN;
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
}

function parseVendorOrderSummary(value: unknown): VendorOrderSummary | null {
  if (!isRecord(value)) return null;
  const vendorSubtotalKobo = readNonNegativeInteger(value.vendorSubtotalKobo);
  const itemCount = readNonNegativeInteger(value.itemCount);
  if (
    typeof value.id !== "string"
    || typeof value.status !== "string"
    || typeof value.paymentStatus !== "string"
    || typeof value.createdAt !== "string"
    || vendorSubtotalKobo === null
    || itemCount === null
    || !Array.isArray(value.products)
    || !value.products.every((product) => typeof product === "string")
  ) return null;

  return {
    id: value.id,
    status: value.status,
    paymentStatus: value.paymentStatus,
    createdAt: value.createdAt,
    vendorSubtotalKobo,
    itemCount,
    products: value.products,
  };
}

function parseVendorDashboardSummary(value: unknown): VendorDashboardSummary | null {
  if (!isRecord(value) || !isRecord(value.products) || !Array.isArray(value.recentOrders)) return null;
  const totalProducts = readNonNegativeInteger(value.products.totalProducts);
  const liveProducts = readNonNegativeInteger(value.products.liveProducts);
  const pendingProducts = readNonNegativeInteger(value.products.pendingProducts);
  const rejectedProducts = readNonNegativeInteger(value.products.rejectedProducts);
  const totalStock = readNonNegativeInteger(value.products.totalStock);
  const lowStockProducts = readNonNegativeInteger(value.products.lowStockProducts);
  const outOfStockProducts = readNonNegativeInteger(value.products.outOfStockProducts);
  const totalOrders = readNonNegativeInteger(value.totalOrders);
  const grossSalesKobo = readNonNegativeInteger(value.grossSalesKobo);
  const parsedOrders = value.recentOrders.map(parseVendorOrderSummary);
  if (
    totalProducts === null
    || liveProducts === null
    || pendingProducts === null
    || rejectedProducts === null
    || totalStock === null
    || lowStockProducts === null
    || outOfStockProducts === null
    || totalOrders === null
    || grossSalesKobo === null
    || parsedOrders.some((order) => order === null)
  ) return null;

  return {
    products: {
      totalProducts,
      liveProducts,
      pendingProducts,
      rejectedProducts,
      totalStock,
      lowStockProducts,
      outOfStockProducts,
    },
    totalOrders,
    grossSalesKobo,
    recentOrders: parsedOrders.filter((order): order is VendorOrderSummary => order !== null),
  };
}

export async function getVendorDashboardSummary(supabase: SupabaseServerClient) {
  const { data, error } = await supabase.rpc("get_vendor_dashboard_summary");
  if (error) return { summary: null, error };
  const summary = parseVendorDashboardSummary(data);
  return summary
    ? { summary, error: null }
    : { summary: null, error: new Error("Vendor dashboard summary returned an invalid result.") };
}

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
