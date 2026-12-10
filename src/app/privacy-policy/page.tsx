import type { Metadata } from "next";
import { PublicInfoLayout, type PublicInfoSection } from "@/components/public-info-layout";

export const metadata: Metadata = {
  title: "Privacy Notice | SpaciMore",
  description: "Learn what information SpaciMore collects, how it is used, and the choices available to you.",
};

const sections: PublicInfoSection[] = [
  {
    id: "information-we-collect",
    title: "Information we collect",
    content: (
      <>
        <p>We collect information you provide when you create or manage an account, contact support, place an order, or apply to sell on SpaciMore.</p>
        <ul>
          <li>Account details such as your name, email address, phone number, and account preferences.</li>
          <li>Order details, items purchased, delivery address, payment reference, and order status.</li>
          <li>Seller profile details and, when needed for seller verification, identity or business documents.</li>
          <li>Messages and information you choose to include when contacting our support team.</li>
          <li>Technical information needed to operate and protect your account, such as session and security data.</li>
        </ul>
      </>
    ),
  },
  {
    id: "how-we-use-information",
    title: "How we use information",
    content: (
      <>
        <p>We use information to provide and improve the marketplace and the services you request. This includes:</p>
        <ul>
          <li>Creating accounts, confirming identity where required, and keeping accounts secure.</li>
          <li>Processing orders, confirming payments, coordinating delivery, and providing order support.</li>
          <li>Reviewing seller applications and product listings.</li>
          <li>Responding to questions, preventing fraud or misuse, and meeting legal obligations.</li>
        </ul>
      </>
    ),
  },
  {
    id: "payments-and-orders",
    title: "Payments and orders",
    content: (
      <p>Payments are handled through Paystack. SpaciMore stores transaction references and payment status to verify and manage orders. Sellers and delivery providers receive only the order information needed to prepare or deliver a purchase.</p>
    ),
  },
  {
    id: "when-information-is-shared",
    title: "When information is shared",
    content: (
      <>
        <p>We share information only as needed to operate the service, complete a transaction, or meet legal requirements. Recipients may include:</p>
        <ul>
          <li>The seller responsible for fulfilling the items you ordered.</li>
          <li>Paystack and delivery providers involved in payment or fulfilment.</li>
          <li>Service providers that help us host, secure, and maintain SpaciMore.</li>
          <li>Authorities or other parties when disclosure is required by law or needed to protect people and the service.</li>
        </ul>
        <p>We do not include sensitive account credentials or payment details in order notifications.</p>
      </>
    ),
  },
  {
    id: "cookies-and-security",
    title: "Cookies and security",
    content: (
      <p>SpaciMore uses session cookies to keep you signed in and protect account access. We use safeguards intended to protect information, but no internet service can guarantee absolute security. Use a unique password and contact us if you suspect someone has accessed your account.</p>
    ),
  },
  {
    id: "retention-and-your-choices",
    title: "Retention and your choices",
    content: (
      <p>We keep information for as long as needed to provide the service, resolve issues, maintain business records, and meet legal obligations. You can ask us to access or correct your information, or ask a question about how it is used. Some records may need to be retained where required by law or to resolve an existing transaction.</p>
    ),
  },
  {
    id: "children-and-changes",
    title: "Children and changes to this notice",
    content: (
      <p>SpaciMore is not intended for children to create accounts or make purchases without the involvement of a parent or guardian. We may update this notice as the service changes. The date at the top of this page shows when it was last revised.</p>
    ),
  },
  {
    id: "contact-privacy",
    title: "Contact us about privacy",
    content: (
      <p>For a privacy question or request, email <a href="mailto:support@spacimore.com?subject=Privacy%20request">support@spacimore.com</a> and include enough detail for us to locate your account. Do not send passwords, payment card details, or verification codes.</p>
    ),
  },
];

export default function PrivacyPolicyPage() {
  return (
    <PublicInfoLayout
      description="This notice explains how SpaciMore handles information when you browse, shop, sell, or contact our team."
      eyebrow="Privacy at SpaciMore"
      lastUpdated="December 10, 2026"
      sections={sections}
      title="Privacy Notice"
    />
  );
}
