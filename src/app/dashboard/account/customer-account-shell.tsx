"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import {
  ChevronLeft,
  Clock3,
  Cookie,
  Bell,
  Heart,
  LayoutDashboard,
  LogOut,
  Mail,
  MapPin,
  Menu,
  MessageCircle,
  Package,
  ShieldAlert,
  Settings,
  Star,
  Store,
  TicketPercent,
  ShoppingCart,
  X,
  Wallet,
} from "lucide-react";
import { signOutAction } from "@/app/actions";
import { BrandLink } from "@/components/brand-link";

const navItems = [
  { href: "/dashboard/account/overview", label: "Overview", Icon: LayoutDashboard },
  { href: "/dashboard/account/orders", label: "Orders", Icon: Package },
  { href: "/dashboard/account/notifications", label: "Notifications", Icon: Bell },
  { href: "/dashboard/account/wallet", label: "Wallet", Icon: Wallet },
  { href: "/dashboard/account/messages", label: "Inbox", Icon: MessageCircle },
  { href: "/dashboard/account/reviews", label: "Pending Reviews", Icon: Star },
  { href: "/dashboard/account/vouchers", label: "Voucher", Icon: TicketPercent },
  { href: "/dashboard/account/wishlist", label: "Wishlist", Icon: Heart },
  { href: "/dashboard/account/followed-sellers", label: "Followed Sellers", Icon: Store },
  { href: "/dashboard/account/recently-viewed", label: "Recently Viewed", Icon: Clock3 },
  { href: "/dashboard/account/settings", label: "Account Management", Icon: Settings },
  { href: "/dashboard/account/addresses", label: "Address Book", Icon: MapPin },
  { href: "/dashboard/account/newsletter-preferences", label: "Newsletter Preferences", Icon: Mail },
  { href: "/dashboard/account/cookie-preferences", label: "Cookie Preferences", Icon: Cookie },
  { href: "/dashboard/account/close-account", label: "Close Account", Icon: ShieldAlert },
];

export default function CustomerAccountShell({
  children,
  displayName,
  email,
  unreadNotifications,
}: {
  children: ReactNode;
  displayName: string;
  email: string;
  unreadNotifications: number | null;
}) {
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const initials = displayName
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
  const currentPage = navItems.find(({ href }) => href === pathname)?.label ?? "Overview";

  return (
    <div className="account-layout">
      {sidebarOpen && (
        <button
          aria-label="Close account menu"
          className="account-backdrop"
          onClick={() => setSidebarOpen(false)}
          type="button"
        />
      )}
      <aside className={`account-sidebar${sidebarOpen ? " is-open" : ""}`}>
        <div className="account-sidebar-brand">
          <BrandLink className="sidebar-brand" />
          <button aria-label="Close menu" className="account-icon-button account-sidebar-close" onClick={() => setSidebarOpen(false)} type="button">
            <X aria-hidden="true" size={20} />
          </button>
        </div>
        <div className="account-sidebar-profile">
          <span className="account-avatar">{initials}</span>
          <span className="account-sidebar-profile-copy">
            <strong>{displayName}</strong>
            <small>{email}</small>
          </span>
        </div>
        <nav aria-label="Customer account" className="account-nav">
          <span className="account-nav-heading">ACCOUNT MENU</span>
          {navItems.map(({ href, label, Icon }) => (
            <Link
              aria-current={pathname === href ? "page" : undefined}
              className={`account-nav-link${pathname === href ? " is-active" : ""}${href.endsWith("/close-account") ? " account-close-link" : ""}`}
              href={href}
              key={href}
              onClick={() => setSidebarOpen(false)}
            >
              <Icon aria-hidden="true" size={19} />
              {label}
            </Link>
          ))}
        </nav>
        <div className="account-sidebar-footer">
          <Link className="account-nav-link" href="/dashboard">
            <ChevronLeft aria-hidden="true" size={19} />
            Continue shopping
          </Link>
          <form action={signOutAction}>
            <button className="account-nav-link account-signout" type="submit">
              <LogOut aria-hidden="true" size={19} />
              Logout
            </button>
          </form>
        </div>
      </aside>
      <div className="account-wrapper">
        <header className="account-header">
          <button aria-label="Open account menu" className="account-icon-button account-menu-toggle" onClick={() => setSidebarOpen(true)} type="button">
            <Menu aria-hidden="true" size={22} />
          </button>
          <div className="account-header-title">
            <span>MY ACCOUNT</span>
            <strong>{currentPage}</strong>
          </div>
          <Link aria-label="Go to shopping cart" className="account-cart-link" href="/mp/cart">
            <ShoppingCart aria-hidden="true" size={19} />
            <span>Cart</span>
          </Link>
          <Link
            aria-label={unreadNotifications === null
              ? "Notifications unavailable"
              : unreadNotifications ? `Notifications, ${unreadNotifications} unread` : "Notifications"}
            className="account-header-notifications"
            href="/dashboard/account/notifications"
            title="Notifications"
          >
            <Bell aria-hidden="true" size={19} />
            {unreadNotifications === null ? (
              <span aria-hidden="true" className="account-notification-count is-unavailable">!</span>
            ) : unreadNotifications ? (
              <span className="account-notification-count">{unreadNotifications > 99 ? "99+" : unreadNotifications}</span>
            ) : null}
          </Link>
          <span aria-label={`${displayName} account`} className="account-header-avatar">{initials}</span>
        </header>
        <main className="account-main">{children}</main>
      </div>
    </div>
  );
}
