import "../marketplace.css";
import type { Metadata } from "next";
import { Suspense } from "react";
import { ServicesPage } from "@/components/services-page";
import { getMarketplaceHeaderUser } from "@/lib/marketplace-header-user";

export const metadata: Metadata = {
  title: "Services | SpaciMore",
  description: "Find and book trusted professionals and artisans in Benin City.",
};

export default function Services() {
  return (
    <Suspense fallback={<ServicesPage />}>
      <SignedInServicesPage />
    </Suspense>
  );
}

async function SignedInServicesPage() {
  const signedInUser = await getMarketplaceHeaderUser();
  return <ServicesPage signedInUser={signedInUser} />;
}
