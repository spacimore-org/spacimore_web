import { redirect } from "next/navigation";
import { isAuthSessionMissingError } from "@supabase/supabase-js";
import { IndividualVendorPasswordForm } from "@/components/auth-forms";
import { AuthPromoPanel } from "@/components/auth-promo-panel";
import { createClient } from "@/lib/supabase/server";
import "../../login/login.css";

export const instant = false;

export default async function VendorPasswordPage() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error && !isAuthSessionMissingError(error)) throw error;
  if (!data.user) redirect("/login");
  if (
    data.user.user_metadata.account_role !== "seller" ||
    !["individual", "business"].includes(data.user.user_metadata.seller_type)
  ) {
    redirect("/dashboard");
  }
  if (data.user.user_metadata.account_verified !== true || !data.user.email_confirmed_at) {
    redirect("/verify-account");
  }

  return (
    <main className="login-page signup-page signup-verification-page auth-verification-page">
      <AuthPromoPanel />
      <section className="login-panel">
        <IndividualVendorPasswordForm />
      </section>
    </main>
  );
}
