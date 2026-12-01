import { Clock3 } from "lucide-react";
import { CustomerFeaturePage } from "../customer-feature-page";

export default function RecentlyViewedPage() {
  return (
    <CustomerFeaturePage
      title="Recently Viewed"
      eyebrow="YOUR BROWSING"
      description="Pick up where you left off and revisit products."
      emptyTitle="Recently viewed products aren’t available yet"
      emptyDescription="SpaciMore does not currently save browsing history to your account."
      Icon={Clock3}
      actionLabel="Browse products"
    />
  );
}
