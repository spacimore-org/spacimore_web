"use client";

import { ChevronLeft } from "lucide-react";
import Image from "next/image";
import "./vendor-welcome.css";

interface VendorWelcomeProps {
  onContinue: () => void;
  onCancel: () => void;
}

export function VendorWelcome({ onContinue, onCancel }: VendorWelcomeProps) {
  return (
    <div className="vendor-welcome-container">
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
          src="/vendor-category-illustration.png"
          alt=""
          width={414}
          height={320}
          priority
        />

        <h1 className="vendor-welcome-title">
          Business <span className="vendor-welcome-highlight">Vendor</span>
        </h1>

        <p className="vendor-welcome-subtitle">
          Join MarketPlace and grow your
          <br />
          business with thousands of customers
        </p>

        <Image
          className="vendor-welcome-benefits"
          src="/stack.png"
          alt="Grow Your Business, Reach More Customers, and Manage Your Store Easily"
          width={690}
          height={174}
          priority
        />

        <div className="vendor-welcome-requirements">
          <h2>What You&apos;ll Need</h2>
          <ul className="requirements-list">
            <li>
              <Image src="/check.png" alt="" width={24} height={24} />
              <span>Business Information</span>
            </li>
            <li>
              <Image src="/check.png" alt="" width={24} height={24} />
              <span>Valid ID (BVN or NIN)</span>
            </li>
            <li>
              <Image src="/check.png" alt="" width={24} height={24} />
              <span>Business Address</span>
            </li>
            <li>
              <Image src="/check.png" alt="" width={24} height={24} />
              <span>Bank Details</span>
            </li>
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
