import type { Metadata } from "next";
import { PublicInfoLayout, type PublicInfoSection } from "@/components/public-info-layout";

export const metadata: Metadata = {
  title: "Return Policy | SpaciMore",
  description: "How to contact SpaciMore if an order arrives damaged, incorrect, or has a delivery problem.",
};

const sections: PublicInfoSection[] = [
  {
    id: "current-returns-process",
    title: "Our current returns process",
    content: (
      <p>SpaciMore does not currently offer an in-app return or refund request workflow, and we have not published a universal return window. If something is wrong with an order, contact support so we can review the specific purchase and explain the available next steps.</p>
    ),
  },
  {
    id: "report-an-order-issue",
    title: "Report an order issue",
    content: (
      <>
        <p>Email <a href="mailto:support@spacimore.com?subject=Order%20return%20or%20refund">support@spacimore.com</a> and include:</p>
        <ul>
          <li>Your order number and the email address on your SpaciMore account.</li>
          <li>A short description of the issue, such as an incorrect, damaged, missing, or undelivered item.</li>
          <li>Photos or other details that help explain the problem, if available.</li>
        </ul>
        <p>Please contact us as soon as reasonably possible after noticing the issue. Do not email passwords, card information, or verification codes.</p>
      </>
    ),
  },
  {
    id: "review-and-next-steps",
    title: "Review and next steps",
    content: (
      <p>Our team will review the order details and may contact you or the seller for more information. Each request is assessed on its circumstances and any rights that apply under local law. We will explain any approved resolution directly; contacting us does not automatically guarantee a return or refund.</p>
    ),
  },
  {
    id: "do-not-send-items",
    title: "Do not send an item back without instructions",
    content: (
      <p>Keep the item and its packaging while we review your request. Do not send an item to a seller or SpaciMore unless our support team has confirmed the return address and instructions.</p>
    ),
  },
  {
    id: "refunds",
    title: "Refunds",
    content: (
      <p>If a refund is approved, support will confirm the amount, payment route, and expected next steps with you. Refunds are not automatic, and timing can depend on the payment provider. SpaciMore does not currently provide a self-service refund button.</p>
    ),
  },
  {
    id: "policy-help",
    title: "Questions about this policy",
    content: (
      <p>For help with an order or this policy, visit our <a href="/service-center">Service Center</a> or email <a href="mailto:support@spacimore.com">support@spacimore.com</a>.</p>
    ),
  },
];

export default function ReturnPolicyPage() {
  return (
    <PublicInfoLayout
      description="If there is a problem with an order, contact us first. We will review the details and guide you through the available next steps."
      eyebrow="Orders & aftercare"
      lastUpdated="December 10, 2026"
      sections={sections}
      title="Returns & Refunds"
    />
  );
}
