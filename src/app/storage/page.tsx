import "../marketplace.css";
import type { Metadata } from "next";
import { Suspense } from "react";
import { StoragePage } from "@/components/storage-page";
import { getMarketplaceHeaderUser } from "@/lib/marketplace-header-user";

export const metadata: Metadata = {
  title: "Storage Spaces | SpaciMore",
  description: "Explore storage spaces for your inventory and goods across Nigeria.",
};

export default function Storage() {
  return (
    <Suspense fallback={<StoragePage />}>
      <SignedInStoragePage />
    </Suspense>
  );
}

async function SignedInStoragePage() {
  const signedInUser = await getMarketplaceHeaderUser();
  return <StoragePage signedInUser={signedInUser} />;
}
