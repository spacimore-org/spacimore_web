import { isAuthSessionMissingError } from "@supabase/supabase-js";
import { ChevronLeft, ShieldCheck, Store } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { UsernameForm } from "@/components/username-form";
import { VendorProfileForm } from "@/components/vendor-profile-form";
import { createClient } from "@/lib/supabase/server";
import "../products/vendor-products.css";

export const instant = false;

export default async function VendorProfilePage() {
  await connection();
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

  const { data: userProfile, error: userProfileError } = await supabase
    .from("user_profiles")
    .select("username")
    .eq("user_id", auth.user.id)
    .maybeSingle();
  if (userProfileError) throw userProfileError;
  if (!userProfile) throw new Error("Your profile could not be loaded.");
  const storeName = profile.store_name?.trim() || profile.business_name?.trim() || "Your store";
  const ownerName = profile.legal_full_name || `${profile.first_name} ${profile.last_name}`.trim();
  const initials = storeName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part: string) => part[0])
    .join("")
    .toUpperCase();

  return (
    <main className="vendor-products vendor-profile-page">
      <header className="vendor-profile-intro">
        <Link aria-label="Back to dashboard" className="vendor-profile-back" href="/vendor/dashboard">
          <ChevronLeft aria-hidden="true" size={22} strokeWidth={2.5} />
        </Link>
        <div className="vendor-profile-heading">
          <p className="vendor-profile-eyebrow">Store management</p>
          <h1>Store &amp; profile</h1>
          <p>Keep your shop details and contact information up to date.</p>
        </div>
        <span className={`vendor-profile-status status-${profile.verification_status}`}>
          <span aria-hidden="true" />
          {profile.verification_status}
        </span>
      </header>
      <section className="vendor-profile-hero" aria-label="Store summary">
        <div className="vendor-profile-store-avatar" aria-hidden="true">
          {initials || <Store size={28} />}
        </div>
        <div className="vendor-profile-store-summary">
          <span>Store profile</span>
          <h2>{storeName}</h2>
          <p>{ownerName}</p>
        </div>
        <div className="vendor-profile-summary-meta">
          <span>{profile.store_category || "Category not set"}</span>
          <span>{profile.store_address || "Address not set"}</span>
        </div>
      </section>
      <p className="vendor-profile-notice">
        <ShieldCheck aria-hidden="true" size={18} />
        <span>Your verified information is shown for reference. Approval details and submitted documents cannot be changed here.</span>
      </p>
      <div className="vendor-profile-username-card">
        <UsernameForm username={userProfile.username} />
      </div>
      <VendorProfileForm profile={profile} />
    </main>
  );
}
