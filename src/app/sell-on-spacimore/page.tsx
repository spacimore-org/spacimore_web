import type { Metadata } from "next";
import { ArrowRight, BadgeCheck, PackageCheck, Store } from "lucide-react";
import Link from "next/link";
import { PublicInfoLayout, type PublicInfoSection } from "@/components/public-info-layout";

export const metadata: Metadata = {
  title: "Sell on SpaciMore | Reach more customers",
  description: "Learn how to register as a seller, complete verification, and list products on SpaciMore.",
};

const sections: PublicInfoSection[] = [
  {
    id: "who-can-sell",
    title: "Who can sell",
    content: (
      <p>SpaciMore currently supports individual and registered-business sellers. You’ll be asked to provide profile information for your chosen seller type and the verification details requested during registration.</p>
    ),
  },
  {
    id: "how-to-start",
    title: "How to get started",
    content: (
      <ol>
        <li>Create a seller account and verify your email address.</li>
        <li>Choose an individual or business seller profile and complete the requested details.</li>
        <li>Submit the required information for seller review.</li>
        <li>After your account is approved, add products and submit them for marketplace review.</li>
        <li>Once a product is approved and live, shoppers can discover and order it.</li>
      </ol>
    ),
  },
  {
    id: "manage-your-store",
    title: "Manage your store and orders",
    content: (
      <p>The seller workspace lets you manage your profile, product listings, inventory, and orders. Keep your product descriptions, prices, and stock accurate. Paid orders appear in your seller order list; delivery details and shared order status are managed through the marketplace’s fulfilment process.</p>
    ),
  },
  {
    id: "fees-and-payouts",
    title: "Fees and payouts",
    content: (
      <p>Any applicable fees and payout terms should be confirmed through the seller experience before you rely on them. Seller payout features are not fully connected yet, so the seller dashboard may not offer payout setup or a payout schedule. Contact <a href="mailto:support@spacimore.com?subject=Seller%20fees%20and%20payouts">support@spacimore.com</a> with questions before making business decisions based on a payout estimate.</p>
    ),
  },
  {
    id: "seller-support",
    title: "Need help with seller registration?",
    content: (
      <p>Visit the <a href="/service-center">Service Center</a> or email <a href="mailto:support@spacimore.com">support@spacimore.com</a> with your store name and the step where you need help.</p>
    ),
  },
];

export default function SellOnSpacimorePage() {
  return (
    <PublicInfoLayout
      description="Bring your products to a marketplace built to connect local businesses with shoppers."
      eyebrow="For sellers"
      sections={sections}
      title="Sell on SpaciMore"
    >
      <section aria-label="Seller registration" className="public-info-seller-cta">
        <span className="public-info-seller-icon"><Store aria-hidden="true" size={24} /></span>
        <div>
          <span className="public-info-seller-label">READY TO GET STARTED?</span>
          <h2>Set up your seller account</h2>
          <p>Register as an individual or business seller and follow the guided onboarding steps.</p>
          <Link href="/signup?role=seller">Start seller registration <ArrowRight aria-hidden="true" size={17} /></Link>
        </div>
        <span className="public-info-seller-step"><BadgeCheck aria-hidden="true" size={20} /><PackageCheck aria-hidden="true" size={20} /></span>
      </section>
    </PublicInfoLayout>
  );
}
