import { isAuthSessionMissingError } from "@supabase/supabase-js";
import { ArrowLeft, LayoutGrid } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { ProductForm } from "@/components/vendor-product-forms";
import { createClient } from "@/lib/supabase/server";
import "./vendor-products.css";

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

  const { data: categories, error: categoriesError } = await supabase
    .from("categories")
    .select("id, name")
    .eq("is_active", true)
    .order("name");
  if (categoriesError) throw categoriesError;

  return (
    <main className="vendor-products vendor-add-product">
      <header className="vendor-add-header">
        <Link aria-label="Back" className="vendor-add-back" href={backHref}>
          <ArrowLeft aria-hidden="true" size={22} />
        </Link>
        <Image alt="MarketPlace: Shop, Sell, Grow" className="vendor-add-logo" height={110} priority src="/header.png" width={344} />
        <Link aria-label="Manage products" className="vendor-add-manage-link" href="/vendor/products/manage" title="Manage products">
          <LayoutGrid aria-hidden="true" size={19} />
        </Link>
      </header>
      <h1>Add New Product</h1>
      <p className="vendor-add-subtitle">List your product and reach more customers.</p>

      <section aria-label="Add a product" id="add-product">
        <ProductForm cancelHref={backHref} categories={categories ?? []} />
      </section>
    </main>
  );
}
