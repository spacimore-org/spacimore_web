import Link from "next/link";
import { cookies } from "next/headers";
import { isAuthSessionMissingError } from "@supabase/supabase-js";
import { VerifyAccountForm } from "@/components/auth-forms";
import { AuthPromoPanel } from "@/components/auth-promo-panel";
import { BrandLink } from "@/components/brand-link";
import { createClient } from "@/lib/supabase/server";
import "../login/login.css";

export const instant = false;

function maskEmail(email: string) {
  const [name, domain] = email.split("@");
  if (!name || !domain) return email;
  return `${name[0]}${"•".repeat(Math.min(Math.max(name.length - 1, 3), 6))}@${domain}`;
}

export default async function VerifyAccountPage() {
  const cookieStore = await cookies();
  const email = cookieStore.get("pending_email_verification")?.value;
  const isPendingBuyerSignup = cookieStore.get("pending_buyer_signup")?.value === "true";
  const pendingVendorSignup = cookieStore.get("pending_vendor_signup")?.value;
  if (email && pendingVendorSignup === "artisan") {
    return (
      <main className="login-page signup-page signup-verification-page auth-verification-page">
        <AuthPromoPanel />
        <section className="login-panel">
          <VerifyAccountForm artisanVerification maskedEmail={maskEmail(email)} />
        </section>
      </main>
    );
  }
  if (email && pendingVendorSignup === "individual") {
    return (
      <main className="login-page signup-page signup-verification-page auth-verification-page">
        <AuthPromoPanel />
        <section className="login-panel">
          <VerifyAccountForm individualVendorVerification maskedEmail={maskEmail(email)} />
        </section>
      </main>
    );
  }
  if (email && pendingVendorSignup === "business") {
    return (
      <main className="login-page signup-page business-verification-page">
        <AuthPromoPanel />
        <section className="login-panel" aria-labelledby="signup-title">
          <div className="login-content">
            <VerifyAccountForm businessVendorVerification maskedEmail={maskEmail(email)} />
          </div>
        </section>
      </main>
    );
  }
  if (email && isPendingBuyerSignup) {
    return (
      <main className="login-page signup-page signup-verification-page auth-verification-page">
        <AuthPromoPanel />
        <section className="login-panel">
          <VerifyAccountForm buyerVerification maskedEmail={maskEmail(email)} />
        </section>
      </main>
    );
  }

  if (!email) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getUser();
    if (error && !isAuthSessionMissingError(error)) {
      throw error;
    }
    const user = data.user;
    if (user?.user_metadata.account_role === "buyer" &&
        user.user_metadata.account_verified === false && user.email) {
      return (
        <main className="login-page signup-page signup-verification-page auth-verification-page">
         <AuthPromoPanel />
         <section className="login-panel">
           <VerifyAccountForm buyerVerification needsEmailCode maskedEmail={maskEmail(user.email)} />
         </section>
        </main>
      );
    }
  }

  return (
    <main className="login-page sign-in-page verify-page">
      <section className="login-panel" aria-labelledby="verify-account-title">
        <BrandLink className="login-brand" />

        <div className="login-content">
          {email ? (
            <>
              <h1 id="verify-account-title">Verify your account</h1>
              <p className="login-description">
                Enter the 6-digit code sent to your email address.
              </p>
              <VerifyAccountForm maskedEmail={maskEmail(email)} />
            </>
          ) : (
            <>
              <h1 id="verify-account-title">Verification link expired</h1>
              <p className="login-description">
                Start signup again to request a new verification code.
              </p>
              <Link className="button auth-submit" href="/signup">
                Back to sign up
              </Link>
            </>
          )}
        </div>

        
      </section>

      <aside className="login-story" aria-label="preferred marketplace">
        <span className="story-eyebrow">Your Preferred Marketplace</span>
        <div className="story-copy">
          <h2>Buy, sell and grow<br />together.</h2>
        </div>
        <div className="story-art" aria-hidden="true">
          <span className="story-orbit story-orbit-one" />
          <span className="story-orbit story-orbit-two" />
        </div>
      </aside>
    </main>
  );
}
