"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Bell } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export function MarketplaceNotificationButton({
  signedInUser,
}: {
  signedInUser?: { dashboardHref?: string };
}) {
  const [unreadCount, setUnreadCount] = useState<number | null>(signedInUser ? null : 0);
  const isSignedIn = Boolean(signedInUser);
  const notificationsHref = signedInUser
    ? signedInUser.dashboardHref?.startsWith("/vendor")
      ? "/vendor/notifications"
      : "/dashboard/account/notifications"
    : "/login";

  useEffect(() => {
    let active = true;
    if (!isSignedIn) {
      setUnreadCount(0);
      return () => { active = false; };
    }

    async function loadUnreadCount() {
      const supabase = createClient();
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError) {
        console.error("Unable to identify the shopper for mobile notifications.", authError);
        if (active) setUnreadCount(null);
        return;
      }
      if (!user) {
        if (active) setUnreadCount(0);
        return;
      }

      const { count, error } = await supabase
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("recipient_id", user.id)
        .is("read_at", null);
      if (error) {
        console.error("Unable to load unread mobile notifications.", error);
        if (active) setUnreadCount(null);
        return;
      }
      if (active) setUnreadCount(count ?? 0);
    }

    void loadUnreadCount().catch((error: unknown) => {
      console.error("Unable to load mobile notifications.", error);
      if (active) setUnreadCount(null);
    });
    return () => { active = false; };
  }, [isSignedIn]);

  const label = unreadCount === null
    ? "Notifications unavailable"
    : unreadCount
      ? `View notifications, ${unreadCount} unread`
      : "View notifications";

  return (
    <Link
      aria-label={label}
      className="market-header-notification-button"
      href={notificationsHref}
    >
      <Bell aria-hidden="true" size={20} />
      {unreadCount === null ? (
        <span aria-hidden="true" className="market-notification-count is-unavailable">!</span>
      ) : unreadCount > 0 ? (
        <span aria-hidden="true" className="market-notification-count">
          {unreadCount > 99 ? "99+" : unreadCount}
        </span>
      ) : null}
    </Link>
  );
}
