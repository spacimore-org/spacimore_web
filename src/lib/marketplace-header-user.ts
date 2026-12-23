import { createClient } from "@/lib/supabase/server";
import { connection } from "next/server";

export type MarketplaceHeaderUser = {
  displayName: string;
  dashboardHref: string;
};

export async function getMarketplaceHeaderUser(): Promise<MarketplaceHeaderUser | undefined> {
  await connection();
  const supabase = await createClient();
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw sessionError;
  if (!sessionData.session) return undefined;

  const { data, error } = await supabase.auth.getUser();
  if (error) throw error;

  const user = data.user;
  if (!user) return undefined;

  const firstName = typeof user.user_metadata.first_name === "string"
    ? user.user_metadata.first_name.trim()
    : "";
  const fullName = typeof user.user_metadata.full_name === "string"
    ? user.user_metadata.full_name.trim()
    : "";

  return {
    displayName: firstName || fullName.split(/\s+/)[0] || user.email?.split("@")[0] || "User",
    dashboardHref: user.user_metadata.account_role === "seller" ? "/vendor/dashboard" : "/dashboard",
  };
}
