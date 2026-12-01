import { ShieldAlert } from "lucide-react";
import { CustomerFeaturePage } from "../customer-feature-page";

export default function CloseAccountPage() {
  return (
    <CustomerFeaturePage
      title="Close Account"
      eyebrow="ACCOUNT & PRIVACY"
      description="Read about account closure before requesting deletion."
      emptyTitle="Self-service account closure isn’t available yet"
      emptyDescription="No closure or deletion has been requested. We’ll provide a verified, secure process before enabling this action."
      Icon={ShieldAlert}
    />
  );
}
