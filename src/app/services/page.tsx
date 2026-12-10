import "../marketplace.css";
import type { Metadata } from "next";
import { ServicesPage } from "@/components/services-page";

export const metadata: Metadata = {
  title: "Services | SpaciMore",
  description: "Find and book trusted professionals and artisans in Benin City.",
};

export default function Services() {
  return <ServicesPage />;
}
