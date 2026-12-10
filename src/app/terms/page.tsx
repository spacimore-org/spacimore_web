import type { Metadata } from "next";
import { PublicInfoLayout, type PublicInfoSection } from "@/components/public-info-layout";

export const metadata: Metadata = {
  title: "Terms and Conditions | SpaciMore",
  description: "The terms for using SpaciMore accounts, marketplace listings, orders, and seller services.",
};

const sections: PublicInfoSection[] = [
  {
    id: "using-spacimore",
    title: "Using SpaciMore",
    content: (
      <p>SpaciMore provides online marketplace experiences for shoppers and sellers. By using the service, you agree to use it lawfully, provide accurate information, and follow these terms and any policies that apply to the feature you use.</p>
    ),
  },
  {
    id: "accounts-and-security",
    title: "Accounts and security",
    content: (
      <p>You are responsible for keeping your sign-in details secure and for activity carried out through your account. Keep your contact information current and tell us promptly if you believe your account has been accessed without permission. We may restrict access when needed to protect users, investigate misuse, or comply with law.</p>
    ),
  },
  {
    id: "marketplace-listings",
    title: "Marketplace listings",
    content: (
      <p>Products may be offered by independent sellers or by SpaciMore. Sellers are responsible for the accuracy and legality of their listings and for fulfilling accepted orders. Product availability, descriptions, and prices can change; a listing is not a guarantee that an item will remain available.</p>
    ),
  },
  {
    id: "orders-and-payments",
    title: "Orders and payments",
    content: (
      <p>Checkout displays the order total and delivery fee before payment. Payments are processed through Paystack, and SpaciMore verifies payment status before treating an order as paid. Do not send payment credentials or one-time codes to a seller or support agent. Order status and delivery details are available from your account when signed in.</p>
    ),
  },
  {
    id: "delivery-returns",
    title: "Delivery, returns, and order help",
    content: (
      <p>Delivery arrangements and progress are shown for each order when available. If an order has a problem, contact <a href="mailto:support@spacimore.com">support@spacimore.com</a>. See our <a href="/return-policy">Return Policy</a> for the current process. The availability of a support review does not guarantee a return or refund.</p>
    ),
  },
  {
    id: "seller-terms",
    title: "Selling on SpaciMore",
    content: (
      <p>Sellers must provide accurate account, store, product, and verification information. Seller profiles and products may require review before a store or listing is approved. Sellers must follow applicable laws and must not list prohibited, counterfeit, unsafe, or misleading items. Seller tools, payouts, and other features may vary as the platform develops.</p>
    ),
  },
  {
    id: "acceptable-use",
    title: "Acceptable use",
    content: (
      <p>You may not misuse the service, interfere with its security, impersonate another person, submit fraudulent information, or use SpaciMore to violate another person’s rights or applicable law. We may investigate suspected violations and take appropriate action.</p>
    ),
  },
  {
    id: "changes-and-contact",
    title: "Changes and contact",
    content: (
      <p>We may update these terms as our services change. Continued use after an update means you accept the revised terms to the extent allowed by applicable law. Questions can be sent to <a href="mailto:support@spacimore.com">support@spacimore.com</a>.</p>
    ),
  },
];

export default function TermsPage() {
  return (
    <PublicInfoLayout
      description="These terms explain the basic rules for using SpaciMore as a shopper, seller, or visitor."
      eyebrow="Using our marketplace"
      lastUpdated="December 10, 2026"
      sections={sections}
      title="Terms & Conditions"
    />
  );
}
