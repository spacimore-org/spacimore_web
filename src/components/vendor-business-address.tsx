"use client";

import { ChevronDown, ChevronLeft, Globe, Home, Mail, Map, MapPin } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import { VendorBusinessProgress } from "./vendor-business-information";
import "./vendor-business-information.css";

export type VendorBusinessAddress = {
  street: string;
  city: string;
  state: string;
  country: string;
  postalCode: string;
  latitude: string;
  longitude: string;
};

interface VendorBusinessAddressProps {
  value: VendorBusinessAddress;
  onChange: (value: VendorBusinessAddress) => void;
  onContinue: () => void;
  onBack: () => void;
}

const nigerianStates = [
  "Abia", "Adamawa", "Akwa Ibom", "Anambra", "Bauchi", "Bayelsa", "Benue", "Borno",
  "Cross River", "Delta", "Ebonyi", "Edo", "Ekiti", "Enugu", "Federal Capital Territory",
  "Gombe", "Imo", "Jigawa", "Kaduna", "Kano", "Katsina", "Kebbi", "Kogi", "Kwara",
  "Lagos", "Nasarawa", "Niger", "Ogun", "Ondo", "Osun", "Oyo", "Plateau", "Rivers",
  "Sokoto", "Taraba", "Yobe", "Zamfara",
];

export function VendorBusinessAddressForm({ value, onChange, onContinue, onBack }: VendorBusinessAddressProps) {
  const [showCoordinates, setShowCoordinates] = useState(Boolean(value.latitude || value.longitude));
  const [locationError, setLocationError] = useState("");

  function update(field: keyof VendorBusinessAddress, nextValue: string) {
    if (field === "latitude" || field === "longitude") setLocationError("");
    onChange({ ...value, [field]: nextValue });
  }

  return (
    <div className="vendor-business-container">
      <button aria-label="Back to business contact information" className="vendor-business-back" onClick={onBack} type="button">
        <ChevronLeft aria-hidden="true" size={24} />
      </button>
      <div className="vendor-business-content">
        <Image alt="MarketPlace: Shop, Sell, Grow" className="vendor-business-logo" height={110} src="/header.png" width={344} priority />
        <VendorBusinessProgress current={4} />
        <Image alt="" className="vendor-business-hero" height={492} src="/addicon.svg" width={1000} priority />
        <h1 className="vendor-business-title vendor-owner-title" id="signup-title">Business Address <span>Information</span></h1>
        <p className="vendor-business-subtitle">Tell us where your business is located.</p>

        <form className="vendor-business-form" onSubmit={(event) => {
          event.preventDefault();
          for (const [field, text] of [
            ["addressStreet", value.street], ["addressCity", value.city],
            ["addressState", value.state], ["addressCountry", value.country],
          ]) {
            const input = event.currentTarget.elements.namedItem(field);
            if (input instanceof HTMLInputElement && !text.trim()) {
              input.setCustomValidity("Please complete this field.");
              input.reportValidity();
              return;
            }
          }
          if ((value.latitude || value.longitude) &&
            (!value.latitude || !value.longitude || value.latitude.length > 32 || value.longitude.length > 32 || !Number.isFinite(Number(value.latitude)) ||
              !Number.isFinite(Number(value.longitude)) || Math.abs(Number(value.latitude)) > 90 ||
              Math.abs(Number(value.longitude)) > 180)) {
            setShowCoordinates(true);
            setLocationError("Enter both coordinates: latitude from -90 to 90 and longitude from -180 to 180.");
            return;
          }
          setLocationError("");
          onContinue();
        }}>
          <div className="vendor-business-field">
            <label htmlFor="business-address-street">Business Address <span>*</span></label>
            <div className="vendor-business-input">
              <Home aria-hidden="true" />
              <input autoComplete="address-line1" id="business-address-street" maxLength={300} name="addressStreet" onChange={(event) => { event.currentTarget.setCustomValidity(""); update("street", event.target.value); }} placeholder="Enter business address" required value={value.street} />
            </div>
          </div>
          <div className="vendor-business-field">
            <label htmlFor="business-address-city">City <span>*</span></label>
            <div className="vendor-business-input">
              <MapPin aria-hidden="true" />
              <input autoComplete="address-level2" id="business-address-city" maxLength={100} name="addressCity" onChange={(event) => { event.currentTarget.setCustomValidity(""); update("city", event.target.value); }} placeholder="Enter city" required value={value.city} />
            </div>
          </div>
          <div className="vendor-business-field">
            <label htmlFor="business-address-state">State <span>*</span></label>
            <div className="vendor-business-input">
              <Map aria-hidden="true" />
              <input autoComplete="address-level1" id="business-address-state" list="business-address-states" maxLength={100} name="addressState" onChange={(event) => { event.currentTarget.setCustomValidity(""); update("state", event.target.value); }} placeholder="Select or enter state" required value={value.state} />
              <datalist id="business-address-states">{nigerianStates.map((state) => <option key={state} value={state} />)}</datalist>
              <ChevronDown aria-hidden="true" className="vendor-business-chevron" />
            </div>
          </div>
          <div className="vendor-business-field">
            <label htmlFor="business-address-country">Country <span>*</span></label>
            <div className="vendor-business-input">
              <Globe aria-hidden="true" />
              <input autoComplete="country-name" id="business-address-country" list="business-address-countries" maxLength={100} name="addressCountry" onChange={(event) => { event.currentTarget.setCustomValidity(""); update("country", event.target.value); }} placeholder="Select or enter country" required value={value.country} />
              <datalist id="business-address-countries">
                {["Nigeria", "Ghana", "Kenya", "South Africa", "United Kingdom", "United States", "India", "United Arab Emirates", "Australia", "France"].map((country) => <option key={country} value={country} />)}
              </datalist>
              <ChevronDown aria-hidden="true" className="vendor-business-chevron" />
            </div>
          </div>
          <div className="vendor-business-field">
            <label htmlFor="business-address-postal">Postal Code (Optional)</label>
            <div className="vendor-business-input">
              <Mail aria-hidden="true" />
              <input autoComplete="postal-code" id="business-address-postal" maxLength={30} onChange={(event) => update("postalCode", event.target.value)} placeholder="Enter postal code" value={value.postalCode} />
            </div>
          </div>
          <div className="vendor-business-field">
            <span className="vendor-address-location-label">Business Location on Map (Optional)</span>
            <button aria-expanded={showCoordinates} aria-controls="business-location-coordinates" className="vendor-address-map-button" onClick={() => setShowCoordinates(!showCoordinates)} type="button">
              <MapPin aria-hidden="true" size={20} /> Pick Location on Map
            </button>
          </div>
          {showCoordinates && (
            <div className="vendor-address-coordinates" id="business-location-coordinates">
              <p>Map selection is not configured. Enter coordinates to specify a location.</p>
              {locationError && <p role="alert">{locationError}</p>}
              <div className="vendor-address-coordinate-fields">
                <div className="vendor-business-field">
                  <label htmlFor="business-latitude">Latitude</label>
                  <div className="vendor-business-input">
                    <input id="business-latitude" max="90" min="-90" onChange={(event) => update("latitude", event.target.value)} placeholder="e.g. 6.5244" required={Boolean(value.longitude)} step="any" type="number" value={value.latitude} />
                  </div>
                </div>
                <div className="vendor-business-field">
                  <label htmlFor="business-longitude">Longitude</label>
                  <div className="vendor-business-input">
                    <input id="business-longitude" max="180" min="-180" onChange={(event) => update("longitude", event.target.value)} placeholder="e.g. 3.3792" required={Boolean(value.latitude)} step="any" type="number" value={value.longitude} />
                  </div>
                </div>
              </div>
            </div>
          )}
          <button className="vendor-business-next" type="submit">Continue</button>
          <button className="vendor-business-back-link" onClick={onBack} type="button">Back</button>
        </form>
      </div>
    </div>
  );
}
