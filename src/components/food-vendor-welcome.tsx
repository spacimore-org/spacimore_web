"use client";

import { ChevronLeft } from "lucide-react";
import Image from "next/image";
import "./vendor-welcome.css";

export function FoodVendorWelcome({
  onContinue,
  onCancel,
}: {
  onContinue: () => void;
  onCancel: () => void;
}) {
  const requirements = [
    "Restaurant or Food Business Details",
    "Menu and Food Categories",
    "Store Logo and Cover Photo",
    "Operating Address and Hours",
    "Payout and Verification Details",
  ];

  return (
    <div className="vendor-welcome-container vendor-welcome-individual food-vendor-welcome-container">
      <button
        aria-label="Go back"
        className="vendor-welcome-back"
        onClick={onCancel}
        type="button"
      >
        <ChevronLeft aria-hidden="true" size={24} />
      </button>

      <div className="vendor-welcome-content">
        <Image
          alt="MarketPlace"
          className="vendor-welcome-logo"
          height={110}
          priority
          src="/header.png"
          width={344}
        />
        <Image
          alt=""
          className="vendor-welcome-hero"
          height={320}
          priority
          src="/bvsh.svg"
          width={414}
        />

        <h1 className="vendor-welcome-title" id="signup-title">
          Welcome <span className="vendor-welcome-highlight">Food Vendor</span>
        </h1>
        <p className="vendor-welcome-subtitle">
          Reach more customers by selling<br />meals, snacks and drinks on SpaciMore
        </p>
        <Image
          alt="Grow your food business"
          className="vendor-welcome-benefits"
          height={174}
          priority
          src="/stash.svg"
          width={690}
        />

        <div className="vendor-welcome-requirements">
          <h2>What You&apos;ll Need</h2>
          <ul className="requirements-list">
            {requirements.map((requirement) => (
              <li key={requirement}>
                <Image alt="" height={24} src="/chk.svg" width={24} />
                <span>{requirement}</span>
              </li>
            ))}
          </ul>
        </div>

        <button
          className="vendor-welcome-continue-btn"
          onClick={onContinue}
          type="button"
        >
          Continue
        </button>
        <button
          className="vendor-welcome-cancel-btn"
          onClick={onCancel}
          type="button"
        >
          Cancel Registration
        </button>
      </div>
    </div>
  );
}
