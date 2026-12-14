"use client";

import { ArrowLeft } from "lucide-react";
import { useRouter } from "next/navigation";

export function VendorProductBackButton({ fallbackHref }: { fallbackHref: string }) {
  const router = useRouter();

  return (
    <button
      aria-label="Back"
      className="vendor-add-back"
      onClick={() => {
        if (window.history.length > 1) {
          router.back();
          return;
        }

        router.push(fallbackHref);
      }}
      type="button"
    >
      <ArrowLeft aria-hidden="true" size={22} />
    </button>
  );
}
