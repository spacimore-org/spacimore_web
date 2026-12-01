"use client";

import { ChevronDown, ChevronLeft, CreditCard, Info, Landmark, UserRound } from "lucide-react";
import Image from "next/image";
import { VendorStoreProgress } from "./vendor-store-information";
import "./vendor-store-information.css";

export function VendorStoreBankForm({ onBack, onSkip }: { onBack: () => void; onSkip: () => void }) {
  return (
    <div className="vendor-business-container vendor-store-container">
      <button aria-label="Back to store category" className="vendor-business-back" onClick={onBack} type="button"><ChevronLeft aria-hidden="true" size={24} /></button>
      <div className="vendor-business-content">
        <Image alt="MarketPlace: Shop, Sell, Grow" className="vendor-business-logo" height={110} src="/header.png" width={344} priority />
        <VendorStoreProgress current={5} />
        <Image alt="" className="vendor-business-hero" height={410} src="/ind5icon.svg" width={800} priority />
        <h1 className="vendor-business-title vendor-owner-title" id="signup-title">Bank &amp; Payout <span>Information</span></h1>
        <p className="vendor-business-subtitle">Provide your bank details to receive<br />payments from MarketPlace</p>
        <div className="vendor-business-form vendor-store-form">
          <div className="vendor-business-field">
            <label htmlFor="vendor-bank-name">Bank Name *</label>
            <div className="vendor-business-input">
              <Landmark aria-hidden="true" />
              <select aria-describedby="vendor-bank-unavailable" disabled id="vendor-bank-name" value="">
                <option value="">Select Bank</option>
              </select>
              <ChevronDown aria-hidden="true" className="vendor-business-chevron" />
            </div>
          </div>
          <div className="vendor-business-field">
            <label htmlFor="vendor-bank-number">Account Number *</label>
            <div className="vendor-business-input"><CreditCard aria-hidden="true" /><input aria-describedby="vendor-bank-unavailable" disabled id="vendor-bank-number" placeholder="Enter Account Number" /></div>
          </div>
          <div className="vendor-business-field">
            <label htmlFor="vendor-bank-account-name">Account Name *</label>
            <div className="vendor-business-input"><UserRound aria-hidden="true" /><input aria-describedby="vendor-bank-unavailable" disabled id="vendor-bank-account-name" placeholder="Account Name (As seen in bank account)" /></div>
          </div>
          <div className="vendor-store-media-guidelines" id="vendor-bank-unavailable">
            <Info aria-hidden="true" size={25} />
            <div><strong>Bank details unavailable</strong><small>Payout setup is not connected yet. Skip this step to continue registration.</small></div>
          </div>
          <button className="vendor-business-next vendor-store-bank-disabled" disabled type="button">Continue</button>
          <button className="vendor-business-back-link vendor-store-skip" onClick={onSkip} type="button">Skip for now</button>
        </div>
      </div>
    </div>
  );
}
