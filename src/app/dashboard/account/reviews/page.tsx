import { Star } from "lucide-react";
import { CustomerFeaturePage } from "../customer-feature-page";

export default function ReviewsPage() {
  return (
    <CustomerFeaturePage
      title="Pending Reviews"
      eyebrow="YOUR FEEDBACK"
      description="Review products from your orders."
      emptyTitle="Product reviews aren’t available yet"
      emptyDescription="Once order reviews are supported, products waiting for your feedback will appear here."
      Icon={Star}
    />
  );
}
