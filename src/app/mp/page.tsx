import "../marketplace.css";
import "./mp.css";
import type { Metadata } from "next";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { getLiveProducts } from "@/lib/live-products-server";
import { MpMarketplace } from "@/components/mp-marketplace";
import { connection } from "next/server";

export const metadata: Metadata = {
  title: "Marketplace | SpaciMore",
  description: "Shop groceries, fashion, electronics, home goods and more on SpaciMore.",
};

export default function MpPage() {
  return (
    <Suspense fallback={<MpMarketplace />}>
      <SignedInMpMarketplace />
    </Suspense>
  );
}

async function SignedInMpMarketplace() {
  await connection();
  const supabase = await createClient();
  const [{ data }, liveProducts] = await Promise.all([supabase.auth.getUser(), getLiveProducts()]);
  const user = data.user;

  if (!user) return <MpMarketplace liveProducts={liveProducts} />;

  const firstName = typeof user.user_metadata.first_name === "string" ? user.user_metadata.first_name.trim() : "";
  const fullName = typeof user.user_metadata.full_name === "string" ? user.user_metadata.full_name.trim() : "";
  const displayName = firstName || fullName.split(/\s+/)[0] || user.email?.split("@")[0] || "User";

  return (
    <MpMarketplace
      liveProducts={liveProducts}
      signedInUser={{
        displayName,
        dashboardHref: user.user_metadata.account_role === "seller" ? "/vendor/dashboard" : "/dashboard",
      }}
    />
  );
}
