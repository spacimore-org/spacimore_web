import "../marketplace.css";
import type { Metadata } from "next";
import { StoragePage } from "@/components/storage-page";

export const metadata: Metadata = {
  title: "Storage Spaces | SpaciMore",
  description: "Explore storage spaces for your inventory and goods across Nigeria.",
};

export default function Storage() {
  return <StoragePage />;
}
