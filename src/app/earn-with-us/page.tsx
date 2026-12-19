import "../marketplace.css";
import type { Metadata } from "next";
import { Suspense } from "react";
import { EarnWithUsPage } from "@/components/earn-with-us-page";
import { getMarketplaceHeaderUser } from "@/lib/marketplace-header-user";

export const metadata: Metadata = {
  title: "Earn With Us | SpaciMore",
  description: "Explore seller, agent, professional and community opportunities with SpaciMore.",
};

export default function EarnWithUs() {
  return (
    <Suspense fallback={<EarnWithUsPage />}>
      <SignedInEarnWithUsPage />
    </Suspense>
  );
}

async function SignedInEarnWithUsPage() {
  const signedInUser = await getMarketplaceHeaderUser();
  return <EarnWithUsPage signedInUser={signedInUser} />;
}
