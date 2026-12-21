import { isAuthSessionMissingError } from "@supabase/supabase-js";
import { ArrowLeft } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { ProductEditForm } from "@/components/vendor-product-forms";
import type { ProductAttribute, ProductOptionGroup, ProductVariantInput } from "@/lib/vendor-products";
import { createClient } from "@/lib/supabase/server";
import "../../vendor-products.css";

export const instant = false;

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getDraftData(value: unknown): Record<string, string> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === "string"),
  );
}

export default async function EditVendorProductPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!uuidPattern.test(id)) notFound();

  await connection();
  const supabase = await createClient();
  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError && !isAuthSessionMissingError(authError)) throw authError;
  if (!auth.user) redirect("/login");
  if (auth.user.user_metadata.account_role !== "seller") redirect("/dashboard");
  if (auth.user.user_metadata.account_verified !== true || !auth.user.email_confirmed_at) {
    redirect("/verify-account");
  }

  const { data: profile, error: profileError } = await supabase
    .from("vendor_profiles")
    .select("verification_status")
    .eq("user_id", auth.user.id)
    .maybeSingle();
  if (profileError) throw profileError;
  if (profile?.verification_status !== "approved") redirect("/vendor/products/addproduct");

  const [
    { data: product, error: productError },
    { data: categories, error: categoriesError },
    { data: financials, error: financialsError },
  ] = await Promise.all([
    supabase
      .from("products")
      .select("id, name, description, brand, product_condition, price_kobo, compare_at_price_kobo, stock_quantity, low_stock_threshold, sku, barcode, color_options, size_options, option_groups, attributes, unit_weight_kg, unit_length_cm, unit_width_cm, unit_height_cm, category_id, subcategory_id, wizard_data, status, review_note, product_images(id, storage_path, position), product_variants(option_values, sku, price_kobo, stock_quantity, unit_weight_kg, unit_length_cm, unit_width_cm, unit_height_cm, is_active)")
      .eq("id", id)
      .eq("vendor_id", auth.user.id)
      .maybeSingle(),
    supabase.from("categories").select("id, name, parent_id, attribute_schema, is_active").order("name"),
    supabase.from("vendor_product_financials").select("cost_price_kobo").eq("product_id", id).maybeSingle(),
  ]);
  if (productError) throw productError;
  if (categoriesError) throw categoriesError;
  if (financialsError) throw financialsError;
  if (!product) notFound();

  const canEdit = product.status === "draft" || product.status === "rejected" || product.status === "live";
  const images = [...(product.product_images ?? [])]
    .sort((a, b) => a.position - b.position)
    .map(({ id: imageId, storage_path, position }) => ({
      id: imageId,
      url: supabase.storage.from("product-images").getPublicUrl(storage_path).data.publicUrl,
      position,
    }));

  return (
    <main className="vendor-products vendor-add-product vendor-edit-product">
      <header className="vendor-add-header">
        <Link aria-label="Back to products" className="vendor-add-back" href="/vendor/products/manage">
          <ArrowLeft aria-hidden="true" size={22} />
        </Link>
        <Image alt="MarketPlace: Shop, Sell, Grow" className="vendor-add-logo" height={110} priority src="/header.png" width={344} />
        <span aria-hidden="true" />
      </header>
      <h1>Edit Product</h1>
      <p className="vendor-add-subtitle">Update product details, pricing, stock, and images.</p>
      {canEdit ? (
        <>
          <p className="vendor-edit-notice">
            {product.status === "live"
              ? "Changes to a live product require admin approval. The listing will be hidden while the update is under review."
              : "Changes to a submitted product must be reviewed before it can appear in the marketplace."}
          </p>
          {product.status === "rejected" && product.review_note ? (
            <p className="vendor-product-error"><strong>Reason for rejection:</strong> {product.review_note}</p>
          ) : null}
          <ProductEditForm
            categories={(categories ?? [])
              .filter((category) =>
                category.is_active ||
                category.id === product.category_id ||
                category.id === product.subcategory_id,
              )
              .map(({ id: categoryId, name, parent_id, attribute_schema }) => ({
                id: categoryId,
                name,
                parentId: parent_id,
                attributeSchema: attribute_schema ?? [],
              }))}
            images={images}
            product={{
              id: product.id,
              name: product.name,
              description: product.description,
              brand: product.brand,
              condition: product.product_condition,
              priceKobo: Number(product.price_kobo),
              compareAtPriceKobo: product.compare_at_price_kobo === null ? null : Number(product.compare_at_price_kobo),
              costPriceKobo: financials?.cost_price_kobo === null || financials?.cost_price_kobo === undefined
                ? null
                : Number(financials.cost_price_kobo),
              stockQuantity: product.stock_quantity,
              lowStockThreshold: product.low_stock_threshold,
              sku: product.sku,
              barcode: product.barcode,
              subcategoryId: product.subcategory_id,
              colorOptions: product.color_options,
              sizeOptions: product.size_options,
              optionGroups: product.option_groups as ProductOptionGroup[],
              attributes: product.attributes as ProductAttribute[],
              variants: (product.product_variants ?? []).filter((variant) => variant.is_active).map((variant) => ({
                options: variant.option_values,
                sku: variant.sku,
                priceKobo: Number(variant.price_kobo),
                stockQuantity: variant.stock_quantity,
                unitWeightKg: variant.unit_weight_kg === null ? null : Number(variant.unit_weight_kg),
                unitLengthCm: variant.unit_length_cm === null ? null : Number(variant.unit_length_cm),
                unitWidthCm: variant.unit_width_cm === null ? null : Number(variant.unit_width_cm),
                unitHeightCm: variant.unit_height_cm === null ? null : Number(variant.unit_height_cm),
              })) as ProductVariantInput[],
              unitWeightKg: product.unit_weight_kg === null ? null : Number(product.unit_weight_kg),
              unitLengthCm: product.unit_length_cm === null ? null : Number(product.unit_length_cm),
              unitWidthCm: product.unit_width_cm === null ? null : Number(product.unit_width_cm),
              unitHeightCm: product.unit_height_cm === null ? null : Number(product.unit_height_cm),
              categoryId: product.category_id,
              draftData: getDraftData(product.wizard_data),
              requiresReview: product.status === "live",
            }}
          />
        </>
      ) : (
        <>
          <p className="vendor-products-note" role="status">
            {product.status === "pending"
              ? "This product is pending admin review and cannot be changed while review is in progress."
              : "Archived products cannot be edited."}
          </p>
          <Link href="/vendor/products/manage">Back to products</Link>
        </>
      )}
    </main>
  );
}
