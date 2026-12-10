import { Bell, CheckCheck } from "lucide-react";
import { markAllNotificationsRead, openNotification } from "@/app/notifications/actions";
import type { NotificationItem } from "@/lib/notifications";
import "./notification-center.css";

export function NotificationCenter({
  notifications,
  unreadCount,
}: {
  notifications: NotificationItem[];
  unreadCount: number | null;
}) {
  const hasUnread = unreadCount === null
    ? notifications.some((notification) => notification.read_at === null)
    : unreadCount > 0;

  return (
    <section aria-label="Notifications" className="notification-center">
      {hasUnread ? (
        <form action={markAllNotificationsRead} className="notification-center-actions">
          <button className="notification-mark-all" type="submit">
            <CheckCheck aria-hidden="true" size={16} />
            Mark all as read
          </button>
        </form>
      ) : null}
      {notifications.length ? (
        <ol className="notification-list">
          {notifications.map((notification) => (
            <li
              className={`notification-item${notification.read_at === null ? " is-unread" : ""}`}
              key={notification.id}
            >
              <span aria-hidden="true" className="notification-item-icon"><Bell size={17} /></span>
              <form action={openNotification} className="notification-item-form">
                <input name="notificationId" type="hidden" value={notification.id} />
                <button className="notification-open" type="submit">
                  <span className="notification-item-heading">
                    <strong>{notification.title}</strong>
                    {notification.read_at === null ? <span className="notification-unread-dot" /> : null}
                  </span>
                  <span className="notification-item-body">{notification.body}</span>
                  <time dateTime={notification.created_at}>
                    {new Intl.DateTimeFormat("en-NG", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    }).format(new Date(notification.created_at))}
                  </time>
                </button>
              </form>
            </li>
          ))}
        </ol>
      ) : (
        <div className="notification-empty">
          <Bell aria-hidden="true" size={24} />
          <h2>You’re all caught up</h2>
          <p>Important updates about your account and orders will appear here.</p>
        </div>
      )}
    </section>
  );
}
