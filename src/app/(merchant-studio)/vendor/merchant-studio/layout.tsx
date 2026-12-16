import type { ReactNode } from "react";
import { MerchantStudioShell } from "@/components/merchant-studio-shell";
import { getMerchantStudioWorkspace } from "@/lib/merchant-studio";

export default async function MerchantStudioLayout({ children }: { children: ReactNode }) {
  const { subscription } = await getMerchantStudioWorkspace();
  return (
    <MerchantStudioShell planKey={subscription?.status === "active" ? subscription.planKey : null}>
      {children}
    </MerchantStudioShell>
  );
}
