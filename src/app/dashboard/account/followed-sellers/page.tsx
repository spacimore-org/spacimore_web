import { Store } from "lucide-react";
import { CustomerFeaturePage } from "../customer-feature-page";

export default function FollowedSellersPage() {
  return (
    <CustomerFeaturePage
      title="Followed Sellers"
      eyebrow="YOUR STORES"
      description="Keep up with the sellers and stores you follow."
      emptyTitle="Seller following isn’t available yet"
      emptyDescription="Followed stores will be listed here once seller-follow features are available."
      Icon={Store}
      actionLabel="Explore the marketplace"
    />
  );
}
