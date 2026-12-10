import "../marketplace.css";
import type { Metadata } from "next";
import { FoodPage } from "@/components/food-page";

export const metadata: Metadata = {
  title: "Food Delivery | SpaciMore",
  description: "Order from restaurants and local kitchens in Benin City.",
};

export default function Food() {
  return <FoodPage />;
}
