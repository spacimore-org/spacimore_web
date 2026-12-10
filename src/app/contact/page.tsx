import type { Metadata } from "next";
import { Mail, MapPin, MessageCircle, Package, Store } from "lucide-react";
import { PublicInfoLayout, type PublicInfoSection } from "@/components/public-info-layout";

export const metadata: Metadata = {
  title: "Contact Us | SpaciMore",
  description: "Contact the SpaciMore team for help with your account, order, or seller application.",
};

const sections: PublicInfoSection[] = [
  {
    id: "email-support",
    title: "Email our support team",
    content: (
      <>
        <p>For help with an order, account, or seller application, email us and tell us what you need help with.</p>
        <p><a href="mailto:support@spacimore.com"><Mail aria-hidden="true" size={16} /> support@spacimore.com</a></p>
        <p>We currently handle support requests by email. Include your order reference where relevant, but never send a password, payment card number, or verification code.</p>
      </>
    ),
  },
  {
    id: "help-us-assist",
    title: "Help us assist you",
    content: (
      <ul>
        <li><strong>Order question:</strong> include your order number and the email address on your account.</li>
        <li><strong>Account question:</strong> tell us which email address you use to sign in.</li>
        <li><strong>Seller question:</strong> include your store name and the part of onboarding or listing that needs attention.</li>
      </ul>
    ),
  },
];

export default function ContactPage() {
  return (
    <PublicInfoLayout
      description="We’re here to help with shopping, orders, and selling on SpaciMore. Choose the topic that best describes your question."
      eyebrow="Talk to our team"
      sections={sections}
      title="Contact SpaciMore"
    >
      <section aria-label="Common contact topics" className="public-info-contact-cards">
        <a href="mailto:support@spacimore.com?subject=Order%20support">
          <span><Package aria-hidden="true" size={19} /></span>
          <strong>Order support</strong>
          <small>Payment, delivery, or an order issue</small>
        </a>
        <a href="mailto:support@spacimore.com?subject=Seller%20support">
          <span><Store aria-hidden="true" size={19} /></span>
          <strong>Seller support</strong>
          <small>Vendor account or product listing help</small>
        </a>
        <a href="mailto:support@spacimore.com">
          <span><MessageCircle aria-hidden="true" size={19} /></span>
          <strong>Other questions</strong>
          <small>We’ll help direct your request</small>
        </a>
      </section>
      <p className="public-info-address"><MapPin aria-hidden="true" size={16} /> 23 Golden Valley Estate, Port Harcourt, Rivers State, Nigeria</p>
    </PublicInfoLayout>
  );
}
