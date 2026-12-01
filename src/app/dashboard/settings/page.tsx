import { redirect } from "next/navigation";

export default function LegacySettingsPage(): never {
  redirect("/dashboard/account/settings");
}
