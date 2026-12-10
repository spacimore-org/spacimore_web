import { Bell, LogOut, Store } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { signOutAction } from "@/app/actions";
import { BusinessVendorNavigation, BusinessVendorPageTitle } from "@/components/business-vendor-navigation";
import "./business-vendor-workspace.css";

export function BusinessVendorWorkspace({
  businessName,
  children,
}: {
  businessName: string;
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
          <Link aria-label="View business notifications" className="business-vendor-notifications" href="/vendor/dashboard#vendor-notifications">
            <Bell aria-hidden="true" size={18} />
          </Link>
          <Link className="business-vendor-market-link" href="/">Explore marketplace</Link>
          <form action={signOutAction}>
            <button className="business-vendor-signout" type="submit"><LogOut aria-hidden="true" size={17} /> Sign out</button>
          </form>
          <span aria-label={`${businessName} account`} className="business-vendor-header-avatar" role="img"><Store aria-hidden="true" size={18} /><span>{initials}</span></span>
        </header>
        <div className="business-vendor-page-content">{children}</div>
      </div>
    </div>
  );
}
