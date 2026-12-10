import { Suspense } from "react";
import { connection } from "next/server";
import { getCustomerAccount } from "@/lib/customer-account";
import { getUnreadNotificationCount } from "@/lib/notifications";
import CustomerAccountShell from "./customer-account-shell";
import "./account-layout.css";

export default function AccountLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<main className="account-main"><p role="status">Loading your account…</p></main>}>
      <AuthenticatedAccountLayout>{children}</AuthenticatedAccountLayout>
    </Suspense>
  );
}

async function AuthenticatedAccountLayout({ children }: { children: React.ReactNode }) {
  await connection();
  const { supabase, user, displayName } = await getCustomerAccount();
  const unreadNotifications = await getUnreadNotificationCount(supabase, user.id);
  return (
    <CustomerAccountShell
      displayName={displayName}
      email={user.email ?? ""}
      unreadNotifications={unreadNotifications}
    >
      {children}
    </CustomerAccountShell>
  );
}
