import { Heart } from "lucide-react";
import { CustomerFeaturePage } from "../customer-feature-page";

export default function WishlistPage() {
  return (
    <CustomerFeaturePage
      title="Wishlist"
      eyebrow="SAVED PRODUCTS"
      description="Keep the products you love together."
      emptyTitle="Wishlist isn’t available yet"
      emptyDescription="Saved products will appear here when wishlist support is added to SpaciMore."
      Icon={Heart}
      actionLabel="Browse products"
    />
  );
}
