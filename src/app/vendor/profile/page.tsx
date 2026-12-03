import { isAuthSessionMissingError } from "@supabase/supabase-js";
import Link from "next/link";
import { redirect } from "next/navigation";
import { VendorProfileForm } from "@/components/vendor-profile-form";
import { createClient } from "@/lib/supabase/server";
import "../products/vendor-products.css";

export const instant = false;

export default async function VendorProfilePage() {
  const supabase = await createClient();
  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError && !isAuthSessionMissingError(authError)) throw authError;
  if (!auth.user) redirect("/login");
  if (auth.user.user_metadata.account_role !== "seller") redirect("/dashboard");
  if (auth.user.user_metadata.account_verified !== true || !auth.user.email_confirmed_at) {
    redirect("/verify-account");
  }

  const { data: profile, error } = await supabase
    .from("vendor_profiles")
    .select(
      "seller_type, first_name, last_name, legal_full_name, business_name, registration_number, business_type, business_address, business_category, years_in_business, contact_email, contact_phone, store_name, store_description, store_social_media, store_category, store_address, store_opening_time, store_closing_time, business_description, business_phone, business_alternative_phone, business_email, business_website, preferred_contact_method, business_contact_name, business_contact_email, business_contact_phone, verification_status",
    )
    .eq("user_id", auth.user.id)
    .maybeSingle();
  if (error) throw error;
  if (!profile || !["individual", "business"].includes(profile.seller_type)) {
    throw new Error("Vendor profile is missing or invalid.");
  }

  return (
    <main className="vendor-products">
      <Link href="/vendor/dashboard">← Back to dashboard</Link>
      <h1>Store and profile</h1>
      <p className="vendor-products-note">
        Verification status: <strong>{profile.verification_status}</strong>. Approval details and submitted documents cannot be changed here.
      </p>
      <VendorProfileForm profile={profile} />
    </main>
  );
}
