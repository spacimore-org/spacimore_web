"use client";

import { ChevronLeft, CloudUpload, ShieldCheck } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import { VendorBusinessProgress } from "./vendor-business-information";
import "./vendor-business-information.css";

export type VendorBusinessDocuments = {
  businessDocument: File | null;
  identityDocument: File | null;
  businessLogo: File | null;
  additionalDocument: File | null;
};

const fields = [
  { key: "businessDocument", label: "Business Registration Certificate", detail: "PDF, JPG or PNG", required: true },
  { key: "identityDocument", label: "Owner's ID Card", detail: "National ID, Driver's License or Passport", required: true },
  { key: "businessLogo", label: "Business Logo", detail: "JPG or PNG · Max 2 MB", required: false },
  { key: "additionalDocument", label: "Additional Documents", detail: "One file: Business License, Tax ID, etc.", required: false },
] as const;

export function VendorBusinessDocumentsForm({ value, onChange, onContinue, onBack }: {
  value: VendorBusinessDocuments;
  onChange: (value: VendorBusinessDocuments) => void;
  onContinue: () => void;
  onBack: () => void;
}) {
  const [error, setError] = useState("");

  function continueForm() {
    if (!value.businessDocument || !value.identityDocument) {
      setError("Upload your business registration certificate and owner's ID card.");
      return;
    }
    const files = Object.values(value).filter((file): file is File => file !== null);
    if (files.some((file) => !["application/pdf", "image/jpeg", "image/png"].includes(file.type) || file.size === 0)) {
      setError("Documents must be PDF, JPG or PNG files.");
      return;
    }
    if (value.businessLogo && (!["image/jpeg", "image/png"].includes(value.businessLogo.type) || value.businessLogo.size > 2 * 1024 * 1024)) {
      setError("The business logo must be a JPG or PNG no larger than 2 MB.");
      return;
    }
    if (files.reduce((total, file) => total + file.size, 0) > 4 * 1024 * 1024) {
      setError("The combined size of all uploads must be no more than 4 MB.");
      return;
    }
    setError("");
    onContinue();
  }

  return (
    <div className="vendor-business-container">
      <button aria-label="Back to business category" className="vendor-business-back" onClick={onBack} type="button">
        <ChevronLeft aria-hidden="true" size={24} />
      </button>
      <div className="vendor-business-content">
        <Image alt="MarketPlace: Shop, Sell, Grow" className="vendor-business-logo" height={110} src="/header.png" width={344} priority />
        <VendorBusinessProgress current={6} />
        <Image alt="" className="vendor-business-hero" height={500} src="/docicon.svg" width={1000} priority />
        <h1 className="vendor-business-title vendor-owner-title" id="signup-title">Business Documents &amp; <span>Verification</span></h1>
        <p className="vendor-business-subtitle">Upload the required documents to verify your business.</p>
        <form className="vendor-business-form" onSubmit={(event) => { event.preventDefault(); continueForm(); }}>
          {fields.map(({ key, label, detail, required }) => (
            <div className="vendor-document-field" key={key}>
              <label className="vendor-document-label" htmlFor={`vendor-${key}`}>{label} {required ? "*" : "(Optional)"}</label>
              <label className="vendor-document-upload" htmlFor={`vendor-${key}`}>
                <CloudUpload aria-hidden="true" size={32} />
                <span><strong>{value[key] ? "Change file" : "Tap to upload"}</strong><small>{value[key]?.name || detail}</small></span>
              </label>
              <input
                accept={key === "businessLogo" ? "image/jpeg,image/png" : "application/pdf,image/jpeg,image/png"}
                className="vendor-document-input"
                id={`vendor-${key}`}
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0];
                  if (file) onChange({ ...value, [key]: file });
                  event.currentTarget.value = "";
                  setError("");
                }}
                type="file"
              />
              {value[key] && <button className="vendor-document-remove" onClick={() => { onChange({ ...value, [key]: null }); setError(""); }} type="button">Remove {label}</button>}
            </div>
          ))}
          <div className="vendor-document-security">
            <ShieldCheck aria-hidden="true" size={32} />
            <span><strong>Your information is private</strong><small>Documents are stored privately for verification.</small></span>
          </div>
          <p className="vendor-document-limit">PDF, JPG or PNG. All uploads combined: maximum 4 MB.</p>
          {error && <p className="vendor-document-error" role="alert">{error}</p>}
          <button className="vendor-business-next" type="submit">Continue</button>
          <button className="vendor-business-back-link" onClick={onBack} type="button">Back</button>
        </form>
      </div>
    </div>
  );
}
