import "../marketplace.css";
import type { Metadata } from "next";
import { Suspense } from "react";
import { FoodPage } from "@/components/food-page";
import { getMarketplaceHeaderUser } from "@/lib/marketplace-header-user";

export const metadata: Metadata = {
  title: "Food Delivery | SpaciMore",
  description: "Order from restaurants and local kitchens in Benin City.",
};

export default function Food() {
  return (
    <Suspense fallback={<FoodPage />}>
      <SignedInFoodPage />
    </Suspense>
  );
}

async function SignedInFoodPage() {
  const signedInUser = await getMarketplaceHeaderUser();
  return <FoodPage signedInUser={signedInUser} />;
}
