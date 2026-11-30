import { isAuthSessionMissingError } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { BusinessVendorDashboard } from "@/components/business-vendor-dashboard";
import { createClient } from "@/lib/supabase/server";

export const instant = false;

export default async function BusinessVendorDashboardPage() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error && !isAuthSessionMissingError(error)) throw error;
  if (!data.user) redirect("/login");
  if (data.user.user_metadata.account_role !== "seller" || data.user.user_metadata.seller_type !== "business") redirect("/dashboard");
  if (data.user.user_metadata.account_verified !== true || !data.user.email_confirmed_at) redirect("/verify-account");

  const { data: profile, error: profileError } = await supabase
    .from("vendor_profiles")
    .select("seller_type, business_name, verification_status")
    .eq("user_id", data.user.id)
    .maybeSingle();
  if (profileError) throw profileError;
  if (!profile || profile.seller_type !== "business" || !profile.business_name ||
      !["pending", "approved", "rejected"].includes(profile.verification_status)) {
    throw new Error("Business vendor profile is missing or invalid.");
  }
  const verificationStatus: "pending" | "approved" | "rejected" = profile.verification_status;
  return <BusinessVendorDashboard businessName={profile.business_name} verificationStatus={verificationStatus} />;
}
