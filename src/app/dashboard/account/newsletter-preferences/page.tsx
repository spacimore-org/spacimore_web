import { Mail } from "lucide-react";
import { CustomerFeaturePage } from "../customer-feature-page";

export default function NewsletterPreferencesPage() {
  return (
    <CustomerFeaturePage
      title="Newsletter Preferences"
      eyebrow="COMMUNICATIONS"
      description="Manage the marketing emails you receive from SpaciMore."
      emptyTitle="Email preferences aren’t available yet"
      emptyDescription="Preference controls will appear here when customer newsletter subscriptions are supported."
      Icon={Mail}
    />
  );
}
