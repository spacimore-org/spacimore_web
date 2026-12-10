import { getCustomerAccount } from "@/lib/customer-account";
import { getNotifications, getUnreadNotificationCount } from "@/lib/notifications";
import { NotificationCenter } from "@/components/notification-center";

export default async function CustomerNotificationsPage() {
  const { supabase, user } = await getCustomerAccount();
  const [notifications, unreadCount] = await Promise.all([
    getNotifications(supabase, user.id),
    getUnreadNotificationCount(supabase, user.id),
  ]);

  return (
    <div>
      <header className="account-page-heading">
        <div>
          <span className="account-page-eyebrow">YOUR ACCOUNT</span>
          <h1>Notifications</h1>
          <p>Important updates about your orders and account.</p>
        </div>
      </header>
      <NotificationCenter notifications={notifications} unreadCount={unreadCount} />
    </div>
  );
}
