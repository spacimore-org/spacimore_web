import { redirect } from "next/navigation";

export default function LegacyMessagesPage(): never {
  redirect("/dashboard/account/messages");
}
