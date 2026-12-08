import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { WishlistContent } from "@/components/wishlist-content";

export default function WishlistPage() {
  return (
    <div>
      <header className="account-page-heading">
        <div>
          <span className="account-page-eyebrow">SAVED PRODUCTS</span>
          <h1>Wishlist</h1>
          <p>Keep the products you love together.</p>
        </div>
        <Link className="overview-shop-button" href="/mp">Browse products <ArrowRight aria-hidden="true" size={16} /></Link>
      </header>
      <section aria-label="Saved products" className="account-panel">
        <WishlistContent />
      </section>
    </div>
  );
}
