"use client";

import { ArrowLeft } from "lucide-react";
import { useRouter } from "next/navigation";

export function VendorWorkspaceBackButton() {
  const router = useRouter();

  return (
    <button
      className="business-workspace-back"
      onClick={() => {
        if (window.history.length > 1) {
          router.back();
          return;
        }

        router.push("/vendor/dashboard");
      }}
      type="button"
    >
      <ArrowLeft aria-hidden="true" size={18} />
      Back
    </button>
  );
}
