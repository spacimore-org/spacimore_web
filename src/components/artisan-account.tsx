"use client";

import { ChevronLeft, Mail, Phone, UserRound } from "lucide-react";
import Image from "next/image";

export type ArtisanAccountDetails = {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  phoneCountryCode: string;
};

export function ArtisanAccountForm({
  value,
  onChange,
  onContinue,
  onBack,
}: {
  value: ArtisanAccountDetails;
  onChange: (value: ArtisanAccountDetails) => void;
  onContinue: () => void;
  onBack: () => void;
}) {
  function update(field: keyof ArtisanAccountDetails, nextValue: string) {
    onChange({ ...value, [field]: nextValue });
  }

  return (
    <div className="vendor-business-container vendor-store-container artisan-account-container">
      <button
        aria-label="Back to Artisan welcome"
        className="vendor-business-back"
        onClick={onBack}
        type="button"
      >
        <ChevronLeft aria-hidden="true" size={24} />
      </button>
      <div className="vendor-business-content artisan-account-content">
        <Image
          alt="MarketPlace: Shop, Sell, Grow"
          className="vendor-business-logo"
          height={110}
          priority
          src="/header.png"
          width={344}
        />
        <ol className="artisan-account-progress" aria-label="Artisan account setup progress">
          <li aria-current="step"><span>1</span><small>Account</small></li>
          <li><span>2</span><small>Profile</small></li>
          <li><span>3</span><small>Verify</small></li>
        </ol>
        <h1 className="vendor-business-title" id="signup-title">
          Create Your <span>Artisan Account</span>
        </h1>
        <p className="vendor-business-subtitle">
          Start by creating the account you will use to receive bookings.
        </p>

        <form
          className="vendor-business-form vendor-store-form artisan-account-form"
          onSubmit={(event) => {
            event.preventDefault();
            onContinue();
          }}
        >
          <input name="accountType" type="hidden" value="service_provider" />
          <input name="accountOption" type="hidden" value="provide_service" />

          <div className="vendor-personal-name-row">
            <div className="vendor-business-field">
              <label htmlFor="artisan-first-name">First Name *</label>
              <div className="vendor-business-input">
                <UserRound aria-hidden="true" />
                <input
                  autoComplete="given-name"
                  id="artisan-first-name"
                  name="firstName"
                  onChange={(event) => update("firstName", event.currentTarget.value)}
                  placeholder="Enter first name"
                  required
                  value={value.firstName}
                />
              </div>
            </div>
            <div className="vendor-business-field">
              <label htmlFor="artisan-last-name">Last Name *</label>
              <div className="vendor-business-input">
                <UserRound aria-hidden="true" />
                <input
                  autoComplete="family-name"
                  id="artisan-last-name"
                  name="lastName"
                  onChange={(event) => update("lastName", event.currentTarget.value)}
                  placeholder="Enter last name"
                  required
                  value={value.lastName}
                />
              </div>
            </div>
          </div>

          <div className="vendor-business-field">
            <label htmlFor="artisan-email">Email Address *</label>
            <div className="vendor-business-input">
              <Mail aria-hidden="true" />
              <input
                autoComplete="email"
                id="artisan-email"
                name="email"
                onChange={(event) => update("email", event.currentTarget.value)}
                placeholder="you@spacimore.com"
                required
                type="email"
                value={value.email}
              />
            </div>
          </div>

          <div className="vendor-business-field">
            <label htmlFor="artisan-phone">Phone Number *</label>
            <div className="artisan-phone-row">
              <select
                aria-label="Country calling code"
                name="phoneCountryCode"
                onChange={(event) => update("phoneCountryCode", event.currentTarget.value)}
                value={value.phoneCountryCode}
              >
                <option value="+234">+234</option>
                <option value="+233">+233</option>
                <option value="+44">+44</option>
                <option value="+1">+1</option>
              </select>
              <div className="vendor-business-input">
                <Phone aria-hidden="true" />
                <input
                  autoComplete="tel-national"
                  id="artisan-phone"
                  inputMode="numeric"
                  maxLength={10}
                  name="phone"
                  onChange={(event) => update("phone", event.currentTarget.value.replace(/\D/g, "").slice(0, 10))}
                  pattern="[0-9]{7,10}"
                  placeholder="Phone number"
                  required
                  type="tel"
                  value={value.phone}
                />
              </div>
            </div>
          </div>

          <button className="vendor-business-next" type="submit">
            Continue
          </button>
        </form>
      </div>
    </div>
  );
}
