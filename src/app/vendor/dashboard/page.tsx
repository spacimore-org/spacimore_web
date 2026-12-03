import { isAuthSessionMissingError } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { BusinessVendorDashboard } from "@/components/business-vendor-dashboard";
import { IndividualVendorDashboard } from "@/components/individual-vendor-dashboard";
import { createClient } from "@/lib/supabase/server";
import { getVendorOrders, summarizeVendorOrders } from "@/lib/vendor-orders";

export const instant = false;

export default async function BusinessVendorDashboardPage() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error && !isAuthSessionMissingError(error)) throw error;
  if (!data.user) redirect("/login");
  if (data.user.user_metadata.account_role !== "seller") redirect("/dashboard");
  if (data.user.user_metadata.account_verified !== true || !data.user.email_confirmed_at) redirect("/verify-account");

  const { data: profile, error: profileError } = await supabase
    .from("vendor_profiles")
    .select("seller_type, business_name, store_name, verification_status")
    .eq("user_id", data.user.id)
    .maybeSingle();
  if (profileError) throw profileError;
  if (!profile || !["pending", "approved", "rejected"].includes(profile.verification_status)) {
    throw new Error("Vendor profile is missing or invalid.");
  }
  const verificationStatus: "pending" | "approved" | "rejected" = profile.verification_status;

  // Fetch product metrics
  const [{ data: products, error: productsError }, { rows: orderRows, error: ordersError }] = await Promise.all([
    supabase
      .from("products")
      .select("status, stock_quantity")
      .eq("vendor_id", data.user.id),
    getVendorOrders(supabase),
  ]);
  if (productsError) throw productsError;
  if (ordersError) console.error("Unable to load recent vendor orders.", ordersError);

  const metrics = products ? {
    totalProducts: products.length,
    liveProducts: products.filter(p => p.status === "live").length,
    pendingProducts: products.filter(p => p.status === "pending").length,
    rejectedProducts: products.filter(p => p.status === "rejected").length,
    totalStock: products
      .filter((product) => product.status === "live")
      .reduce((sum, product) => sum + (product.stock_quantity || 0), 0),
  } : {
    totalProducts: 0,
    liveProducts: 0,
    pendingProducts: 0,
    rejectedProducts: 0,
    totalStock: 0,
  };

  const recentOrders = summarizeVendorOrders(orderRows, 5);
  if (profile.seller_type === "business" && profile.business_name) {
    return <BusinessVendorDashboard businessName={profile.business_name} verificationStatus={verificationStatus} metrics={metrics} recentOrders={recentOrders} />;
  }
  if (profile.seller_type === "individual" && (!profile.store_name || typeof profile.store_name === "string")) {
    return <IndividualVendorDashboard storeName={profile.store_name?.trim() || "Your Store"} verificationStatus={verificationStatus} metrics={metrics} recentOrders={recentOrders} />;
  }
  throw new Error("Vendor profile is missing a valid store or business name.");
}
