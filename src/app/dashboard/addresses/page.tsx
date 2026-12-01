import { redirect } from "next/navigation";

export default function LegacyAddressesPage(): never {
  redirect("/dashboard/account/addresses");
}
