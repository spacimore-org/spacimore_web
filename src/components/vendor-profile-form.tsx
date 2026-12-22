"use client";

import { useActionState } from "react";
import {
  BadgeCheck,
  Clock3,
  Mail,
  MapPin,
  Phone,
  Store,
  UserRound,
} from "lucide-react";
import {
  updateVendorProfileAction,
  type VendorProfileState,
} from "@/app/vendor/profile/actions";

type VendorProfile = {
  seller_type: string;
  first_name: string;
  last_name: string;
  legal_full_name: string;
  business_name: string | null;
  registration_number: string | null;
  business_type: string | null;
  business_address: string | null;
  business_category: string | null;
  years_in_business: string | null;
  contact_email: string;
  contact_phone: string;
  store_name: string | null;
  store_description: string | null;
  store_social_media: string | null;
  store_category: string | null;
  store_address: string | null;
  store_opening_time: string | null;
  store_closing_time: string | null;
  business_description: string | null;
  business_phone: string | null;
  business_alternative_phone: string | null;
  business_email: string | null;
  business_website: string | null;
  preferred_contact_method: string | null;
  business_contact_name: string | null;
  business_contact_email: string | null;
  business_contact_phone: string | null;
};

const initialState: VendorProfileState = {};

export function VendorProfileForm({ profile }: { profile: VendorProfile }) {
  const [state, action, pending] = useActionState(updateVendorProfileAction, initialState);
  const isBusiness = profile.seller_type === "business";

  return (
    <form action={action} className="vendor-product-form vendor-profile-form">
      <section aria-labelledby="vendor-identity">
        <div className="vendor-profile-section-heading">
          <span className="vendor-profile-section-icon"><BadgeCheck aria-hidden="true" size={20} /></span>
          <div>
            <h2 id="vendor-identity">Verified information</h2>
            <p>Details confirmed during account approval</p>
          </div>
        </div>
        <dl className="vendor-profile-detail-list">
          <div>
            <dt>Legal name</dt>
            <dd>{profile.legal_full_name || `${profile.first_name} ${profile.last_name}`}</dd>
          </div>
        </dl>
        {isBusiness ? (
          <dl className="vendor-profile-detail-list">
            <div><dt>Business</dt><dd>{profile.business_name ?? "Not provided"}</dd></div>
            <div><dt>Registration number</dt><dd>{profile.registration_number ?? "Not provided"}</dd></div>
            <div><dt>Business type</dt><dd>{profile.business_type ?? "Not provided"}</dd></div>
            <div><dt>Application address</dt><dd>{profile.business_address ?? "Not provided"}</dd></div>
            <div><dt>Business category</dt><dd>{profile.business_category ?? "Not provided"}</dd></div>
            <div><dt>Years in business</dt><dd>{profile.years_in_business ?? "Not provided"}</dd></div>
          </dl>
        ) : null}
      </section>

      <section aria-labelledby="vendor-contact">
        <div className="vendor-profile-section-heading">
          <span className="vendor-profile-section-icon"><UserRound aria-hidden="true" size={20} /></span>
          <div>
            <h2 id="vendor-contact">Contact information</h2>
            <p>Primary ways customers can reach you</p>
          </div>
        </div>
        <div className="vendor-product-row">
          <label><span className="vendor-profile-field-label"><Mail aria-hidden="true" size={15} />Contact email</span><input autoComplete="email" defaultValue={profile.contact_email} maxLength={254} name="contact_email" required type="email" /></label>
          <label><span className="vendor-profile-field-label"><Phone aria-hidden="true" size={15} />Contact phone</span><input autoComplete="tel" defaultValue={profile.contact_phone} maxLength={24} name="contact_phone" required type="tel" /></label>
        </div>
      </section>

      <section aria-labelledby="vendor-store">
        <div className="vendor-profile-section-heading">
          <span className="vendor-profile-section-icon"><Store aria-hidden="true" size={20} /></span>
          <div>
            <h2 id="vendor-store">Store information</h2>
            <p>Public details shoppers see about your store</p>
          </div>
        </div>
        <label><span className="vendor-profile-field-label">Store name</span><input defaultValue={profile.store_name ?? ""} maxLength={100} name="store_name" /></label>
        <label><span className="vendor-profile-field-label">Store description</span><textarea defaultValue={profile.store_description ?? ""} maxLength={1000} name="store_description" rows={4} /></label>
        <div className="vendor-product-row">
          <label>Store category<input defaultValue={profile.store_category ?? ""} maxLength={100} name="store_category" /></label>
          <label><span className="vendor-profile-field-label"><MapPin aria-hidden="true" size={15} />Store address</span><input defaultValue={profile.store_address ?? ""} maxLength={300} name="store_address" /></label>
          <label>Social media link<input defaultValue={profile.store_social_media ?? ""} maxLength={300} name="store_social_media" type="url" /></label>
        </div>
        <div className="vendor-product-row">
          <label><span className="vendor-profile-field-label"><Clock3 aria-hidden="true" size={15} />Opening time</span><input defaultValue={profile.store_opening_time?.slice(0, 5) ?? ""} name="store_opening_time" type="time" /></label>
          <label><span className="vendor-profile-field-label"><Clock3 aria-hidden="true" size={15} />Closing time</span><input defaultValue={profile.store_closing_time?.slice(0, 5) ?? ""} name="store_closing_time" type="time" /></label>
        </div>
      </section>

      {isBusiness ? (
        <section aria-labelledby="vendor-business-contact">
          <div className="vendor-profile-section-heading">
            <span className="vendor-profile-section-icon"><Phone aria-hidden="true" size={20} /></span>
            <div>
              <h2 id="vendor-business-contact">Business contact details</h2>
              <p>Additional contacts and communication preferences</p>
            </div>
          </div>
          <label>Business description<textarea defaultValue={profile.business_description ?? ""} maxLength={1500} name="business_description" rows={4} /></label>
          <div className="vendor-product-row">
            <label>Business contact name<input defaultValue={profile.business_contact_name ?? ""} maxLength={120} name="business_contact_name" required /></label>
            <label>Business contact email<input defaultValue={profile.business_contact_email ?? ""} maxLength={254} name="business_contact_email" required type="email" /></label>
            <label>Business contact phone<input defaultValue={profile.business_contact_phone ?? ""} maxLength={24} name="business_contact_phone" required type="tel" /></label>
          </div>
          <div className="vendor-product-row">
            <label>Business email<input defaultValue={profile.business_email ?? ""} maxLength={254} name="business_email" type="email" /></label>
            <label>Business phone<input defaultValue={profile.business_phone ?? ""} maxLength={24} name="business_phone" type="tel" /></label>
            <label>Alternative phone<input defaultValue={profile.business_alternative_phone ?? ""} maxLength={24} name="business_alternative_phone" type="tel" /></label>
          </div>
          <div className="vendor-product-row">
            <label>Website<input defaultValue={profile.business_website ?? ""} maxLength={300} name="business_website" type="url" /></label>
            <label>Preferred contact method
              <select defaultValue={profile.preferred_contact_method ?? ""} name="preferred_contact_method">
                <option value="">Not specified</option>
                <option value="email">Email</option>
                <option value="phone">Phone</option>
                <option value="whatsapp">WhatsApp</option>
              </select>
            </label>
          </div>
        </section>
      ) : null}

      {state.error ? <p className="vendor-product-error" role="alert">{state.error}</p> : null}
      {state.done ? <p className="vendor-product-done" role="status">{state.done}</p> : null}
      <div className="vendor-product-actions">
        <button className="primary" disabled={pending} type="submit">{pending ? "Saving…" : "Save profile"}</button>
      </div>
    </form>
  );
}
