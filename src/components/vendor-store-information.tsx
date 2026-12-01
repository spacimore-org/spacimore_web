"use client";

import { ChevronLeft, FileText, Link2, Store } from "lucide-react";
import Image from "next/image";
import "./vendor-business-information.css";
import "./vendor-store-information.css";

export type VendorStoreInformation = {
  name: string;
  description: string;
  socialMedia: string;
};

interface VendorStoreInformationProps {
  value: VendorStoreInformation;
  onChange: (value: VendorStoreInformation) => void;
  onContinue: () => void;
  onSkip: () => void;
  onBack: () => void;
}

const steps = ["Store Info", "Personal Info", "Store Logo", "Category", "Bank Info", "Email Verify", "Password"];

export function VendorStoreProgress({ current }: { current: 1 | 2 | 3 | 4 | 5 | 6 | 7 }) {
  return (
    <ol aria-label="Store setup progress" className="vendor-store-progress">
      {steps.map((step, index) => (
        <li aria-current={index + 1 === current ? "step" : undefined} key={step}>
          <span>{index + 1}</span><small>{step}</small>
        </li>
      ))}
    </ol>
  );
}

export function VendorStoreInformationForm({ value, onChange, onContinue, onSkip, onBack }: VendorStoreInformationProps) {
  function update(field: keyof VendorStoreInformation, nextValue: string) {
    onChange({ ...value, [field]: nextValue });
  }

  return (
    <div className="vendor-business-container vendor-store-container">
      <button aria-label="Back to vendor welcome" className="vendor-business-back" onClick={onBack} type="button">
        <ChevronLeft aria-hidden="true" size={24} />
      </button>
      <div className="vendor-business-content">
        <Image alt="MarketPlace: Shop, Sell, Grow" className="vendor-business-logo" height={110} src="/header.png" width={344} priority />
        <VendorStoreProgress current={1} />
        <Image alt="" className="vendor-business-hero vendor-store-hero" height={410} src="/ind2icon.svg" width={800} priority />
        <h1 className="vendor-business-title" id="signup-title">Store <span>Information</span></h1>
        <p className="vendor-business-subtitle">Let&apos;s complete your profile to make<br />your store more trustworthy and visible</p>
        <form className="vendor-business-form vendor-store-form" onSubmit={(event) => {
          event.preventDefault();
          const form = event.currentTarget;
          for (const [field, text] of [["storeName", value.name], ["storeDescription", value.description]] as const) {
            const input = form.elements.namedItem(field);
            if ((input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement) && !text.trim()) {
              input.setCustomValidity("Please complete this field.");
              input.reportValidity();
              return;
            }
          }
          const social = form.elements.namedItem("storeSocialMedia");
          if (social instanceof HTMLInputElement && value.socialMedia) {
            const url = new URL(value.socialMedia);
            if (url.username || url.password) {
              social.setCustomValidity("Enter a URL without credentials.");
              social.reportValidity();
              return;
            }
          }
          onContinue();
        }}>
          <div className="vendor-business-field">
            <label htmlFor="vendor-store-name">Store Name *</label>
            <div className="vendor-business-input">
              <Store aria-hidden="true" />
              <input autoComplete="organization" id="vendor-store-name" maxLength={200} name="storeName" onChange={(event) => { event.currentTarget.setCustomValidity(""); update("name", event.currentTarget.value); }} placeholder="Enter your store name" required value={value.name} />
            </div>
          </div>
          <div className="vendor-business-field">
            <label htmlFor="vendor-store-description">Store Description *</label>
            <div className="vendor-business-input vendor-business-textarea">
              <FileText aria-hidden="true" />
              <textarea aria-describedby="vendor-store-description-count" id="vendor-store-description" maxLength={500} name="storeDescription" onChange={(event) => { event.currentTarget.setCustomValidity(""); update("description", event.currentTarget.value); }} placeholder="Tell Customer about your store" required rows={2} value={value.description} />
              <span className="vendor-business-count" id="vendor-store-description-count">{value.description.length}/500</span>
            </div>
          </div>
          <div className="vendor-business-field">
            <label htmlFor="vendor-store-social">Social Media (Optional)</label>
            <div className="vendor-business-input">
              <Link2 aria-hidden="true" />
              <input id="vendor-store-social" maxLength={2048} name="storeSocialMedia" onChange={(event) => { event.currentTarget.setCustomValidity(""); update("socialMedia", event.currentTarget.value); }} pattern="https?://.+" placeholder="https://facebook.com/yourstore" title="Enter a URL starting with http:// or https://" type="url" value={value.socialMedia} />
            </div>
          </div>
          <button className="vendor-business-next" type="submit">Continue</button>
          <button className="vendor-business-back-link vendor-store-skip" onClick={onSkip} type="button">Skip for now</button>
        </form>
      </div>
    </div>
  );
}
