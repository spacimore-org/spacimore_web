"use client";

import {
  BookOpen,
  ChartNoAxesCombined,
  ChevronDown,
  CircleHelp,
  House,
  Megaphone,
  Menu,
  Package,
  RotateCcw,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Store,
  Users,
  Wallet,
  Warehouse,
  X,
  type LucideIcon,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

type NavigationItem = {
  label: string;
  href?: string;
  primary?: boolean;
};

type NavigationSection = {
  label: string;
  Icon: LucideIcon;
  items: NavigationItem[];
};

const navigation: NavigationSection[] = [
  {
    label: "Business Dashboard",
    Icon: House,
    items: [
      { label: "Business overview", href: "/vendor/dashboard", primary: true },
      { label: "Revenue summary" },
      { label: "Sales performance" },
      { label: "Total orders", href: "/vendor/orders" },
      { label: "Product performance", href: "/vendor/dashboard#vendor-performance" },
      { label: "Business notifications", href: "/vendor/notifications" },
      { label: "Seller recommendations", href: "/vendor/dashboard#vendor-recommendations" },
    ],
  },
  {
    label: "Product Catalogue",
    Icon: Package,
    items: [
      { label: "Manage products", href: "/vendor/products/manage", primary: true },
      { label: "Add products", href: "/vendor/products/addproduct" },
      { label: "Bulk product upload" },
      { label: "Bulk product editing" },
      { label: "Product catalogue", href: "/vendor/products/manage" },
      { label: "Product variations", href: "/vendor/products/manage" },
      { label: "Product pricing", href: "/vendor/products/manage" },
      { label: "Product approval", href: "/vendor/products/manage?status=pending" },
      { label: "Product quality score" },
      { label: "Product performance", href: "/vendor/dashboard#vendor-performance" },
    ],
  },
  {
    label: "Order Management",
    Icon: ShoppingCart,
    items: [
      { label: "All orders", href: "/vendor/orders", primary: true },
      { label: "New orders" },
      { label: "Pending orders" },
      { label: "Processing orders" },
      { label: "Ready to ship" },
      { label: "Shipped orders" },
      { label: "Delivered orders" },
      { label: "Cancelled orders" },
      { label: "Bulk order processing" },
      { label: "Invoices and shipping labels" },
      { label: "Order history", href: "/vendor/orders" },
    ],
  },
  {
    label: "Returns Management",
    Icon: RotateCcw,
    items: [
      { label: "Return requests" },
      { label: "Manage returns" },
      { label: "Bulk returns" },
      { label: "Return status" },
      { label: "Refund records" },
      { label: "Disputes" },
    ],
  },
  {
    label: "Inventory & Warehouses",
    Icon: Warehouse,
    items: [
      { label: "Inventory overview", href: "/vendor/merchant-studio/inventory" },
      { label: "Warehousing & fulfilment", href: "/vendor/merchant-studio/warehousing" },
      { label: "Stock management", href: "/vendor/products/manage" },
      { label: "Low stock alerts" },
      { label: "Out-of-stock products" },
      { label: "Warehouse management" },
      { label: "Multiple pickup locations" },
      { label: "Stock transfers" },
      { label: "Stock allocation" },
      { label: "Inventory reports" },
    ],
  },
  {
    label: "Promotions & Advertising",
    Icon: Megaphone,
    items: [
      { label: "Campaign management" },
      { label: "Upcoming campaigns" },
      { label: "Active campaigns" },
      { label: "Sponsored products" },
      { label: "Advertising reports" },
      { label: "Promotional pricing" },
      { label: "Campaign participation" },
    ],
  },
  {
    label: "Finance & Accounting",
    Icon: Wallet,
    items: [
      { label: "Wallet", href: "/vendor/wallet", primary: true },
      { label: "Account statements" },
      { label: "Sales transactions" },
      { label: "Commission statements" },
      { label: "Shipping deductions" },
      { label: "Payment settlements" },
      { label: "Bank account management" },
      { label: "Financial reports" },
      { label: "Download statements" },
    ],
  },
  {
    label: "Merchant Studio",
    Icon: Store,
    items: [
      { label: "Plans & subscriptions", href: "/vendor/merchant-studio", primary: true },
      { label: "Merchant operations", href: "/vendor/merchant-studio/warehousing" },
    ],
  },
  {
    label: "Business Store Management",
    Icon: Store,
    items: [
      { label: "Store profile", href: "/vendor/profile", primary: true },
      { label: "Business information", href: "/vendor/profile#vendor-identity" },
      { label: "Store branding" },
      { label: "Store contact details", href: "/vendor/profile#vendor-contact" },
      { label: "Store status", href: "/vendor/profile#vendor-identity" },
      { label: "Holiday mode" },
    ],
  },
  {
    label: "Business Performance",
    Icon: ChartNoAxesCombined,
    items: [
      { label: "Seller score" },
      { label: "Sales analytics" },
      { label: "Order fulfilment score" },
      { label: "Cancellation rate" },
      { label: "Product performance", href: "/vendor/dashboard#vendor-performance" },
      { label: "Returns performance" },
      { label: "Customer ratings" },
    ],
  },
  {
    label: "Staff & Permissions",
    Icon: Users,
    items: [
      { label: "Staff accounts" },
      { label: "Invite employees" },
      { label: "User roles" },
      { label: "Access permissions" },
      { label: "Activity logs" },
    ],
  },
  {
    label: "Business Learning",
    Icon: BookOpen,
    items: [
      { label: "Seller Academy" },
      { label: "Training modules" },
      { label: "Product management" },
      { label: "Order management" },
      { label: "Promotions training" },
      { label: "Seller policies" },
    ],
  },
  {
    label: "Business Support",
    Icon: CircleHelp,
    items: [
      { label: "Raise a claim" },
      { label: "Support tickets" },
      { label: "Claim history" },
      { label: "Business assistance", href: "/vendor/support", primary: true },
      { label: "Help centre", href: "/vendor/support" },
    ],
  },
  {
    label: "Business Settings",
    Icon: Settings,
    items: [
      { label: "Company information", href: "/vendor/profile#vendor-identity" },
      { label: "CAC documentation", href: "/vendor/profile#vendor-identity" },
      { label: "Tax information" },
      { label: "Representative details", href: "/vendor/profile#vendor-business-contact" },
      { label: "Bank details" },
      { label: "Security" },
      { label: "Notifications", href: "/vendor/notifications" },
    ],
  },
];

function matchesRoute(pathname: string, href: string) {
  const route = href.split(/[?#]/)[0];
  if (route === "/vendor/products/manage") return pathname.startsWith("/vendor/products");
  if (route === "/vendor/orders") return pathname.startsWith("/vendor/orders");
  return pathname === route;
}

export function BusinessVendorNavigation({ businessName }: { businessName: string }) {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const initials = businessName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase() || "B";

  return (
    <>
      <button
        aria-controls="business-vendor-sidebar"
        aria-expanded={isOpen}
        aria-label={isOpen ? "Close business navigation" : "Open business navigation"}
        className="business-vendor-menu-toggle"
        onClick={() => setIsOpen((open) => !open)}
        type="button"
      >
        {isOpen ? <X aria-hidden="true" size={21} /> : <Menu aria-hidden="true" size={21} />}
      </button>
      {isOpen ? (
        <button
          aria-label="Close business navigation"
          className="business-vendor-backdrop"
          onClick={() => setIsOpen(false)}
          type="button"
        />
      ) : null}
      <aside
        aria-label="Business seller navigation"
        className={`business-vendor-sidebar${isOpen ? " is-open" : ""}`}
        id="business-vendor-sidebar"
        onKeyDown={(event) => {
          if (event.key === "Escape") setIsOpen(false);
        }}
      >
        <Link aria-label="Go to SpaciMore home" className="business-vendor-brand" href="/" onClick={() => setIsOpen(false)}>
          <Image alt="SpaciMore" height={110} priority src="/header.png" width={344} />
        </Link>
        <div className="business-vendor-store">
          <span aria-hidden="true" className="business-vendor-avatar">{initials}</span>
          <span><strong>{businessName}</strong><small>Business account</small></span>
        </div>
        <nav aria-label="Business workspace" className="business-vendor-nav">
          <span className="business-vendor-nav-label">BUSINESS WORKSPACE</span>
          {navigation.map(({ label, Icon, items }) => {
            const sectionIsActive = items.some((item) => item.primary && item.href && matchesRoute(pathname, item.href));
            return (
              <details className={`business-vendor-nav-section${sectionIsActive ? " is-current" : ""}`} key={label} open={sectionIsActive}>
                <summary>
                  <Icon aria-hidden="true" size={18} />
                  <span>{label}</span>
                  <ChevronDown aria-hidden="true" className="business-vendor-nav-chevron" size={15} />
                </summary>
                <div className="business-vendor-nav-children">
                  {items.map(({ label: itemLabel, href, primary }) => {
                    if (!href) {
                      return (
                        <span aria-disabled="true" className="business-vendor-nav-disabled" key={itemLabel}>
                          {itemLabel}<small>Coming soon</small>
                        </span>
                      );
                    }
                    const active = Boolean(primary && matchesRoute(pathname, href));
                    return (
                      <Link
                        aria-current={active ? "page" : undefined}
                        className={`business-vendor-nav-link${active ? " is-active" : ""}`}
                        href={href}
                        key={itemLabel}
                        onClick={() => setIsOpen(false)}
                      >
                        {itemLabel}
                      </Link>
                    );
                  })}
                </div>
              </details>
            );
          })}
        </nav>
        <footer className="business-vendor-sidebar-footer">
          <span className="business-vendor-sidebar-status"><ShieldCheck aria-hidden="true" size={16} /> Business workspace</span>
          <Link href="/" onClick={() => setIsOpen(false)}>Explore marketplace</Link>
        </footer>
      </aside>
    </>
  );
}

export function BusinessVendorPageTitle() {
  const pathname = usePathname();
  if (pathname === "/vendor/merchant-studio") return <>Merchant Studio</>;
  if (pathname === "/vendor/wallet") return <>Business wallet</>;
  if (pathname.startsWith("/vendor/products")) return <>Product catalogue</>;
  if (pathname.startsWith("/vendor/orders")) return <>Order management</>;
  if (pathname.startsWith("/vendor/profile")) return <>Business store management</>;
  if (pathname.startsWith("/vendor/support")) return <>Business support</>;
  return <>Business dashboard</>;
}
