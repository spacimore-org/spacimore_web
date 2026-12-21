import { isAuthSessionMissingError } from "@supabase/supabase-js";
import { ArrowLeft, LayoutGrid, ShieldAlert, Store } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { VendorProductBackButton } from "@/components/vendor-product-back-button";
import { ProductForm } from "@/components/vendor-product-forms";
import { createClient } from "@/lib/supabase/server";
import "../vendor-products.css";

export const instant = false;

export default async function VendorProductsPage() {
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
      <main className={`vendor-products vendor-access-gate ${isRejected ? "is-rejected" : "is-pending"}`}>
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
                {isRejected ? "Your store needs attention" : "You’re almost ready to sell"}
              </h1>
              <p>
                {isRejected
                  ? "Your vendor application was not approved, so you cannot list products yet."
                  : "You can list products once your vendor account has been approved."}
              </p>

              <div className="vendor-access-status">
                <span className="vendor-access-status-dot" aria-hidden="true" />
                <span>
                  <strong>{isRejected ? "Action required" : "Approval in progress"}</strong>
                  <small>{isRejected ? "Review your application details" : "We’ll notify you when your store is ready"}</small>
                </span>
              </div>

              <Link className="vendor-access-primary" href={backHref}>
                {isRejected ? "Review vendor dashboard" : "Go to vendor dashboard"}
                <span aria-hidden="true">→</span>
              </Link>
            </div>
          </section>
        </div>
      </main>
    );
  }

  const { data: categories, error: categoriesError } = await supabase
    .from("categories")
    .select("id, name, parent_id, attribute_schema")
    .eq("is_active", true)
    .order("name");
  if (categoriesError) throw categoriesError;

  return (
    <main className="vendor-products vendor-add-product">
      <header className="vendor-add-header">
        <VendorProductBackButton fallbackHref={backHref} />
        <Image alt="MarketPlace: Shop, Sell, Grow" className="vendor-add-logo" height={110} priority src="/header.png" width={344} />
        <Link aria-label="Manage products" className="vendor-add-manage-link" href="/vendor/products/manage" title="Manage products">
          <LayoutGrid aria-hidden="true" size={19} />
        </Link>
      </header>
      <h1>Add New Product</h1>
      <p className="vendor-add-subtitle">List your product and reach more customers.</p>

      <section aria-label="Add a product">
        <ProductForm
          cancelHref={backHref}
          categories={(categories ?? []).map((category) => ({
            id: category.id,
            name: category.name,
            parentId: category.parent_id,
            attributeSchema: category.attribute_schema ?? [],
          }))}
        />
      </section>
    </main>
  );
}
