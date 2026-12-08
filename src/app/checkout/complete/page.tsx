import { permanentRedirect } from "next/navigation";

export default async function LegacyCheckoutCompletePage({
  searchParams,
}: {
  searchParams: Promise<{ reference?: string }>;
}) {
  const { reference } = await searchParams;
  const destination = reference
    ? `/mp/checkout/complete?reference=${encodeURIComponent(reference)}`
    : "/mp/checkout/complete";
  permanentRedirect(destination);
}
