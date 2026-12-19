import { isAuthSessionMissingError } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type OperationsPermission =
  | "shipments.read"
  | "shipments.manage"
  | "shipments.address.read"
  | "warehousing.read"
  | "warehousing.manage"
  | "warehousing.pricing.manage";

export async function requireOperationsPermission(permission: OperationsPermission) {
  const supabase = await createClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError && !isAuthSessionMissingError(authError)) throw authError;
  if (!authData.user) redirect("/login");

  const { data: allowed, error: permissionError } = await supabase.rpc("admin_has_permission", {
    p_permission: permission,
  });
  if (permissionError) throw permissionError;
  if (allowed !== true) redirect("/dashboard");

  return supabase;
}
