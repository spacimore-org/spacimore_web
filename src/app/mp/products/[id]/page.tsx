import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ProductDetail } from "@/components/product-detail";
import "../../../marketplace.css";

export const instant = false;

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!uuidPattern.test(id)) notFound();

  const supabase = await createClient();
  const { data: product, error } = await supabase
    .from("products")
    .select("id, name, description, price_kobo, stock_quantity, color_options, size_options, categories(name), product_images(storage_path, position)")
    .eq("id", id)
    .eq("status", "live")
    .gt("stock_quantity", 0)
    .maybeSingle();

  if (error) throw error;
  if (!product) notFound();

  const images = [...(product.product_images ?? [])]
    .sort((a, b) => a.position - b.position)
    .map((image) => supabase.storage.from("product-images").getPublicUrl(image.storage_path).data.publicUrl);
  const category = Array.isArray(product.categories) ? product.categories[0] : product.categories;

  return (
    <ProductDetail
      key={product.id}
      product={{
        id: product.id,
        name: product.name,
        description: product.description,
        priceKobo: Number(product.price_kobo),
        stock: product.stock_quantity,
        category: category?.name ?? "Other",
        images,
        colorOptions: product.color_options,
        sizeOptions: product.size_options,
      }}
    />
  );
}
