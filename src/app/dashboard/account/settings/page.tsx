import Link from "next/link";
import { UsernameForm } from "@/components/username-form";
import { getCustomerAccount } from "@/lib/customer-account";

export default async function SettingsPage() {
  const { supabase, user, fullName } = await getCustomerAccount();
  const { data: profile, error: profileError } = await supabase
    .from("user_profiles")
    .select("username")
    .eq("user_id", user.id)
    .maybeSingle();
  if (profileError) throw profileError;
  if (!profile) throw new Error("Your profile could not be loaded.");

  const phone =
    typeof user.user_metadata.phone === "string" && user.user_metadata.phone.trim()
      ? user.user_metadata.phone.trim()
      : "Not added";

  return (
    <div>
      <header className="account-page-heading">
        <div>
          <span className="account-page-eyebrow">PROFILE & SECURITY</span>
          <h1>Account Management</h1>
          <p>Your current account information and security options.</p>
        </div>
      </header>
      <section className="account-panel account-settings-panel">
        <div className="account-panel-heading"><h2>Personal information</h2></div>
        <dl className="account-details-list">
          <div><dt>Full name</dt><dd>{fullName}</dd></div>
          <div><dt>Email address</dt><dd>{user.email ?? "Not available"}</dd></div>
          <div><dt>Phone number</dt><dd>{phone}</dd></div>
        </dl>
      </section>
      <section className="account-panel account-settings-panel">
        <div className="account-panel-heading"><h2>Username</h2></div>
        <UsernameForm username={profile.username} />
      </section>
      <section className="account-panel account-security-panel">
        <div>
          <h2>Password & security</h2>
          <p>Use the password reset flow to change your password securely.</p>
        </div>
        <Link className="account-text-link" href="/forgot-password">Reset password</Link>
      </section>
    </div>
  );
}
