import { redirect } from "next/navigation";

export default function LegacyWalletPage(): never {
  redirect("/dashboard/account/overview");
}
