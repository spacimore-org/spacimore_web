import { getCustomerAccount } from "@/lib/customer-account";
import CustomerAccountShell from "./customer-account-shell";
import "./account-layout.css";

export const instant = false;

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const { user, displayName } = await getCustomerAccount();
  return (
    <CustomerAccountShell displayName={displayName} email={user.email ?? ""}>
      {children}
    </CustomerAccountShell>
  );
}
