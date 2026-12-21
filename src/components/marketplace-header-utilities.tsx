"use client";

import Link from "next/link";
import { Settings } from "lucide-react";
import { MarketplaceNotificationButton } from "@/components/marketplace-notification-button";

export function MarketplaceHeaderUtilities({
  signedInUser,
}: {
  signedInUser?: { dashboardHref?: string };
}) {
  if (!signedInUser) return null;

  const settingsHref = signedInUser.dashboardHref?.startsWith("/vendor")
    ? "/vendor/profile"
    : "/dashboard/account/settings";

  return (
    <div className="market-header-utilities">
      <MarketplaceNotificationButton signedInUser={signedInUser} />
      <Link
        aria-label="Open settings"
        className="market-header-settings-button"
        href={settingsHref}
      >
        <Settings aria-hidden="true" size={20} />
      </Link>
    </div>
  );
}
