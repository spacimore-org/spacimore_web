import { ArrowLeft } from "lucide-react";
import Link from "next/link";

export function MerchantStudioPageHeading({
  label,
  title,
  description,
}: {
  label: string;
  title: string;
  description: string;
}) {
  return (
    <section aria-label={label} className="merchant-studio-page-heading merchant-studio-section-heading">
      <Link className="merchant-studio-section-back" href="/vendor/dashboard">
        <ArrowLeft aria-hidden="true" size={17} />
        <span>Back to Vendor Dashboard</span>
      </Link>
      <span>{label}</span>
      <h1>{title}</h1>
      <p>{description}</p>
    </section>
  );
}
