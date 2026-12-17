"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeft,
  Boxes,
  CreditCard,
  History,
  LayoutDashboard,
  PackageCheck,
  Truck,
  Warehouse,
} from "lucide-react";
import type { ReactNode } from "react";
import type { MerchantPlanKey } from "@/lib/merchant-plans";
import "./merchant-studio.css";
import "./merchant-studio-shell.css";

export function MerchantStudioShell({
  children,
  planKey,
}: {
  children: ReactNode;
  planKey: MerchantPlanKey | null;
}) {
  const pathname = usePathname();
  const onOverview = pathname === "/vendor/merchant-studio";
  const hasSectionHeading = [
    "/vendor/merchant-studio/subscription",
    "/vendor/merchant-studio/warehousing",
    "/vendor/merchant-studio/inventory",
    "/vendor/merchant-studio/fulfilment",
    "/vendor/merchant-studio/activity",
    "/vendor/merchant-studio/inbound",
    "/vendor/merchant-studio/distribution",
  ].includes(pathname);
  const hasWarehousing = planKey !== null;
  const hasInbound = planKey === "premium";
  const hasDistribution = planKey === "full" || planKey === "premium";

  return (
    <div className="merchant-studio-shell">
      <aside aria-label="Merchant Studio navigation" className="merchant-studio-sidebar">
        <Link aria-label="Merchant Studio home" className="merchant-studio-brand" href="/vendor/merchant-studio">
          <Image alt="SpaciMore" height={55} priority src="/header.png" width={172} />
          <span>MERCHANT STUDIO</span>
        </Link>

        <nav aria-label="Merchant Studio">
          <Link
            aria-current={onOverview ? "page" : undefined}
            className={`merchant-studio-nav-link${onOverview ? " is-active" : ""}`}
            href="/vendor/merchant-studio"
          >
            <LayoutDashboard aria-hidden="true" size={18} />
            <span>Overview</span>
          </Link>
          <Link
            aria-current={pathname === "/vendor/merchant-studio/subscription" ? "page" : undefined}
            className={`merchant-studio-nav-link${pathname === "/vendor/merchant-studio/subscription" ? " is-active" : ""}`}
            href="/vendor/merchant-studio/subscription"
          >
            <CreditCard aria-hidden="true" size={18} />
            <span>My Subscription</span>
          </Link>
          {hasWarehousing ? (
            <>
              <Link className={`merchant-studio-nav-link${pathname === "/vendor/merchant-studio/warehousing" ? " is-active" : ""}`} href="/vendor/merchant-studio/warehousing">
                <Warehouse aria-hidden="true" size={18} /><span>Warehousing &amp; Fulfilment</span>
              </Link>
              <Link className={`merchant-studio-nav-link${pathname === "/vendor/merchant-studio/inventory" ? " is-active" : ""}`} href="/vendor/merchant-studio/inventory">
                <Boxes aria-hidden="true" size={18} /><span>My Inventory</span>
              </Link>
              {hasInbound ? (
                <Link className={`merchant-studio-nav-link${pathname === "/vendor/merchant-studio/inbound" ? " is-active" : ""}`} href="/vendor/merchant-studio/inbound">
                  <PackageCheck aria-hidden="true" size={18} /><span>Inbound Shipments</span>
                </Link>
              ) : null}
              <Link className={`merchant-studio-nav-link${pathname === "/vendor/merchant-studio/fulfilment" ? " is-active" : ""}`} href="/vendor/merchant-studio/fulfilment">
                <Truck aria-hidden="true" size={18} /><span>Fulfilment Orders</span>
              </Link>
              {hasDistribution ? (
                <Link className={`merchant-studio-nav-link${pathname === "/vendor/merchant-studio/distribution" ? " is-active" : ""}`} href="/vendor/merchant-studio/distribution">
                  <Warehouse aria-hidden="true" size={18} /><span>Hub Distribution</span>
                </Link>
              ) : null}
              <Link className={`merchant-studio-nav-link${pathname === "/vendor/merchant-studio/activity" ? " is-active" : ""}`} href="/vendor/merchant-studio/activity">
                <History aria-hidden="true" size={18} /><span>Activity History</span>
              </Link>
            </>
          ) : null}
        </nav>
      </aside>

      <div className="merchant-studio-workspace">
        <header className="merchant-studio-topbar">
          <span>MERCHANT WORKSPACE</span>
          <strong>Merchant Studio</strong>
        </header>
        <div className="merchant-studio-page-content">
          {!hasSectionHeading ? (
            <Link className="merchant-studio-back-link" href="/vendor/dashboard">
              <ArrowLeft aria-hidden="true" size={18} />
              <span>Back to Vendor Dashboard</span>
            </Link>
          ) : null}
          {children}
        </div>
      </div>
    </div>
  );
}
