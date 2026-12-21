"use client";

import { Check, ChevronLeft, Eye, EyeOff, LockKeyhole, ShieldCheck } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import { getSignupPasswordRequirements, meetsSignupPasswordRequirements } from "@/lib/signup-password";
import "./vendor-business-information.css";

export type ArtisanPassword = {
  password: string;
  confirmPassword: string;
};

export function ArtisanPasswordForm({
  value,
  onChange,
  onContinue,
  onBack,
  email,
  error,
  pending = false,
}: {
  value: ArtisanPassword;
  onChange: (value: ArtisanPassword) => void;
  onContinue: () => void;
  onBack: () => void;
  email: string;
  error?: string;
  pending?: boolean;
}) {
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [validationError, setValidationError] = useState("");

  function submit() {
    if (!meetsSignupPasswordRequirements(value.password)) {
      setValidationError("Complete all password requirements before continuing.");
      return;
    }
    if (value.password !== value.confirmPassword) {
      setValidationError("Those passwords do not match.");
      return;
    }
    setValidationError("");
    onContinue();
  }

  return (
    <div className="vendor-business-container">
      <button
        aria-label="Back to Artisan account details"
        className="vendor-business-back"
        disabled={pending}
        onClick={onBack}
        type="button"
      >
        <ChevronLeft aria-hidden="true" size={24} />
      </button>
      <div className="vendor-business-content">
        <Image
          alt="MarketPlace: Shop, Sell, Grow"
          className="vendor-business-logo"
          height={110}
          priority
          src="/header.png"
          width={344}
        />
        <ol className="artisan-account-progress artisan-password-progress" aria-label="Artisan account setup progress">
          <li><span>1</span><small>Account</small></li>
          <li aria-current="step"><span>2</span><small>Password</small></li>
          <li><span>3</span><small>Profile</small></li>
          <li><span>4</span><small>Verify</small></li>
        </ol>
        <h1 className="vendor-business-title vendor-owner-title" id="signup-title">
          Password Creation &amp; <span>Account Security</span>
        </h1>
        <p className="vendor-business-subtitle">Create a strong password to keep your account safe and secure.</p>
        <p className="vendor-business-subtitle">
          A verification code will be sent to: <strong>{email}</strong>
        </p>

        <form
          className="vendor-business-form"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <div className="vendor-business-field">
            <label htmlFor="artisan-new-password">Password *</label>
            <div className="vendor-business-input">
              <LockKeyhole aria-hidden="true" />
              <input
                aria-describedby="artisan-password-requirements"
                autoComplete="new-password"
                id="artisan-new-password"
                onChange={(event) => {
                  onChange({ ...value, password: event.currentTarget.value });
                  setValidationError("");
                }}
                placeholder="Enter password"
                required
                type={showPassword ? "text" : "password"}
                value={value.password}
              />
              <button
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
                className="vendor-password-toggle"
                onClick={() => setShowPassword((current) => !current)}
                type="button"
              >
                {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
              </button>
            </div>
          </div>

          <ul className="vendor-password-requirements" id="artisan-password-requirements">
            {getSignupPasswordRequirements(value.password).map(({ label, satisfied }) => (
              <li key={label}>
                <span className={satisfied ? "is-satisfied" : ""}>
                  <Check aria-hidden="true" size={14} />
                </span>
                {label}
                <span className="vendor-password-status">: {satisfied ? "met" : "not met"}</span>
              </li>
            ))}
          </ul>

          <div className="vendor-business-field">
            <label htmlFor="artisan-confirm-password">Confirm Password *</label>
            <div className="vendor-business-input">
              <LockKeyhole aria-hidden="true" />
              <input
                autoComplete="new-password"
                id="artisan-confirm-password"
                onChange={(event) => {
                  onChange({ ...value, confirmPassword: event.currentTarget.value });
                  setValidationError("");
                }}
                placeholder="Confirm password"
                required
                type={showConfirmation ? "text" : "password"}
                value={value.confirmPassword}
              />
              <button
                aria-label={showConfirmation ? "Hide confirm password" : "Show confirm password"}
                aria-pressed={showConfirmation}
                className="vendor-password-toggle"
                onClick={() => setShowConfirmation((current) => !current)}
                type="button"
              >
                {showConfirmation ? <EyeOff size={20} /> : <Eye size={20} />}
              </button>
            </div>
          </div>

          <div className="vendor-document-security">
            <ShieldCheck aria-hidden="true" size={32} />
            <span>
              <strong>Your information is protected</strong>
              <small>Choose a unique password to help keep your account secure.</small>
            </span>
          </div>

          {(validationError || error) && (
            <p className="vendor-document-error" role="alert">{validationError || error}</p>
          )}
          <button className="vendor-business-next" disabled={pending} type="submit">
            {pending ? "Creating Artisan account..." : "Continue"}
          </button>
          <button
            className="vendor-business-back-link"
            disabled={pending}
            onClick={onBack}
            type="button"
          >
            Back
          </button>
        </form>
      </div>
    </div>
  );
}
