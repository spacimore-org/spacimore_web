import { isAuthSessionMissingError } from "@supabase/supabase-js";
import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { BusinessVendorWorkspace } from "@/components/business-vendor-workspace";
import { createClient } from "@/lib/supabase/server";

async function BusinessVendorWorkspaceGate({ children }: { children: ReactNode }) {
  await connection();
  const supabase = await createClient();
  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError && !isAuthSessionMissingError(authError)) throw authError;
  if (!auth.user || auth.user.user_metadata.account_role !== "seller") return children;

  const { data: profile, error: profileError } = await supabase
    .from("vendor_profiles")
    .select("seller_type, business_name")
    .eq("user_id", auth.user.id)
    .maybeSingle();
  if (profileError) throw profileError;

  const businessName = profile?.business_name?.trim();
  if (profile?.seller_type !== "business" || !businessName) return children;

  return <BusinessVendorWorkspace businessName={businessName}>{children}</BusinessVendorWorkspace>;
}

export default function VendorLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<div className="business-vendor-loading" role="status">Loading seller workspace...</div>}>
      <BusinessVendorWorkspaceGate>{children}</BusinessVendorWorkspaceGate>
    </Suspense>
  );
}
