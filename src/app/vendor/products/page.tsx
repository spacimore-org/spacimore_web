import { isAuthSessionMissingError } from "@supabase/supabase-js";
import { ArrowLeft } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LiveProductImageForm, ProductForm, ProductRowActions, ProductStockForm } from "@/components/vendor-product-forms";
import { createClient } from "@/lib/supabase/server";
import "./vendor-products.css";

export const instant = false;

const naira = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" });

export default async function VendorProductsPage() {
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
      <main className="vendor-products">
        <Link href={backHref}>← Back</Link>
        <h1>Products</h1>
        <p className="vendor-products-note">
          {profile?.verification_status === "rejected"
            ? "Your vendor application was not approved, so you cannot list products."
            : "You can list products once your vendor account has been approved."}
        </p>
      </main>
    );
  }

  const [{ data: products, error: productsError }, { data: categories }] = await Promise.all([
    supabase
      .from("products")
      .select("id, name, price_kobo, stock_quantity, status, review_note, created_at, product_images(storage_path, position)")
      .eq("vendor_id", data.user.id)
      .order("created_at", { ascending: false }),
    supabase.from("categories").select("id, name").eq("is_active", true).order("name"),
  ]);

  return (
    <main className="vendor-products vendor-add-product">
      <header className="vendor-add-header">
        <Link aria-label="Back" className="vendor-add-back" href={backHref}>
          <ArrowLeft aria-hidden="true" size={22} />
        </Link>
        <Image alt="MarketPlace: Shop, Sell, Grow" className="vendor-add-logo" height={110} priority src="/header.png" width={344} />
        <span aria-hidden="true" />
      </header>
      <h1>Add New Product</h1>
      <p className="vendor-add-subtitle">List your product and reach more customers.</p>

      <section aria-label="Add a product" id="add-product">
        <ProductForm cancelHref={backHref} categories={categories ?? []} />
      </section>

      <section aria-labelledby="your-products" id="your-products">
        <h2 id="your-products">Your products</h2>
        {productsError ? (
          <p className="vendor-product-error" role="alert">Your products are not available right now. Please try again later.</p>
        ) : products?.length ? (
          <ul className="vendor-product-list">
            {products.map((product) => {
              const firstImage = [...(product.product_images ?? [])].sort((a, b) => a.position - b.position)[0];
              const imageUrl = firstImage ? supabase.storage.from("product-images").getPublicUrl(firstImage.storage_path).data.publicUrl : null;
              return (
              <li key={product.id}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {imageUrl ? <img alt="" className="vendor-product-thumb" height={56} src={imageUrl} width={56} /> : null}
                <div>
                  <strong>{product.name}</strong>
                  <span>{naira.format(Number(product.price_kobo) / 100)} · {product.stock_quantity} in stock</span>
                  {product.status === "rejected" && product.review_note ? <small>Reason: {product.review_note}</small> : null}
                </div>
                <span className={`vendor-product-status status-${product.status}`}>{product.status === "pending" ? "In review" : product.status}</span>
                {product.status !== "archived" ? <ProductStockForm productId={product.id} stock={product.stock_quantity} /> : null}
                {product.status === "live" && (product.product_images?.length ?? 0) < 3
                  ? <LiveProductImageForm productId={product.id} />
                  : null}
                <ProductRowActions productId={product.id} status={product.status} />
              </li>
              );
            })}
          </ul>
        ) : <p className="vendor-products-note">You have not added any products yet.</p>}
      </section>
    </main>
  );
}
