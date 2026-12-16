import { Bell, ChevronDown, LogOut, Store, UserRound } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { signOutAction } from "@/app/actions";
import { BusinessVendorNavigation, BusinessVendorPageTitle } from "@/components/business-vendor-navigation";
import "./business-vendor-workspace.css";

export function BusinessVendorWorkspace({
  businessName,
  unreadNotifications,
  children,
}: {
  businessName: string;
  unreadNotifications: number | null;
  children: ReactNode;
}) {
  const initials = businessName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase() || "B";

  return (
    <div className="business-vendor-shell">
      <BusinessVendorNavigation businessName={businessName} />
      <div className="business-vendor-main">
        <header className="business-vendor-topbar">
          <div className="business-vendor-page-heading">
            <span>BUSINESS SELLER</span>
            <strong><BusinessVendorPageTitle /></strong>
          </div>
          <Link
            aria-label={unreadNotifications === null
              ? "Notifications unavailable"
              : unreadNotifications ? `View notifications, ${unreadNotifications} unread` : "View notifications"}
            className="business-vendor-notifications"
            href="/vendor/notifications"
          >
            <Bell aria-hidden="true" size={18} />
            {unreadNotifications === null ? (
              <span className="business-vendor-notification-count is-unavailable">!</span>
            ) : unreadNotifications ? (
              <span className="business-vendor-notification-count">{unreadNotifications > 99 ? "99+" : unreadNotifications}</span>
            ) : null}
          </Link>
          <Link className="business-vendor-market-link" href="/">Explore marketplace</Link>
          <details className="business-vendor-account-menu">
            <summary aria-label={`Account options for ${businessName}`} className="business-vendor-account-trigger">
              <span className="business-vendor-header-avatar">
                <Store aria-hidden="true" size={18} />
                <span>{initials}</span>
              </span>
              <ChevronDown aria-hidden="true" className="business-vendor-account-chevron" size={15} />
            </summary>
            <div className="business-vendor-account-popover">
              <strong>{businessName}</strong>
              <Link className="business-vendor-account-item" href="/vendor/profile">
                <UserRound aria-hidden="true" size={16} />
                Edit profile
              </Link>
              <form action={signOutAction}>
                <button className="business-vendor-account-item" type="submit">
                  <LogOut aria-hidden="true" size={16} />
                  Sign out
                </button>
              </form>
            </div>
          </details>
        </header>
        <div className="business-vendor-page-content">{children}</div>
      </div>
    </div>
  );
}
