"use client";

import { ChevronLeft } from "lucide-react";
import Image from "next/image";
import "./vendor-welcome.css";

interface VendorWelcomeProps {
  sellerType: "individual" | "business";
  onContinue: () => void;
  onCancel: () => void;
}

export function VendorWelcome({ sellerType, onContinue, onCancel }: VendorWelcomeProps) {
  const isIndividual = sellerType === "individual";
  const requirements = isIndividual
    ? ["Store Information", "Owner's Personal Information", "Store Logo & Banner", "Store Category", "Bank Details (test only)", "Email Verification & Password"]
    : ["Business Information", "Valid ID (BVN or NIN)", "Business Address", "Owner & Contact Details", "Bank Details (test only)", "Email Verification"];

  return (
    <div className={`vendor-welcome-container${isIndividual ? " vendor-welcome-individual" : ""}`}>
      <button
        className="vendor-welcome-back"
        onClick={onCancel}
        aria-label="Go back"
        type="button"
      >
        <ChevronLeft size={24} />
      </button>

      <div className="vendor-welcome-content">
        <Image
          className="vendor-welcome-logo"
          src="/header.png"
          alt="MarketPlace"
          width={344}
          height={110}
          priority
        />
        <Image
          className="vendor-welcome-hero"
          src="/bvsh.svg"
          alt=""
          width={414}
          height={320}
          priority
        />

        <h1 className="vendor-welcome-title" id="signup-title">
          Welcome{" "}<span className="vendor-welcome-highlight">{isIndividual ? "Vendor" : "Vendor!"}</span>
        </h1>

        <p className="vendor-welcome-subtitle">
          {isIndividual ? (
            <>Join MarketPlace and grow your store<br />with thousands of customers</>
          ) : (
            <>Join MarketPlace and grow your business<br /> with thousands of customers</>
          )}
        </p>

        <Image
          className="vendor-welcome-benefits"
          src="/stash.svg"
          alt="Grow Your Business, Reach More Customers, and Manage Your Store Easily"
          width={690}
          height={174}
          priority
        />

        <div className="vendor-welcome-requirements">
          <h2>What You&apos;ll Need</h2>
          <ul className="requirements-list">
            {requirements.map((requirement) => (
              <li key={requirement}>
                <Image src="/chk.svg" alt="" width={24} height={24} />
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
