import { createClient } from "@/lib/supabase/server";
import { toMarketplaceProduct, type LiveProductRow } from "@/lib/live-products";
import type { MarketplaceProduct } from "@/lib/marketplace-products";

// Row-level security only returns live products from approved vendors.
export async function getLiveProducts(): Promise<MarketplaceProduct[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("products")
    .select("id, name, price_kobo, categories!products_category_id_fkey(name), product_images(storage_path, position)")
    .eq("status", "live")
    .gt("stock_quantity", 0)
    .order("created_at", { ascending: false })
    .limit(24);

  if (error || !data) {
    if (error) console.error("Unable to load live products.", error);
    return [];
  }

  const imageUrl = (path: string) => supabase.storage.from("product-images").getPublicUrl(path).data.publicUrl;
  return (data as LiveProductRow[]).map((row) => toMarketplaceProduct(row, imageUrl));
}
