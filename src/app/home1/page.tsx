import "../marketplace.css";
import { MarketplaceHome } from "@/components/marketplace-home";
import { isAuthSessionMissingError } from "@supabase/supabase-js";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { getLiveProducts } from "@/lib/live-products-server";
import { connection } from "next/server";

export default function Home1() {
  return (
    <Suspense fallback={<MarketplaceHome />}>
      <SignedInBackupMarketplace />
    </Suspense>
  );
}

async function SignedInBackupMarketplace() {
  await connection();
  const supabase = await createClient();
  const [{ data, error }, liveProducts] = await Promise.all([
    supabase.auth.getUser(),
    getLiveProducts(),
  ]);
  if (error && !isAuthSessionMissingError(error)) throw error;

  const user = data.user;
  if (!user) return <MarketplaceHome liveProducts={liveProducts} />;

  const firstName =
    typeof user.user_metadata.first_name === "string"
      ? user.user_metadata.first_name.trim()
      : "";
  const fullName =
    typeof user.user_metadata.full_name === "string"
      ? user.user_metadata.full_name.trim()
      : "";
  const displayName =
    firstName || fullName.split(/\s+/)[0] || user.email?.split("@")[0] || "User";
  const dashboardHref =
    user.user_metadata.account_role === "seller" ? "/vendor/dashboard" : undefined;

  return (
    <MarketplaceHome
      liveProducts={liveProducts}
      signedInUser={{ displayName, dashboardHref }}
    />
  );
}
