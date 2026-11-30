import type { MarketplaceProduct } from "@/lib/marketplace-products";

export type LiveProductRow = {
  id: string;
  name: string;
  price_kobo: number | string;
  categories: { name: string } | { name: string }[] | null;
  product_images: { storage_path: string; position: number }[] | null;
};

const fallbackCategory = "Other";

export function toMarketplaceProduct(
  row: LiveProductRow,
  imageUrl: (storagePath: string) => string,
): MarketplaceProduct {
  const category = Array.isArray(row.categories) ? row.categories[0] : row.categories;
  const firstImage = [...(row.product_images ?? [])].sort((a, b) => a.position - b.position)[0];
  const price = Number(row.price_kobo) / 100;

  return {
    id: row.id,
    name: row.name,
    category: category?.name ?? fallbackCategory,
    price,
    previousPrice: price,
    rating: "",
    image: firstImage ? imageUrl(firstImage.storage_path) : "/market.png",
    live: true,
  };
}
