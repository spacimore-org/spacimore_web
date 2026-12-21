import { redirect } from "next/navigation";
import { isAuthSessionMissingError } from "@supabase/supabase-js";
import { connection } from "next/server";
import { VendorOnboardingWizard } from "@/components/vendor-onboarding-wizard";
import { createClient } from "@/lib/supabase/server";

export const instant = false;

export default async function VendorOnboardingPage() {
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
    .select("*")
    .eq("user_id", auth.user.id)
    .maybeSingle();
  if (profileError) throw profileError;
  if (!profile || (profile.seller_type !== "individual" && profile.seller_type !== "business")) {
    redirect("/vendor/dashboard");
  }
  if (profile.onboarding_status === "submitted" || profile.verification_status === "approved") {
    redirect("/vendor/dashboard");
  }

  const { data: payout, error: payoutError } = await supabase
    .from("vendor_payout_details")
    .select("bank_name, bank_code, account_number, account_name")
    .eq("vendor_id", auth.user.id)
    .maybeSingle();
  if (payoutError) throw payoutError;

  return (
    <VendorOnboardingWizard
      profile={profile}
      payout={payout}
    />
  );
}
