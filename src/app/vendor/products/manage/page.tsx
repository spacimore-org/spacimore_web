import { isAuthSessionMissingError } from "@supabase/supabase-js";
import { ArrowLeft, Plus, ShieldAlert, Store } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { VendorProductBackButton } from "@/components/vendor-product-back-button";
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
const pageSize = 25;

function manageProductsHref(status: string, page: number) {
  const params = new URLSearchParams({ status });
  if (page > 1) params.set("page", String(page));
  return `/vendor/products/manage?${params.toString()}`;
}

export default async function ManageVendorProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string | string[]; page?: string | string[] }>;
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

  const backHref = "/vendor/dashboard";
  if (profile?.verification_status !== "approved") {
    const isRejected = profile?.verification_status === "rejected";
    return (
      <main className={`vendor-products vendor-access-gate vendor-manage-products ${isRejected ? "is-rejected" : "is-pending"}`}>
        <div className="vendor-access-gate-shell">
          <Link className="vendor-access-back" href={backHref}>
            <span aria-hidden="true"><ArrowLeft size={18} /></span>
            Back to dashboard
          </Link>

          <section className="vendor-access-card" aria-labelledby="vendor-access-title">
            <div className="vendor-access-illustration" aria-hidden="true">
              <span className="vendor-access-orbit vendor-access-orbit-one" />
              <span className="vendor-access-orbit vendor-access-orbit-two" />
              <span className="vendor-access-icon">
                {isRejected ? <ShieldAlert size={34} /> : <Store size={34} />}
              </span>
            </div>
            <div className="vendor-access-copy">
              <span className="vendor-access-eyebrow">
                {isRejected ? "Application not approved" : "Vendor account pending"}
              </span>
              <h1 id="vendor-access-title">
                {isRejected ? "Your store needs attention" : "You’re almost ready to manage"}
              </h1>
              <p>
                {isRejected
                  ? "Your vendor application was not approved, so you cannot manage products yet."
                  : "You can manage products once your vendor account has been approved."}
              </p>
              <div className="vendor-access-status">
                <span className="vendor-access-status-dot" aria-hidden="true" />
                <span>
                  <strong>{isRejected ? "Action required" : "Approval in progress"}</strong>
                  <small>{isRejected ? "Review your application details" : "We’ll notify you when your store is ready"}</small>
                </span>
              </div>
              <Link className="vendor-access-primary" href={backHref}>
                Go to vendor dashboard
                <span aria-hidden="true">→</span>
              </Link>
            </div>
          </section>
        </div>
      </main>
    );
  }

  const { status, page: pageParam } = await searchParams;
  const activeFilter = filters.find((filter) => filter.value === status)?.value ?? "all";
  const parsedPage = typeof pageParam === "string" ? Number(pageParam) : Number.NaN;
  const page = Number.isSafeInteger(parsedPage) && parsedPage > 0
    ? Math.min(parsedPage, 10000)
    : 1;
  const start = (page - 1) * pageSize;
  let query = supabase
    .from("products")
    .select("id, name, price_kobo, stock_quantity, status, review_note, created_at, product_images(storage_path, position), product_variants(id, is_active)")
    .eq("vendor_id", data.user.id)
    .order("created_at", { ascending: false });
  if (activeFilter !== "all") query = query.eq("status", activeFilter);
  const { data: productBatch, error: productsError } = await query.range(start, start + pageSize);
  const hasNextPage = page < 10000 && (productBatch?.length ?? 0) > pageSize;
  const products = productBatch?.slice(0, pageSize) ?? null;

  return (
    <main className="vendor-products vendor-add-product vendor-manage-products">
      <header className="vendor-add-header">
        <VendorProductBackButton fallbackHref={backHref} />
        <Image alt="MarketPlace: Shop, Sell, Grow" className="vendor-add-logo" height={110} priority src="/header.png" width={344} />
        <span aria-hidden="true" />
      </header>
      <div className="vendor-manage-content">
        <div className="vendor-manage-heading">
          <div>
            <h1>Manage Products</h1>
            <p className="vendor-add-subtitle">Review your catalogue, update stock, and edit product details.</p>
          </div>
          <Link className="vendor-manage-add-button" href="/vendor/products/addproduct">
            <Plus aria-hidden="true" size={18} />
            Add product
          </Link>
        </div>

        <nav aria-label="Filter products by status" className="vendor-product-filters">
          {filters.map((filter) => (
            <Link
              aria-current={activeFilter === filter.value ? "page" : undefined}
              className={activeFilter === filter.value ? "is-active" : undefined}
              href={manageProductsHref(filter.value, 1)}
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
                    {imageUrl ? <img alt="" className="vendor-product-thumb" height={56} loading="lazy" src={imageUrl} width={56} /> : null}
                    <div className="vendor-manage-product-details">
                      <strong>{product.name}</strong>
                      <span>
                        {product.status === "draft" && Number(product.price_kobo) === 0
                          ? "Draft in progress"
                          : `${naira.format(Number(product.price_kobo) / 100)} · ${product.stock_quantity} in stock`}
                      </span>
                      {product.status === "rejected" && product.review_note ? <small>Reason for rejection: {product.review_note}</small> : null}
                    </div>
                    <span className={`vendor-product-status status-${product.status}`}>
                      {product.status === "pending" ? "In review" : product.status}
                    </span>
                    {product.status !== "archived" ? (
                      product.product_variants?.some((variant) => variant.is_active)
                        ? <span className="vendor-products-note">Manage variant stock from Edit product.</span>
                        : <ProductStockForm productId={product.id} stock={product.stock_quantity} />
                    ) : null}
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
              <h2>{page > 1 ? "No products on this page" : activeFilter === "all" ? "No products yet" : `No ${activeFilter} products`}</h2>
              <p>{page > 1 ? "There are no products at this page number." : activeFilter === "all" ? "Add your first product to start building your catalogue." : "Products matching this status will appear here."}</p>
              {page === 1 && activeFilter === "all" ? <Link href="/vendor/products/addproduct">Add your first product</Link> : null}
            </div>
          )}
          {productsError ? null : page > 1 || hasNextPage ? (
            <nav aria-label="Product list pages" className="vendor-product-pagination">
              {page > 1 ? <Link href={manageProductsHref(activeFilter, page - 1)}>Previous</Link> : <span />}
              <span>Page {page}</span>
              {hasNextPage ? <Link href={manageProductsHref(activeFilter, page + 1)}>Next</Link> : <span />}
            </nav>
          ) : null}
        </section>
      </div>
    </main>
  );
}
