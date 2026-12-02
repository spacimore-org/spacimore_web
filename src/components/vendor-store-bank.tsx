"use client";

import { AlertTriangle, ChevronLeft, CreditCard, Landmark, UserRound } from "lucide-react";
import Image from "next/image";
import { VendorBusinessProgress } from "./vendor-business-information";
import { VendorStoreProgress } from "./vendor-store-information";
import "./vendor-store-information.css";

export type VendorPayoutDetails = {
  bankName: string;
  accountNumber: string;
  accountName: string;
};

export function VendorStoreBankForm({
  value,
  onChange,
  onBack,
  onContinue,
  sellerType,
  error,
  pending = false,
}: {
  value: VendorPayoutDetails;
  onChange: (value: VendorPayoutDetails) => void;
  onBack: () => void;
  onContinue: (details: VendorPayoutDetails) => void;
  sellerType: "individual" | "business";
  error?: string;
  pending?: boolean;
}) {
  return (
    <div className="vendor-business-container vendor-store-container">
      <button aria-label="Go back" className="vendor-business-back" onClick={onBack} type="button"><ChevronLeft aria-hidden="true" size={24} /></button>
      <div className="vendor-business-content">
        <Image alt="MarketPlace: Shop, Sell, Grow" className="vendor-business-logo" height={110} src="/header.png" width={344} priority />
        {sellerType === "individual" && <VendorStoreProgress current={5} />}
        {sellerType === "business" && <VendorBusinessProgress current={7} />}
        {sellerType === "individual" && <Image alt="" className="vendor-business-hero" height={410} src="/ind5icon.svg" width={800} priority />}
        <h1 className="vendor-business-title vendor-owner-title" id="signup-title">Bank &amp; Payout <span>Information</span></h1>
        <p className="vendor-business-subtitle">Enter test payout details for registration.<br />Withdrawals remain unavailable until approval.</p>
        <form className="vendor-business-form vendor-store-form" onSubmit={(event) => {
          event.preventDefault();
          onContinue(value);
        }}>
          <div className="vendor-business-field">
            <label htmlFor="vendor-bank-name">Bank Name *</label>
            <div className="vendor-business-input">
              <Landmark aria-hidden="true" />
              <input autoComplete="off" id="vendor-bank-name" maxLength={100} onChange={(event) => onChange({ ...value, bankName: event.target.value })} placeholder="Enter bank name" required value={value.bankName} />
            </div>
          </div>
          <div className="vendor-business-field">
            <label htmlFor="vendor-bank-number">Account Number *</label>
            <div className="vendor-business-input">
              <CreditCard aria-hidden="true" />
              <input autoComplete="off" id="vendor-bank-number" inputMode="numeric" maxLength={10} onChange={(event) => onChange({ ...value, accountNumber: event.target.value.replace(/\D/g, "").slice(0, 10) })} pattern="[0-9]{10}" placeholder="Enter 10-digit account number" required value={value.accountNumber} />
            </div>
          </div>
          <div className="vendor-business-field">
            <label htmlFor="vendor-bank-account-name">Account Name *</label>
            <div className="vendor-business-input">
              <UserRound aria-hidden="true" />
              <input autoComplete="off" id="vendor-bank-account-name" maxLength={120} onChange={(event) => onChange({ ...value, accountName: event.target.value })} placeholder="Enter account name" required value={value.accountName} />
            </div>
          </div>
          <div className="vendor-store-media-guidelines vendor-payout-notice">
            <AlertTriangle aria-hidden="true" size={25} />
            <div>
              <strong>Testing only — do not enter real bank details</strong>
              <small>These details are stored for testing only. Payouts and withdrawals are disabled until vendor approval and payout setup are complete.</small>
            </div>
          </div>
          {error && <p className="form-message form-message-error" role="alert">{error}</p>}
          <button className="vendor-business-next" disabled={pending} type="submit">
            {pending ? "Creating your account..." : "Continue registration"}
          </button>
          <button className="vendor-business-back-link" onClick={onBack} type="button">Back</button>
        </form>
      </div>
    </div>
  );
}
