"use client";

import { Check, ChevronLeft, Eye, EyeOff, LockKeyhole, ShieldCheck } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import { getSignupPasswordRequirements, meetsSignupPasswordRequirements } from "@/lib/signup-password";
import { VendorBusinessProgress } from "./vendor-business-information";
import "./vendor-business-information.css";

export type VendorPassword = { password: string; confirmPassword: string };

export function VendorPasswordRequirements({ id, password }: { id: string; password: string }) {
  return (
    <ul className="vendor-password-requirements" id={id}>
      {getSignupPasswordRequirements(password).map(({ label, satisfied }) => (
        <li key={label}>
          <span className={satisfied ? "is-satisfied" : ""}>
            <Check aria-hidden="true" size={14} />
          </span>
          {label}
          <span className="vendor-password-status">: {satisfied ? "met" : "not met"}</span>
        </li>
      ))}
    </ul>
  );
}

export function VendorPasswordForm({ value, onChange, onContinue, onBack, email, error: serverError, pending = false }: {
  value: VendorPassword;
  onChange: (value: VendorPassword) => void;
  onContinue: () => void;
  onBack: () => void;
  email: string;
  error?: string;
  pending?: boolean;
}) {
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [error, setError] = useState("");

  function submit() {
    if (!meetsSignupPasswordRequirements(value.password)) {
      setError("Complete all password requirements before continuing.");
    } else if (value.password !== value.confirmPassword) {
      setError("Those passwords do not match.");
    } else {
      setError("");
      onContinue();
    }
  }

  return (
    <div className="vendor-business-container">
      <button aria-label="Back to bank and payout information" className="vendor-business-back" disabled={pending} onClick={onBack} type="button">
        <ChevronLeft aria-hidden="true" size={24} />
      </button>
      <div className="vendor-business-content">
        <Image alt="MarketPlace: Shop, Sell, Grow" className="vendor-business-logo" height={110} src="/header.png" width={344} priority />
        <VendorBusinessProgress current={8} />
        <Image alt="" className="vendor-business-hero" height={500} src="/passicon.svg" width={1000} priority />
        <h1 className="vendor-business-title vendor-owner-title" id="signup-title">Password Creation &amp; <span>Account Security</span></h1>
        <p className="vendor-business-subtitle">Create a strong password to keep your account safe and secure.</p>
        <p className="vendor-business-subtitle">A verification code will be sent to your owner email: <strong>{email}</strong>.</p>
        <form className="vendor-business-form" onSubmit={(event) => { event.preventDefault(); submit(); }}>
          <div className="vendor-business-field">
            <label htmlFor="vendor-new-password">Password *</label>
            <div className="vendor-business-input">
              <LockKeyhole aria-hidden="true" />
              <input aria-describedby="vendor-password-requirements" autoComplete="new-password" id="vendor-new-password" onChange={(event) => { onChange({ ...value, password: event.target.value }); setError(""); }} placeholder="Enter password" required type={showPassword ? "text" : "password"} value={value.password} />
              <button aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword} className="vendor-password-toggle" onClick={() => setShowPassword(!showPassword)} type="button">{showPassword ? <EyeOff size={20} /> : <Eye size={20} />}</button>
            </div>
          </div>
          <VendorPasswordRequirements id="vendor-password-requirements" password={value.password} />
          <div className="vendor-business-field">
            <label htmlFor="vendor-confirm-password">Confirm Password *</label>
            <div className="vendor-business-input">
              <LockKeyhole aria-hidden="true" />
              <input autoComplete="new-password" id="vendor-confirm-password" onChange={(event) => { onChange({ ...value, confirmPassword: event.target.value }); setError(""); }} placeholder="Confirm password" required type={showConfirmation ? "text" : "password"} value={value.confirmPassword} />
              <button aria-label={showConfirmation ? "Hide confirm password" : "Show confirm password"} aria-pressed={showConfirmation} className="vendor-password-toggle" onClick={() => setShowConfirmation(!showConfirmation)} type="button">{showConfirmation ? <EyeOff size={20} /> : <Eye size={20} />}</button>
            </div>
          </div>
          <div className="vendor-document-security">
            <ShieldCheck aria-hidden="true" size={32} />
            <span><strong>Your information is protected</strong><small>Choose a unique password to help keep your account secure.</small></span>
          </div>
          {error && <p className="vendor-document-error" role="alert">{error}</p>}
          {serverError && <p className="vendor-document-error" role="alert">{serverError}</p>}
          <button className="vendor-business-next" disabled={pending} type="submit">{pending ? "Creating vendor account..." : "Continue"}</button>
          <button className="vendor-business-back-link" disabled={pending} onClick={onBack} type="button">Back</button>
        </form>
      </div>
    </div>
  );
}
