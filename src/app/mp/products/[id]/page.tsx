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
    .select("id, vendor_id, name, description, brand, product_condition, price_kobo, compare_at_price_kobo, stock_quantity, color_options, size_options, option_groups, attributes, categories!products_category_id_fkey(name), product_images(storage_path, position), product_variants(id, option_values, price_kobo, stock_quantity)")
    .eq("id", id)
    .eq("status", "live")
    .gt("stock_quantity", 0)
    .maybeSingle();

  if (error) throw error;
  if (!product) notFound();

  const { data: sellerProfiles, error: sellerError } = await supabase.rpc("get_public_seller_profile", {
    p_user_id: product.vendor_id,
    p_username: null,
    p_store_slug: null,
  });
  if (sellerError) throw sellerError;
  const sellerProfile = sellerProfiles?.[0];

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
        brand: product.brand ?? undefined,
        condition: product.product_condition,
        priceKobo: Number(product.price_kobo),
        compareAtPriceKobo: product.compare_at_price_kobo === null ? null : Number(product.compare_at_price_kobo),
        stock: product.stock_quantity,
        category: category?.name ?? "Other",
        images,
        colorOptions: product.color_options,
        sizeOptions: product.size_options,
        optionGroups: product.option_groups,
        attributes: product.attributes,
        variants: (product.product_variants ?? []).map((variant) => ({
          id: variant.id,
          options: variant.option_values,
          priceKobo: Number(variant.price_kobo),
          stockQuantity: variant.stock_quantity,
        })),
        seller: sellerProfile ? {
          name: sellerProfile.display_name,
          href: `/seller/${sellerProfile.store_slug}`,
          category: sellerProfile.store_category,
        } : undefined,
      }}
    />
  );
}
