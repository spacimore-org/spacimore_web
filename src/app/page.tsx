import "./marketplace.css";
import { MarketplaceHome } from "@/components/marketplace-home";
import { isAuthApiError } from "@supabase/auth-js";
import { isAuthSessionMissingError } from "@supabase/supabase-js";
import { Suspense } from "react";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getLiveProducts } from "@/lib/live-products-server";

export default function Home() {
  return <Suspense fallback={<MarketplaceHome />}><SignedInMarketplace /></Suspense>;
}

async function SignedInMarketplace() {
  await connection();
  const supabase = await createClient();
  const [{ data, error }, liveProducts] = await Promise.all([supabase.auth.getUser(), getLiveProducts()]);
  const isStaleRefreshToken = isAuthApiError(error) && error.code === "refresh_token_not_found";
  if (error && !isAuthSessionMissingError(error) && !isStaleRefreshToken) throw error;
  const user = isStaleRefreshToken ? null : data.user;
  if (!user) return <MarketplaceHome liveProducts={liveProducts} />;

  const firstName = typeof user.user_metadata.first_name === "string" ? user.user_metadata.first_name.trim() : "";
  const fullName = typeof user.user_metadata.full_name === "string" ? user.user_metadata.full_name.trim() : "";
  const displayName = firstName || fullName.split(/\s+/)[0] || user.email?.split("@")[0] || "User";
  const dashboardHref = user.user_metadata.account_role === "seller"
    ? "/vendor/dashboard"
    : undefined;
  return <MarketplaceHome liveProducts={liveProducts} signedInUser={{ displayName, dashboardHref }} />;
}
