import { redirect } from "next/navigation";

export const instant = false;

export default function VendorProductsPage() {
  redirect("/vendor/products/addproduct");
}
