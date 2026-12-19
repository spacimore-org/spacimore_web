"use client";

import { CalendarDays, ChevronDown, ChevronLeft, FileText, LayoutGrid, Store, Tag } from "lucide-react";
import Image from "next/image";
import { vendorProductCategories } from "@/lib/vendor-product-categories";
import "./vendor-business-information.css";

export type VendorBusinessInformation = {
  businessName: string;
  registrationNumber: string;
  businessCategory: string;
  businessType: string;
  businessDescription: string;
  yearsInBusiness: string;
};

const businessRegistrationSteps = [
  "Business",
  "Owner",
  "Contact",
  "Address",
  "Products",
  "Documents",
  "Bank",
  "Password",
  "Verify",
];

export function VendorBusinessProgress({ current }: { current: number }) {
  const step = businessRegistrationSteps[current - 1];

  if (!step) throw new Error("Business registration progress step is out of range.");

  return (
    <div
      aria-label={`${step}, step ${current} of ${businessRegistrationSteps.length}`}
      aria-valuemax={businessRegistrationSteps.length}
      aria-valuemin={1}
      aria-valuenow={current}
      className="vendor-business-progress"
      role="progressbar"
    >
      <div><span>STEP {current} OF {businessRegistrationSteps.length}</span><strong>{step}</strong></div>
      <span aria-hidden="true" className="vendor-business-progress-track">
        <span style={{ width: `${(current / businessRegistrationSteps.length) * 100}%` }} />
      </span>
    </div>
  );
}

interface VendorBusinessInformationProps {
  value: VendorBusinessInformation;
  onChange: (value: VendorBusinessInformation) => void;
  onContinue: () => void;
  onBack: () => void;
}

export function VendorBusinessInformationForm({
  value,
  onChange,
  onContinue,
  onBack,
}: VendorBusinessInformationProps) {
  function update(field: keyof VendorBusinessInformation, nextValue: string) {
    onChange({ ...value, [field]: nextValue });
  }

  return (
    <div className="vendor-business-container">
      <button aria-label="Back to vendor welcome" className="vendor-business-back" onClick={onBack} type="button">
        <ChevronLeft aria-hidden="true" size={24} />
      </button>
      <div className="vendor-business-content">
        <Image alt="MarketPlace: Shop, Sell, Grow" className="vendor-business-logo" height={110} src="/header.png" width={344} priority />
        <VendorBusinessProgress current={1} />
        <Image alt="" className="vendor-business-hero" height={410} src="/baggie.svg" width={800} priority />
        <h1 className="vendor-business-title" id="signup-title">Business <span>Information</span></h1>
        <p className="vendor-business-subtitle">Tell us about your business to get started<br /> as a vendor.</p>

        <form className="vendor-business-form" onSubmit={(event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const name = form.elements.namedItem("businessName");
          const description = form.elements.namedItem("businessDescription");
          if (name instanceof HTMLInputElement && !value.businessName.trim()) {
            name.setCustomValidity("Enter your business name.");
            name.reportValidity();
            return;
          }
          if (description instanceof HTMLTextAreaElement && !value.businessDescription.trim()) {
            description.setCustomValidity("Enter a business description.");
            description.reportValidity();
            return;
          }
          onContinue();
        }}>
          <div className="vendor-business-field">
            <label htmlFor="business-info-name">Registered Business Name <span>*</span></label>
            <div className="vendor-business-input">
              <Store aria-hidden="true" />
              <input autoComplete="organization" id="business-info-name" maxLength={200} name="businessName" onChange={(event) => { event.currentTarget.setCustomValidity(""); update("businessName", event.target.value); }} placeholder="Enter the name registered with CAC" required value={value.businessName} />
            </div>
          </div>
          <div className="vendor-business-field">
            <label htmlFor="business-info-registration-number">Business Registration Number <span>*</span></label>
            <div className="vendor-business-input">
              <FileText aria-hidden="true" />
              <input autoComplete="off" id="business-info-registration-number" maxLength={100} onChange={(event) => update("registrationNumber", event.target.value)} placeholder="Enter your RC, BN or IT number" required value={value.registrationNumber} />
            </div>
          </div>
          <div className="vendor-business-field">
            <label htmlFor="business-info-category">Business Category <span>*</span></label>
            <div className="vendor-business-input">
              <LayoutGrid aria-hidden="true" />
              <select id="business-info-category" onChange={(event) => update("businessCategory", event.target.value)} required value={value.businessCategory}>
                <option disabled value="">Select business category</option>
                {vendorProductCategories.map(({ category }) => <option key={category} value={category}>{category}</option>)}
              </select>
              <ChevronDown aria-hidden="true" className="vendor-business-chevron" />
            </div>
          </div>
          <div className="vendor-business-field">
            <label htmlFor="business-info-type">Business Type <span>*</span></label>
            <div className="vendor-business-input">
              <Tag aria-hidden="true" />
              <select id="business-info-type" onChange={(event) => update("businessType", event.target.value)} required value={value.businessType}>
                <option disabled value="">Select business type</option>
                <option value="sole_proprietorship">Sole proprietorship</option>
                <option value="limited_company">Limited company</option>
                <option value="partnership">Partnership</option>
                <option value="nonprofit">Non-profit</option>
                <option value="other">Other</option>
              </select>
              <ChevronDown aria-hidden="true" className="vendor-business-chevron" />
            </div>
          </div>
          <div className="vendor-business-field">
            <label htmlFor="business-info-description">Brief Business Description <span>*</span></label>
            <div className="vendor-business-input vendor-business-textarea">
              <FileText aria-hidden="true" />
              <textarea aria-describedby="business-description-count" id="business-info-description" maxLength={500} name="businessDescription" onChange={(event) => { event.currentTarget.setCustomValidity(""); update("businessDescription", event.target.value); }} placeholder="Tell us about your business (e.g. what you sell, your unique value...)" required rows={3} value={value.businessDescription} />
              <span className="vendor-business-count" id="business-description-count">{value.businessDescription.length}/500</span>
            </div>
          </div>
          <div className="vendor-business-field">
            <label htmlFor="business-info-experience">Years in Business <span>*</span></label>
            <div className="vendor-business-input">
              <CalendarDays aria-hidden="true" />
              <select id="business-info-experience" onChange={(event) => update("yearsInBusiness", event.target.value)} required value={value.yearsInBusiness}>
                <option disabled value="">Select experience</option>
                <option value="less_than_1">Less than 1 year</option>
                <option value="1_to_2">1–2 years</option>
                <option value="3_to_5">3–5 years</option>
                <option value="6_to_10">6–10 years</option>
                <option value="more_than_10">More than 10 years</option>
              </select>
              <ChevronDown aria-hidden="true" className="vendor-business-chevron" />
            </div>
          </div>
          <button className="vendor-business-next" type="submit">Next</button>
          <button className="vendor-business-back-link" onClick={onBack} type="button">Back</button>
        </form>
      </div>
    </div>
  );
}
