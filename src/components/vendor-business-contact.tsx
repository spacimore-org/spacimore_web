"use client";

import { ChevronLeft, Globe, Mail, MessageCircle, Phone, X } from "lucide-react";
import Image from "next/image";
import { useRef } from "react";
import { VendorBusinessProgress } from "./vendor-business-information";
import "./vendor-business-information.css";

export type VendorBusinessContact = {
  phone: string;
  alternativePhone: string;
  email: string;
  website: string;
  preferredMethod: "phone" | "email" | "whatsapp";
};

interface VendorBusinessContactProps {
  value: VendorBusinessContact;
  onChange: (value: VendorBusinessContact) => void;
  onContinue: () => void;
  onBack: () => void;
}

export function VendorBusinessContactForm({ value, onChange, onContinue, onBack }: VendorBusinessContactProps) {
  const websiteRef = useRef<HTMLInputElement>(null);
  function update(field: keyof Omit<VendorBusinessContact, "preferredMethod">, nextValue: string) {
    onChange({ ...value, [field]: nextValue });
  }
  function updateWebsite(input: string) {
    const domain = input.replace(/^https?:\/\//i, "");
    update("website", domain ? `https://${domain}` : "");
  }

  return (
    <div className="vendor-business-container">
      <button aria-label="Back to owner information" className="vendor-business-back" onClick={onBack} type="button">
        <ChevronLeft aria-hidden="true" size={24} />
      </button>
      <div className="vendor-business-content">
        <Image alt="MarketPlace: Shop, Sell, Grow" className="vendor-business-logo" height={110} src="/header.png" width={344} priority />
        <VendorBusinessProgress current={3} />
        <Image alt="" className="vendor-business-hero" height={509} src="/busicon.svg" width={1000} priority />
        <h1 className="vendor-business-title vendor-owner-title" id="signup-title">Business Contact <span>Information</span></h1>
        <p className="vendor-business-subtitle">Let us know how to reach you and your business.</p>

        <form className="vendor-business-form" onSubmit={(event) => {
          event.preventDefault();
          const website = event.currentTarget.elements.namedItem("businessWebsite");
          if (website instanceof HTMLInputElement && value.website) {
            let url: URL;
            try {
              url = new URL(value.website);
            } catch {
              website.setCustomValidity("Enter a valid website address.");
              website.reportValidity();
              return;
            }
            if (!url.hostname || url.username || url.password) {
              website.setCustomValidity(
                url.username || url.password
                  ? "Enter a website URL without a username or password."
                  : "Enter a valid website address.",
              );
              website.reportValidity();
              return;
            }
          }
          onContinue();
        }}>
          <div className="vendor-business-field">
            <label htmlFor="business-contact-phone">Business Phone Number <span>*</span></label>
            <div className="vendor-business-input">
              <Phone aria-hidden="true" />
              <input autoComplete="tel-national" id="business-contact-phone" inputMode="numeric" maxLength={11} onChange={(event) => update("phone", event.currentTarget.value.replace(/\D/g, "").slice(0, 11))} pattern="[0-9]{11}" placeholder="07022123232" required title="Enter exactly 11 digits." type="tel" value={value.phone} />
              {value.phone && <button aria-label="Clear business phone number" className="vendor-business-clear" onClick={() => update("phone", "")} type="button"><X aria-hidden="true" size={15} /></button>}
            </div>
          </div>
          <div className="vendor-business-field">
            <label htmlFor="business-alternative-phone">Alternative Phone Number (Optional)</label>
            <div className="vendor-business-input">
              <Phone aria-hidden="true" />
              <input autoComplete="tel-national" id="business-alternative-phone" inputMode="numeric" maxLength={11} onChange={(event) => update("alternativePhone", event.currentTarget.value.replace(/\D/g, "").slice(0, 11))} pattern="[0-9]{11}" placeholder="07022123232" title="Enter exactly 11 digits." type="tel" value={value.alternativePhone} />
              {value.alternativePhone && <button aria-label="Clear alternative phone number" className="vendor-business-clear" onClick={() => update("alternativePhone", "")} type="button"><X aria-hidden="true" size={15} /></button>}
            </div>
          </div>
          <div className="vendor-business-field">
            <label htmlFor="business-contact-email">Business Email Address <span>*</span></label>
            <div className="vendor-business-input">
              <Mail aria-hidden="true" />
              <input autoComplete="email" id="business-contact-email" maxLength={254} onChange={(event) => update("email", event.target.value)} placeholder="Enter business email address" required type="email" value={value.email} />
              {value.email && <button aria-label="Clear business email address" className="vendor-business-clear" onClick={() => update("email", "")} type="button"><X aria-hidden="true" size={15} /></button>}
            </div>
          </div>
          <div className="vendor-business-field">
            <label htmlFor="business-website">Website (Optional)</label>
            <div className="vendor-business-input">
              <Globe aria-hidden="true" />
              <span aria-hidden="true" className="vendor-business-url-prefix">https://</span>
              <input autoComplete="url" id="business-website" inputMode="url" maxLength={2040} name="businessWebsite" onChange={(event) => { event.currentTarget.setCustomValidity(""); updateWebsite(event.currentTarget.value); }} placeholder="jolomi.com" ref={websiteRef} type="text" value={value.website.replace(/^https?:\/\//i, "")} />
              {value.website && <button aria-label="Clear website" className="vendor-business-clear" onClick={() => { websiteRef.current?.setCustomValidity(""); update("website", ""); }} type="button"><X aria-hidden="true" size={15} /></button>}
            </div>
          </div>
          <fieldset className="vendor-contact-method">
            <legend>Preferred Contact Method <span>*</span></legend>
            <div className="vendor-contact-options">
              {([
                { method: "phone", label: "Phone", Icon: Phone },
                { method: "email", label: "Email", Icon: Mail },
                { method: "whatsapp", label: "WhatsApp", Icon: MessageCircle },
              ] as const).map(({ method, label, Icon }) => (
                <label key={method}>
                  <input checked={value.preferredMethod === method} name="preferredContactMethod" onChange={() => onChange({ ...value, preferredMethod: method })} required type="radio" value={method} />
                  <span><Icon aria-hidden="true" size={18} />{label}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <button className="vendor-business-next" type="submit">Continue</button>
          <button className="vendor-business-back-link" onClick={onBack} type="button">Back</button>
        </form>
      </div>
    </div>
  );
}
