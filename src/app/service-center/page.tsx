import type { Metadata } from "next";
import { PublicInfoLayout, type PublicInfoSection } from "@/components/public-info-layout";

export const metadata: Metadata = {
  title: "Service Center | SpaciMore",
  description: "Find help with SpaciMore accounts, orders, delivery, returns, and seller onboarding.",
};

const sections: PublicInfoSection[] = [
  {
    id: "shopping-and-orders",
    title: "Shopping and orders",
    content: (
      <>
        <details>
          <summary>Where can I see my order status?</summary>
          <p>Sign in to your shopper account and open Orders to see available payment and delivery updates. If you need help, email <a href="mailto:support@spacimore.com?subject=Order%20support">support@spacimore.com</a> with your order number.</p>
        </details>
        <details>
          <summary>What if my payment or order looks wrong?</summary>
          <p>Do not pay a seller outside the checkout flow. Contact support with your order reference and a description of the issue. Never share a card number, password, or one-time code.</p>
        </details>
        <details>
          <summary>How do I request a return or refund?</summary>
          <p>There is not yet a self-service return or refund request in the app. Please read our <a href="/return-policy">Return Policy</a> and contact support before sending anything back.</p>
        </details>
      </>
    ),
  },
  {
    id: "account-help",
    title: "Account help",
    content: (
      <>
        <details>
          <summary>How do I reset my password?</summary>
          <p>Request a password reset email from the <a href="/forgot-password">forgot password page</a>. Open the link in your email to choose a new password. If the link brings you to the wrong page or has expired, contact support.</p>
        </details>
        <details>
          <summary>How do I keep my account safe?</summary>
          <p>Use a unique password and never share your password or sign-in verification code. If you see activity you do not recognize, email <a href="mailto:support@spacimore.com?subject=Account%20security">support@spacimore.com</a>.</p>
        </details>
      </>
    ),
  },
  {
    id: "seller-help",
    title: "Selling on SpaciMore",
    content: (
      <>
        <details>
          <summary>How do I start selling?</summary>
          <p>Read the <a href="/sell-on-spacimore">Sell on SpaciMore</a> guide and start a seller registration from there.</p>
        </details>
        <details>
          <summary>Why is my product not visible?</summary>
          <p>New vendor products may need marketplace review before they become visible to shoppers. Check your seller dashboard for the product status.</p>
        </details>
      </>
    ),
  },
  {
    id: "contact-support",
    title: "Still need help?",
    content: (
      <p>Email <a href="mailto:support@spacimore.com">support@spacimore.com</a> with a short description of the issue. Our <a href="/contact">Contact Us page</a> explains what to include with your request.</p>
    ),
  },
];

export default function ServiceCenterPage() {
  return (
    <PublicInfoLayout
      description="Quick answers and the right next step for common shopping, account, and seller questions."
      eyebrow="SpaciMore help"
      sections={sections}
      title="Service Center"
    />
  );
}
