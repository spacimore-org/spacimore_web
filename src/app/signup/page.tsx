import Link from "next/link";
import { SignUpForm } from "@/components/auth-forms";
import { AuthPromoPanel } from "@/components/auth-promo-panel";
import { BrandLink } from "@/components/brand-link";
import "../login/login.css";

export const instant = false;

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string }>;
}) {
  const { role } = await searchParams;
  const initialRole = role === "buyer" || role === "seller" ? role : undefined;
  const isVendorSignup = initialRole === "seller";

  return (
    <main className="login-page signup-page">
      <AuthPromoPanel />

      <section className="login-panel" aria-labelledby="signup-title">
        {!isVendorSignup && <BrandLink className="login-brand" />}

        <div className="login-content">
          {!isVendorSignup && <span className="login-eyebrow">A GOOD PLACE TO START</span>}
          <SignUpForm initialRole={initialRole} />
          {!isVendorSignup && (
            <p className="auth-switch">
              Already have an account? <Link href="/login">Log in</Link>
            </p>
          )}
        </div>
      </section>
    </main>
  );
}
