import { isAuthSessionMissingError } from "@supabase/supabase-js";
import { cache } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getUnreadNotificationCount } from "@/lib/notifications";
import { createClient } from "@/lib/supabase/server";

type VerificationStatus = "pending" | "approved" | "rejected";
type SellerType = "individual" | "business";

function isVerificationStatus(status: string): status is VerificationStatus {
  return status === "pending" || status === "approved" || status === "rejected";
}

function isSellerType(sellerType: string): sellerType is SellerType {
  return sellerType === "individual" || sellerType === "business";
}

export const getVendorWorkspace = cache(async function getVendorWorkspace() {
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error && !isAuthSessionMissingError(error)) throw error;
  if (!data.user) redirect("/login");
  if (data.user.user_metadata.account_role !== "seller") redirect("/dashboard");
  if (data.user.user_metadata.account_verified !== true || !data.user.email_confirmed_at) {
    redirect("/verify-account");
  }

  const { data: profile, error: profileError } = await supabase
    .from("vendor_profiles")
    .select("seller_type, store_name, business_name, verification_status")
    .eq("user_id", data.user.id)
    .maybeSingle();
  if (profileError) throw profileError;
  if (!profile || !isSellerType(profile.seller_type)) {
    redirect("/vendor/dashboard");
  }
  if (!isVerificationStatus(profile.verification_status)) {
    throw new Error("Vendor profile is missing or invalid.");
  }

  const unreadNotifications = profile.seller_type === "individual"
    ? await getUnreadNotificationCount(supabase, data.user.id)
    : 0;

  return {
    userId: data.user.id,
    sellerType: profile.seller_type,
    storeName: profile.store_name?.trim() || "Your Store",
    businessName: profile.business_name?.trim() || "Your Business",
    verificationStatus: profile.verification_status,
    unreadNotifications,
  };
});
