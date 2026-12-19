"use client";

import { CalendarDays, ChevronDown, ChevronLeft, Mail, Phone, UserRound, VenusAndMars } from "lucide-react";
import Image from "next/image";
import { VendorBusinessProgress } from "./vendor-business-information";
import "./vendor-business-information.css";

export type VendorOwnerInformation = {
  fullName: string;
  email: string;
  dateOfBirth: string;
  gender: string;
  phone: string;
  nin: string;
  ninConsent: boolean;
};

interface VendorOwnerInformationProps {
  value: VendorOwnerInformation;
  onChange: (value: VendorOwnerInformation) => void;
  onContinue: () => void;
  onBack: () => void;
}

export function VendorOwnerInformationForm({
  value,
  onChange,
  onContinue,
  onBack,
}: VendorOwnerInformationProps) {
  function update(field: keyof VendorOwnerInformation, nextValue: string) {
    onChange({ ...value, [field]: nextValue });
  }

  return (
    <div className="vendor-business-container">
      <button aria-label="Back to business information" className="vendor-business-back" onClick={onBack} type="button">
        <ChevronLeft aria-hidden="true" size={24} />
      </button>
      <div className="vendor-business-content">
        <Image alt="MarketPlace: Shop, Sell, Grow" className="vendor-business-logo" height={110} src="/header.png" width={344} priority />
        <VendorBusinessProgress current={2} />
        <Image alt="" className="vendor-business-hero" height={573} src="/man3.svg" width={1000} priority />
        <h1 className="vendor-business-title vendor-owner-title" id="signup-title">Owner&apos;s Personal <span>Information</span></h1>
        <p className="vendor-business-subtitle">Enter the owner&apos;s full name exactly as it appears on their personal bank account for payout verification.</p>

        <form className="vendor-business-form" onSubmit={(event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const name = form.elements.namedItem("ownerFullName");
          const birthDate = form.elements.namedItem("ownerDateOfBirth");
          if (name instanceof HTMLInputElement && value.fullName.trim().length < 3) {
            name.setCustomValidity("Enter the owner's full name.");
            name.reportValidity();
            return;
          }
          if (birthDate instanceof HTMLInputElement && value.dateOfBirth > new Date().toISOString().slice(0, 10)) {
            birthDate.setCustomValidity("Enter a date of birth that is not in the future.");
            birthDate.reportValidity();
            return;
          }
          onContinue();
        }}>
          <div className="vendor-business-field">
            <label htmlFor="owner-full-name">Full Name <span>*</span></label>
            <div className="vendor-business-input">
              <UserRound aria-hidden="true" />
              <input autoComplete="name" id="owner-full-name" maxLength={200} name="ownerFullName" onChange={(event) => { event.currentTarget.setCustomValidity(""); update("fullName", event.target.value); }} placeholder="Enter full name as shown on personal bank account" required value={value.fullName} />
            </div>
          </div>
          <div className="vendor-business-field">
            <label htmlFor="owner-email">Email Address <span>*</span></label>
            <div className="vendor-business-input">
              <Mail aria-hidden="true" />
              <input autoComplete="email" id="owner-email" maxLength={254} onChange={(event) => update("email", event.target.value)} placeholder="Enter owner's email address" required type="email" value={value.email} />
            </div>
          </div>
          <div className="vendor-business-field">
            <label htmlFor="owner-date-of-birth">Date of Birth <span>*</span></label>
            <div className="vendor-business-input">
              <CalendarDays aria-hidden="true" />
              <input autoComplete="bday" id="owner-date-of-birth" name="ownerDateOfBirth" onChange={(event) => { event.currentTarget.setCustomValidity(""); update("dateOfBirth", event.target.value); }} required type="date" value={value.dateOfBirth} />
            </div>
          </div>
          <div className="vendor-business-field">
            <label htmlFor="owner-gender">Gender <span>*</span></label>
            <div className="vendor-business-input">
              <VenusAndMars aria-hidden="true" />
              <select id="owner-gender" onChange={(event) => update("gender", event.target.value)} required value={value.gender}>
                <option disabled value="">Select gender</option>
                <option value="female">Female</option>
                <option value="male">Male</option>
                <option value="other">Another gender</option>
                <option value="prefer_not_to_say">Prefer not to say</option>
              </select>
              <ChevronDown aria-hidden="true" className="vendor-business-chevron" />
            </div>
          </div>
          <div className="vendor-business-field">
            <label htmlFor="owner-phone">Phone Number <span>*</span></label>
            <div className="vendor-business-input">
              <Phone aria-hidden="true" />
              <input autoComplete="tel-national" id="owner-phone" inputMode="numeric" maxLength={11} onChange={(event) => update("phone", event.currentTarget.value.replace(/\D/g, "").slice(0, 11))} pattern="[0-9]{11}" placeholder="07022123232" required title="Enter exactly 11 digits." type="tel" value={value.phone} />
            </div>
          </div>
          <div className="vendor-business-field">
            <label htmlFor="owner-nin">National Identification Number (NIN) <span>*</span></label>
            <div className="vendor-business-input">
              <UserRound aria-hidden="true" />
              <input autoComplete="off" id="owner-nin" inputMode="numeric" maxLength={11} onChange={(event) => update("nin", event.currentTarget.value.replace(/\D/g, "").slice(0, 11))} pattern="[0-9]{11}" placeholder="Enter the owner's 11-digit NIN" required value={value.nin} />
            </div>
          </div>
          <div className="vendor-business-field">
            <label>
              <input
                checked={value.ninConsent}
                onChange={(event) => onChange({ ...value, ninConsent: event.currentTarget.checked })}
                required
                type="checkbox"
              />
              I authorize QoreID to verify the business owner&apos;s NIN with NIMC for this registration.
            </label>
          </div>
          <button className="vendor-business-next" type="submit">Continue</button>
          <button className="vendor-business-back-link" onClick={onBack} type="button">Back</button>
        </form>
      </div>
    </div>
  );
}
