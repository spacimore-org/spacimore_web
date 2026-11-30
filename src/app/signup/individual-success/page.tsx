import { isAuthSessionMissingError } from "@supabase/supabase-js";
import { ChevronLeft, UserRound } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import "../../login/login.css";
import "../vendor-success/vendor-success.css";
import "./individual-success.css";

export const instant = false;

export default async function IndividualSignupSuccessPage() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error && !isAuthSessionMissingError(error)) throw error;
  if (!data.user) redirect("/login");
  if (data.user.user_metadata.account_role !== "seller" || data.user.user_metadata.seller_type !== "individual") redirect("/dashboard");
  if (data.user.user_metadata.account_verified !== true || !data.user.email_confirmed_at) redirect("/verify-account");

  const { data: profile, error: profileError } = await supabase
    .from("vendor_profiles")
    .select("seller_type, store_name")
    .eq("user_id", data.user.id)
    .maybeSingle();
  if (profileError) throw profileError;
  if (!profile || profile.seller_type !== "individual") throw new Error("Individual vendor profile is missing or invalid.");
  if (profile.store_name != null && typeof profile.store_name !== "string") throw new Error("Individual vendor store name is invalid.");

  const storeName = profile.store_name?.trim() || "";
  return (
    <main className="login-page vendor-success-page individual-success-page">
      <section aria-labelledby="individual-success-title" className="login-panel">
        <div className="vendor-success-content">
          <div className="individual-success-header">
            <Link aria-label="Go to marketplace" className="individual-success-back" href="/"><ChevronLeft aria-hidden="true" size={24} /></Link>
            <Image alt="MarketPlace: Shop, Sell, Grow" className="vendor-success-logo" height={110} src="/header.png" width={344} priority />
          </div>
          <Image alt="" className="individual-success-hero" height={150} src="/ind6icon.svg" width={150} priority />
          <h1 id="individual-success-title">Account <span>Created</span></h1>
          <p className="vendor-success-description">Your vendor account has been created successfully.<br />Welcome to MarketPlace</p>
          <div className="vendor-success-welcome individual-success-store">
            <span className="individual-success-avatar"><UserRound aria-hidden="true" size={30} /></span>
            <span><strong>{storeName || "Your Store"}</strong><small>{storeName ? "Store profile information saved" : "Store information not provided"}</small></span>
          </div>
          <button aria-describedby="individual-store-unavailable" className="vendor-success-dashboard individual-store-disabled" disabled type="button">Go to Store</button>
          <p className="individual-store-note" id="individual-store-unavailable">Storefronts are not available yet.</p>
          <Link className="individual-success-shopping" href="/">Continue Shopping</Link>
        </div>
      </section>
      <aside aria-label="A quieter kind of progress" className="login-story">
        <span className="story-eyebrow">Your Preferred Marketplace</span>
        <div className="story-copy"><h2>Buy, sell and grow<br />together.</h2></div>
        <div aria-hidden="true" className="story-art">
          <span className="story-orbit story-orbit-one" />
          <span className="story-orbit story-orbit-two" />
        </div>
      </aside>
    </main>
  );
}
