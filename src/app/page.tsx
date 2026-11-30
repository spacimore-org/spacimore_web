import "./marketplace.css";
import { MarketplaceHome } from "@/components/marketplace-home";
import { isAuthSessionMissingError } from "@supabase/supabase-js";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";

export default function Home() {
  return <Suspense fallback={<MarketplaceHome />}><SignedInMarketplace /></Suspense>;
}

async function SignedInMarketplace() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error && !isAuthSessionMissingError(error)) throw error;
  const user = data.user;
  if (!user) return <MarketplaceHome />;

  const firstName = typeof user.user_metadata.first_name === "string" ? user.user_metadata.first_name.trim() : "";
  const fullName = typeof user.user_metadata.full_name === "string" ? user.user_metadata.full_name.trim() : "";
  const displayName = firstName || fullName.split(/\s+/)[0] || user.email?.split("@")[0] || "User";
  const dashboardHref = user.user_metadata.account_role === "seller" && user.user_metadata.seller_type === "business"
    ? "/vendor/dashboard" : undefined;
  return <MarketplaceHome signedInUser={{ displayName, dashboardHref }} />;
}
