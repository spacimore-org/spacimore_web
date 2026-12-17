import { isAuthSessionMissingError } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { BusinessVendorDashboard } from "@/components/business-vendor-dashboard";
import { IndividualVendorDashboard } from "@/components/individual-vendor-dashboard";
import { createClient } from "@/lib/supabase/server";
import { getVendorDashboardSummary } from "@/lib/vendor-orders";
import { getUnreadNotificationCount } from "@/lib/notifications";

export const instant = false;

export default async function BusinessVendorDashboardPage() {
  await connection();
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
  const [{ summary, error: summaryError }, unreadNotifications] = await Promise.all([
    getVendorDashboardSummary(supabase),
    profile.seller_type === "individual"
      ? getUnreadNotificationCount(supabase, data.user.id)
      : Promise.resolve(0),
  ]);
  if (summaryError) throw summaryError;
  if (!summary) throw new Error("Vendor dashboard summary is unavailable.");

  const metrics = summary.products;
  const recentOrders = summary.recentOrders;
  if (profile.seller_type === "business" && profile.business_name) {
    return <BusinessVendorDashboard businessName={profile.business_name} verificationStatus={verificationStatus} metrics={metrics} recentOrders={recentOrders} />;
  }
  if (profile.seller_type === "individual" && (!profile.store_name || typeof profile.store_name === "string")) {
    const individualMetrics = {
      ...metrics,
      totalOrders: summary.totalOrders,
      grossSalesKobo: summary.grossSalesKobo,
    };
    return (
      <IndividualVendorDashboard
        storeName={profile.store_name?.trim() || "Your Store"}
        verificationStatus={verificationStatus}
        unreadNotifications={unreadNotifications}
        metrics={individualMetrics}
        recentOrders={recentOrders}
      />
    );
  }
  throw new Error("Vendor profile is missing a valid store or business name.");
}
