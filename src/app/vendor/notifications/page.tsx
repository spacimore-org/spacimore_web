import { isAuthSessionMissingError } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { NotificationCenter } from "@/components/notification-center";
import { getNotifications, getUnreadNotificationCount } from "@/lib/notifications";
import { createClient } from "@/lib/supabase/server";

export const instant = false;

export default async function VendorNotificationsPage() {
  await connection();
  const supabase = await createClient();
  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError && !isAuthSessionMissingError(authError)) throw authError;
  if (!auth.user) redirect("/login");
  if (auth.user.user_metadata.account_role !== "seller") redirect("/dashboard");
  if (auth.user.user_metadata.account_verified !== true || !auth.user.email_confirmed_at) {
    redirect("/verify-account");
  }

  const [notifications, unreadCount] = await Promise.all([
    getNotifications(supabase, auth.user.id),
    getUnreadNotificationCount(supabase, auth.user.id),
  ]);

  return (
    <main className="vendor-products">
      <header className="vendor-orders-intro">
        <div>
          <p className="vendor-orders-eyebrow">STORE MANAGEMENT</p>
          <h1>Notifications</h1>
          <p className="vendor-orders-description">Updates about your orders, products, and seller account.</p>
        </div>
      </header>
      <NotificationCenter notifications={notifications} unreadCount={unreadCount} />
    </main>
  );
}
