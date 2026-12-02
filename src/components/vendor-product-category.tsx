"use client";

import { ChevronDown, ChevronLeft, Dumbbell, Home, Laptop, LayoutGrid, MoreHorizontal, Shirt, ShoppingCart, Smartphone, Tag, Utensils } from "lucide-react";
import Image from "next/image";
import { vendorProductCategories } from "@/lib/vendor-product-categories";
import { VendorBusinessProgress } from "./vendor-business-information";
import "./vendor-business-information.css";

interface VendorProductCategoryProps {
  category: string;
  productType: string;
  onChange: (category: string, productType: string) => void;
  onContinue: () => void;
  onBack: () => void;
}

const popularCategories = [
  { label: "Electronics", category: "Electronics", type: "Electronics", Icon: ShoppingCart },
  { label: "Fashion & Apparel", category: "Fashion", type: "Fashion & Apparel", Icon: Shirt },
  { label: "Home & Living", category: "Home", type: "Home & Living", Icon: Home },
  { label: "Health & Beauty", category: "Beauty", type: "Health & Beauty", Icon: Dumbbell },
  { label: "Food & Beverages", category: "Groceries", type: "Food & Beverages", Icon: Utensils },
  { label: "Phones & Accessories", category: "Electronics", type: "Phones & Accessories", Icon: Smartphone },
  { label: "Computers & Accessories", category: "Electronics", type: "Computers & Accessories", Icon: Laptop },
  { label: "Others", category: "Other", type: "Other", Icon: MoreHorizontal },
] as const;

export function VendorProductCategoryForm({ category, productType, onChange, onContinue, onBack }: VendorProductCategoryProps) {
  const types = vendorProductCategories.find((entry) => entry.category === category)?.types ?? [];

  return (
    <div className="vendor-business-container">
      <button aria-label="Back to business address" className="vendor-business-back" onClick={onBack} type="button">
        <ChevronLeft aria-hidden="true" size={24} />
      </button>
      <div className="vendor-business-content">
        <Image alt="MarketPlace: Shop, Sell, Grow" className="vendor-business-logo" height={110} src="/header.png" width={344} priority />
        <VendorBusinessProgress current={5} />
        <Image alt="" className="vendor-business-hero" height={500} src="/cagicon.svg" width={1000} priority />
        <h1 className="vendor-business-title vendor-owner-title" id="signup-title">Business Category &amp; <span>Product Type</span></h1>
        <p className="vendor-business-subtitle">Help us understand what you sell.</p>

        <form className="vendor-business-form" onSubmit={(event) => { event.preventDefault(); onContinue(); }}>
          <div className="vendor-business-field">
            <label htmlFor="vendor-product-category">Business Category <span>*</span></label>
            <div className="vendor-business-input">
              <LayoutGrid aria-hidden="true" />
              <select id="vendor-product-category" onChange={(event) => onChange(event.target.value, "")} required value={category}>
                <option disabled value="">Select business category</option>
                {vendorProductCategories.map((entry) => <option key={entry.category} value={entry.category}>{entry.category}</option>)}
              </select>
              <ChevronDown aria-hidden="true" className="vendor-business-chevron" />
            </div>
          </div>
          <div className="vendor-business-field">
            <label htmlFor="vendor-product-type">Product Type <span>*</span></label>
            <div className="vendor-business-input">
              <Tag aria-hidden="true" />
              <select id="vendor-product-type" onChange={(event) => onChange(category, event.target.value)} required value={productType}>
                <option disabled value="">Select product type</option>
                {types.map((type) => <option key={type} value={type}>{type}</option>)}
              </select>
              <ChevronDown aria-hidden="true" className="vendor-business-chevron" />
            </div>
          </div>
          <section aria-labelledby="vendor-popular-categories">
            <h2 className="vendor-popular-heading" id="vendor-popular-categories"><span>Popular Categories</span></h2>
            <div className="vendor-popular-grid">
              {popularCategories.map(({ label, category: selectedCategory, type, Icon }) => (
                <button aria-pressed={category === selectedCategory && productType === type} className="vendor-popular-option" key={label} onClick={() => onChange(selectedCategory, type)} type="button">
                  <Icon aria-hidden="true" size={27} />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </section>
          <button className="vendor-business-next" type="submit">Continue</button>
          <button className="vendor-business-back-link" onClick={onBack} type="button">Back</button>
        </form>
      </div>
    </div>
  );
}
