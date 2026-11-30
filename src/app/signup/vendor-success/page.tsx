import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { redirect } from "next/navigation";
import { isAuthSessionMissingError } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import "../../login/login.css";
import "./vendor-success.css";

export const instant = false;

export default async function VendorSignupSuccessPage() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error && !isAuthSessionMissingError(error)) throw error;
  if (!data.user) redirect("/login");
  if (data.user.user_metadata.account_role !== "seller" || data.user.user_metadata.seller_type !== "business") {
    redirect("/dashboard");
  }
  if (data.user.user_metadata.account_verified !== true || !data.user.email_confirmed_at) {
    redirect("/verify-account");
  }

  const { data: profile, error: profileError } = await supabase
    .from("vendor_profiles")
    .select("seller_type, verification_status")
    .eq("user_id", data.user.id)
    .maybeSingle();
  if (profileError) throw profileError;
  if (!profile || profile.seller_type !== "business") redirect("/dashboard");

  return (
    <main className="login-page vendor-success-page">
      <section aria-labelledby="vendor-success-title" className="login-panel">
        <div className="vendor-success-content">
          <Image alt="MarketPlace: Shop, Sell, Grow" className="vendor-success-logo" height={110} src="/header.png" width={344} priority />
          <Image alt="" className="vendor-success-hero" height={500} src="/susicon.svg" width={1000} priority />
          <h1 id="vendor-success-title">Registration <span>Success</span></h1>
          <p className="vendor-success-description">Your vendor account has been created successfully.</p>
          <div className="vendor-success-welcome">
            <span className="vendor-success-check"><Check aria-hidden="true" size={30} strokeWidth={3} /></span>
            <span>
              <strong>Welcome to MarketPlace!</strong>
              <small>{profile.verification_status === "approved" ? "Your business verification is approved." : "Your business verification status: " + profile.verification_status + "."}</small>
            </span>
          </div>
          <Link className="vendor-success-dashboard" href="/vendor/dashboard">Go to Dashboard <ArrowRight aria-hidden="true" size={20} /></Link>
          <Link className="vendor-success-explore" href="/">Explore Marketplace</Link>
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
