"use client";

import { CalendarDays, ChevronDown, ChevronLeft, Info, Mail, Phone, UserRound, VenusAndMars } from "lucide-react";
import Image from "next/image";
import { VendorStoreProgress } from "./vendor-store-information";
import "./vendor-store-information.css";

export type VendorIndividualPersonalInformation = {
  firstName: string;
  lastName: string;
  email: string;
  dateOfBirth: string;
  gender: string;
  phone: string;
  nin: string;
};

interface VendorIndividualPersonalInformationProps {
  value: VendorIndividualPersonalInformation;
  onChange: (value: VendorIndividualPersonalInformation) => void;
  onContinue: () => void;
  onBack: () => void;
  error?: string;
  pending?: boolean;
}

export function VendorIndividualPersonalInformationForm({
  value,
  onChange,
  onContinue,
  onBack,
  error,
  pending = false,
}: VendorIndividualPersonalInformationProps) {
  function update(field: keyof VendorIndividualPersonalInformation, nextValue: string) {
    onChange({ ...value, [field]: nextValue });
  }

  return (
    <div className="vendor-business-container vendor-store-container">
      <button aria-label="Back to store information" className="vendor-business-back" onClick={onBack} type="button">
        <ChevronLeft aria-hidden="true" size={24} />
      </button>
      <div className="vendor-business-content">
        <Image alt="MarketPlace: Shop, Sell, Grow" className="vendor-business-logo" height={110} src="/header.png" width={344} priority />
        <VendorStoreProgress current={2} />
        <Image alt="" className="vendor-business-hero" height={410} src="/manbag.svg" width={800} priority />
        <h1 className="vendor-business-title" id="signup-title">Owner&apos;s Personal <span>Information</span></h1>
        <p className="vendor-business-subtitle">Tell us a little about yourself.</p>
        <form className="vendor-business-form vendor-store-form" onSubmit={(event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const firstName = form.elements.namedItem("personalFirstName");
          const lastName = form.elements.namedItem("personalLastName");
          const dateOfBirth = form.elements.namedItem("personalDateOfBirth");
          if (firstName instanceof HTMLInputElement && !value.firstName.trim()) {
            firstName.setCustomValidity("Enter your first name.");
            firstName.reportValidity();
            return;
          }
          if (lastName instanceof HTMLInputElement && !value.lastName.trim()) {
            lastName.setCustomValidity("Enter your last name.");
            lastName.reportValidity();
            return;
          }
          if (dateOfBirth instanceof HTMLInputElement && value.dateOfBirth > new Date().toISOString().slice(0, 10)) {
            dateOfBirth.setCustomValidity("Enter a date of birth that is not in the future.");
            dateOfBirth.reportValidity();
            return;
          }
          onContinue();
        }}>
          <div className="vendor-personal-name-row">
            <div className="vendor-business-field">
              <label htmlFor="vendor-personal-first-name">First Name *</label>
              <div className="vendor-business-input">
                <UserRound aria-hidden="true" />
                <input autoComplete="given-name" id="vendor-personal-first-name" maxLength={100} name="personalFirstName" onChange={(event) => { event.currentTarget.setCustomValidity(""); update("firstName", event.currentTarget.value); }} placeholder="Enter first name" required value={value.firstName} />
              </div>
            </div>
            <div className="vendor-business-field">
              <label htmlFor="vendor-personal-last-name">Last Name *</label>
              <div className="vendor-business-input">
                <UserRound aria-hidden="true" />
                <input autoComplete="family-name" id="vendor-personal-last-name" maxLength={100} name="personalLastName" onChange={(event) => { event.currentTarget.setCustomValidity(""); update("lastName", event.currentTarget.value); }} placeholder="Enter last name" required value={value.lastName} />
              </div>
            </div>
          </div>
          <div className="vendor-business-field">
            <label htmlFor="vendor-personal-email">Email Address *</label>
            <div className="vendor-business-input">
              <Mail aria-hidden="true" />
              <input autoComplete="email" id="vendor-personal-email" maxLength={254} name="personalEmail" onChange={(event) => update("email", event.currentTarget.value)} placeholder="Enter your email address" required type="email" value={value.email} />
            </div>
          </div>
          <div className="vendor-personal-paired-row">
            <div className="vendor-business-field">
              <label htmlFor="vendor-personal-date-of-birth">Date of Birth *</label>
              <div className="vendor-business-input">
                <CalendarDays aria-hidden="true" />
                <input autoComplete="bday" id="vendor-personal-date-of-birth" max={new Date().toISOString().slice(0, 10)} name="personalDateOfBirth" onChange={(event) => { event.currentTarget.setCustomValidity(""); update("dateOfBirth", event.currentTarget.value); }} required type="date" value={value.dateOfBirth} />
              </div>
            </div>
            <div className="vendor-business-field">
              <label htmlFor="vendor-personal-gender">Gender *</label>
              <div className="vendor-business-input">
                <VenusAndMars aria-hidden="true" />
                <select id="vendor-personal-gender" name="personalGender" onChange={(event) => update("gender", event.currentTarget.value)} required value={value.gender}>
                  <option disabled value="">Select gender</option>
                  <option value="female">Female</option>
                  <option value="male">Male</option>
                  <option value="other">Another gender</option>
                  <option value="prefer_not_to_say">Prefer not to say</option>
                </select>
                <ChevronDown aria-hidden="true" className="vendor-business-chevron" />
              </div>
            </div>
          </div>
          <div className="vendor-personal-paired-row">
            <div className="vendor-business-field">
              <label htmlFor="vendor-personal-phone">Phone Number *</label>
              <div className="vendor-business-input">
                <Phone aria-hidden="true" />
                <input autoComplete="tel" id="vendor-personal-phone" inputMode="numeric" maxLength={11} name="personalPhone" onChange={(event) => update("phone", event.currentTarget.value.replace(/\D/g, "").slice(0, 11))} pattern="[0-9]{11}" placeholder="08152022000" required title="Enter exactly 11 digits." type="tel" value={value.phone} />
              </div>
            </div>
            <div className="vendor-business-field">
              <div className="vendor-nin-label">
                <label htmlFor="vendor-personal-nin">NIN (optional)</label>
                <span className="vendor-nin-info">
                  <button
                    aria-describedby="vendor-personal-nin-tooltip"
                    aria-label="What is NIN?"
                    type="button"
                  >
                    <Info aria-hidden="true" size={14} />
                  </button>
                  <span id="vendor-personal-nin-tooltip" role="tooltip">
                    National Identification Number
                  </span>
                </span>
              </div>
              {/* <small className="vendor-nin-help">Not needed for account verification and won&apos;t be saved during signup.</small> */}
              <div className="vendor-business-input">
                <UserRound aria-hidden="true" />
                <input autoComplete="off" id="vendor-personal-nin" inputMode="numeric" maxLength={11} onChange={(event) => update("nin", event.currentTarget.value.replace(/\D/g, "").slice(0, 11))} pattern="[0-9]{11}" placeholder="Enter 11-digit NIN" value={value.nin} />
              </div>
            </div>
          </div>
          {error && <p className="form-message form-message-error" role="alert">{error}</p>}
          <button className="vendor-business-next" disabled={pending} type="submit">{pending ? "Creating account..." : "Continue"}</button>
          <button className="vendor-business-back-link" disabled={pending} onClick={onBack} type="button">Back</button>
        </form>
      </div>
    </div>
  );
}
