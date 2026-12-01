import { Cookie } from "lucide-react";
import { CustomerFeaturePage } from "../customer-feature-page";

export default function CookiePreferencesPage() {
  return (
    <CustomerFeaturePage
      title="Cookie Preferences"
      eyebrow="PRIVACY"
      description="Learn how SpaciMore uses cookies and manage optional preferences."
      emptyTitle="Cookie controls aren’t available yet"
      emptyDescription="This page does not change browser cookies. Preference controls will be added when consent management is available."
    Icon={Cookie}
    />
  );
}
