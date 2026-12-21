"use client";

import { ChevronDown, ChevronLeft, LayoutGrid, MapPin } from "lucide-react";
import Image from "next/image";
import { vendorProductCategories } from "@/lib/vendor-product-categories";
import { VendorStoreProgress } from "./vendor-store-information";
import "./vendor-store-information.css";

export type VendorStoreCategory = {
  category: string;
  address: string;
  opening: string;
  closing: string;
};

export function VendorStoreCategoryForm({ value, onChange, onContinue, onSkip, onBack }: {
  value: VendorStoreCategory;
  onChange: (value: VendorStoreCategory) => void;
  onContinue: () => void;
  onSkip: () => void;
  onBack: () => void;
}) {
  function update(field: keyof VendorStoreCategory, nextValue: string) {
    onChange({ ...value, [field]: nextValue });
  }

  return (
    <div className="vendor-business-container vendor-store-container">
      <button aria-label="Back to store media" className="vendor-business-back" onClick={onBack} type="button"><ChevronLeft aria-hidden="true" size={24} /></button>
      <div className="vendor-business-content">
        <Image alt="MarketPlace: Shop, Sell, Grow" className="vendor-business-logo" height={110} src="/header.png" width={344} priority />
        <VendorStoreProgress current={4} />
        <Image alt="" className="vendor-business-hero" height={410} src="/ind4icon.svg" width={800} priority />
        <h1 className="vendor-business-title" id="signup-title">Category &amp; <span>Operating Details</span></h1>
        <p className="vendor-business-subtitle">Tell customers what you sell and where<br />orders can be collected</p>
        <form className="vendor-business-form vendor-store-form" onSubmit={(event) => {
          event.preventDefault();
          const address = event.currentTarget.elements.namedItem("storeAddress");
          if (address instanceof HTMLInputElement && !value.address.trim()) {
            address.setCustomValidity("Enter your pickup or fulfilment address.");
            address.reportValidity();
            return;
          }
          if ((value.opening && !value.closing) || (!value.opening && value.closing)) {
            const opening = event.currentTarget.elements.namedItem("storeOpening");
            if (opening instanceof HTMLInputElement) {
              opening.setCustomValidity("Enter both opening and closing times, or leave both blank.");
              opening.reportValidity();
            }
            return;
          }
          onContinue();
        }}>
          <div className="vendor-business-field">
            <label htmlFor="vendor-store-category">Category *</label>
            <div className="vendor-business-input">
              <LayoutGrid aria-hidden="true" />
              <select id="vendor-store-category" onChange={(event) => update("category", event.currentTarget.value)} required value={value.category}>
                <option disabled value="">Select Store Category</option>
                {vendorProductCategories.map(({ category }) => <option key={category} value={category}>{category}</option>)}
              </select>
              <ChevronDown aria-hidden="true" className="vendor-business-chevron" />
            </div>
          </div>
          <div className="vendor-business-field">
            <label htmlFor="vendor-store-address">Pickup / Fulfilment Address *</label>
            <div className="vendor-business-input">
              <MapPin aria-hidden="true" />
              <input autoComplete="street-address" id="vendor-store-address" maxLength={300} name="storeAddress" onChange={(event) => { event.currentTarget.setCustomValidity(""); update("address", event.currentTarget.value); }} placeholder="Enter the address for order collection" required value={value.address} />
            </div>
          </div>
          <fieldset className="vendor-store-hours">
            <legend>Operating Hours <span>(Optional)</span></legend>
            <div>
              <label htmlFor="vendor-store-opening">Opening</label>
              <input id="vendor-store-opening" name="storeOpening" onChange={(event) => { event.currentTarget.setCustomValidity(""); update("opening", event.currentTarget.value); }} type="time" value={value.opening} />
              <label htmlFor="vendor-store-closing">Closing</label>
              <input id="vendor-store-closing" onChange={(event) => update("closing", event.currentTarget.value)} type="time" value={value.closing} />
            </div>
          </fieldset>
          <button className="vendor-business-next" type="submit">Continue</button>
          <button className="vendor-business-back-link vendor-store-skip" onClick={onSkip} type="button">Skip for now</button>
        </form>
      </div>
    </div>
  );
}
