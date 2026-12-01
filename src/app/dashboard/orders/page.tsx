import { redirect } from "next/navigation";

export default function LegacyOrdersPage(): never {
  redirect("/dashboard/account/orders");
}
