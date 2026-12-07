import { isAuthSessionMissingError } from "@supabase/supabase-js";
import { ArrowLeft, Plus } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { LiveProductImageForm, ProductRowActions, ProductStockForm } from "@/components/vendor-product-forms";
import { createClient } from "@/lib/supabase/server";
import "../vendor-products.css";

export const instant = false;

const filters = [
  { value: "all", label: "All products" },
  { value: "live", label: "Live" },
  { value: "pending", label: "Pending review" },
  { value: "draft", label: "Drafts" },
  { value: "rejected", label: "Rejected" },
  { value: "archived", label: "Archived" },
] as const;

const naira = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" });

export default async function ManageVendorProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error && !isAuthSessionMissingError(error)) throw error;
  if (!data.user) redirect("/login");
  if (data.user.user_metadata.account_role !== "seller") redirect("/dashboard");
  if (data.user.user_metadata.account_verified !== true || !data.user.email_confirmed_at) redirect("/verify-account");

  const { data: profile, error: profileError } = await supabase
    .from("vendor_profiles")
    .select("verification_status")
    .eq("user_id", data.user.id)
    .maybeSingle();
  if (profileError) throw profileError;

  const backHref = data.user.user_metadata.seller_type === "business" ? "/vendor/dashboard" : "/";
  if (profile?.verification_status !== "approved") {
    return (
      <main className="vendor-products vendor-manage-products">
        <Link href={backHref}>← Back</Link>
        <h1>Manage products</h1>
        <p className="vendor-products-note">
          {profile?.verification_status === "rejected"
            ? "Your vendor application was not approved, so you cannot manage products."
            : "You can manage products once your vendor account has been approved."}
        </p>
      </main>
    );
  }

  const { status } = await searchParams;
  const activeFilter = filters.find((filter) => filter.value === status)?.value ?? "all";
  let query = supabase
    .from("products")
    .select("id, name, price_kobo, stock_quantity, status, review_note, created_at, product_images(storage_path, position)")
    .eq("vendor_id", data.user.id)
    .order("created_at", { ascending: false });
  if (activeFilter !== "all") query = query.eq("status", activeFilter);
  const { data: products, error: productsError } = await query;

  return (
    <main className="vendor-products vendor-add-product vendor-manage-products">
      <header className="vendor-add-header">
        <Link aria-label="Back to dashboard" className="vendor-add-back" href={backHref}>
          <ArrowLeft aria-hidden="true" size={22} />
        </Link>
        <Image alt="MarketPlace: Shop, Sell, Grow" className="vendor-add-logo" height={110} priority src="/header.png" width={344} />
        <span aria-hidden="true" />
      </header>
      <div className="vendor-manage-content">
        <div className="vendor-manage-heading">
          <div>
            <h1>Manage Products</h1>
            <p className="vendor-add-subtitle">Review your catalogue, update stock, and edit product details.</p>
          </div>
          <Link className="vendor-manage-add-button" href="/vendor/products#add-product">
            <Plus aria-hidden="true" size={18} />
            Add product
          </Link>
        </div>

        <nav aria-label="Filter products by status" className="vendor-product-filters">
          {filters.map((filter) => (
            <Link
              aria-current={activeFilter === filter.value ? "page" : undefined}
              className={activeFilter === filter.value ? "is-active" : undefined}
              href={`/vendor/products/manage?status=${filter.value}`}
              key={filter.value}
            >
              {filter.label}
            </Link>
          ))}
        </nav>

        <section aria-label="Your products" className="vendor-manage-panel" id="your-products">
          {productsError ? (
            <p className="vendor-product-error" role="alert">Your products are not available right now. Please try again later.</p>
          ) : products?.length ? (
            <ul className="vendor-product-list">
              {products.map((product) => {
                const firstImage = [...(product.product_images ?? [])].sort((a, b) => a.position - b.position)[0];
                const imageUrl = firstImage
                  ? supabase.storage.from("product-images").getPublicUrl(firstImage.storage_path).data.publicUrl
                  : null;
                return (
                  <li key={product.id}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {imageUrl ? <img alt="" className="vendor-product-thumb" height={56} src={imageUrl} width={56} /> : null}
                    <div className="vendor-manage-product-details">
                      <strong>{product.name}</strong>
                      <span>{naira.format(Number(product.price_kobo) / 100)} · {product.stock_quantity} in stock</span>
                      {product.status === "rejected" && product.review_note ? <small>Review reason: {product.review_note}</small> : null}
                    </div>
                    <span className={`vendor-product-status status-${product.status}`}>
                      {product.status === "pending" ? "In review" : product.status}
                    </span>
                    {product.status !== "archived" ? <ProductStockForm productId={product.id} stock={product.stock_quantity} /> : null}
                    {product.status === "live" && (product.product_images?.length ?? 0) < 3
                      ? <LiveProductImageForm productId={product.id} />
                      : null}
                    <ProductRowActions productId={product.id} status={product.status} />
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="vendor-manage-empty">
              <h2>{activeFilter === "all" ? "No products yet" : `No ${activeFilter} products`}</h2>
              <p>{activeFilter === "all" ? "Add your first product to start building your catalogue." : "Products matching this status will appear here."}</p>
              {activeFilter === "all" ? <Link href="/vendor/products#add-product">Add your first product</Link> : null}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
