import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function getCustomerAccount() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();

  if (error) throw error;
  if (!data.user) redirect("/login");
  if (data.user.user_metadata.account_verified === false) redirect("/verify-account");
  if (data.user.user_metadata.account_role !== "buyer") redirect("/dashboard");

  const metadata = data.user.user_metadata;
  const firstName = typeof metadata.first_name === "string" ? metadata.first_name.trim() : "";
  const middleName = typeof metadata.middle_name === "string" ? metadata.middle_name.trim() : "";
  const lastName = typeof metadata.last_name === "string" ? metadata.last_name.trim() : "";
  const storedFullName = typeof metadata.full_name === "string" ? metadata.full_name.trim() : "";
  const fullName = storedFullName || [firstName, middleName, lastName].filter(Boolean).join(" ");
  const displayName = fullName || firstName || data.user.email?.split("@")[0] || "Shopper";

  return {
    supabase,
    user: data.user,
    displayName,
    fullName: fullName || displayName,
  };
}

export async function getCustomerOrders(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  limit: number,
) {
  const { data, error, count } = await supabase
    .from("orders")
    .select("id, status, payment_status, total_kobo, currency, created_at", { count: "exact" })
    .eq("buyer_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) throw error;
  return { orders: data ?? [], totalCount: count ?? 0 };
}
