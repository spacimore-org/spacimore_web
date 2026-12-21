"use client";

import Image from "next/image";
import { type FormEvent, useEffect, useState, useTransition } from "react";
import { vendorProductCategories } from "@/lib/vendor-product-categories";
import { saveVendorOnboardingStepAction } from "@/app/actions";
import type { VendorOnboardingActionState } from "@/app/actions";
import "./vendor-business-information.css";
import "./vendor-onboarding.css";

type BankOption = { name: string; code: string };

type VendorProfileDraft = {
  seller_type: "individual" | "business";
  onboarding_status: "draft" | "submitted" | "changes_requested";
  review_note: string | null;
  contact_email: string;
  contact_phone: string;
  store_name: string | null;
  store_description: string | null;
  store_social_media: string | null;
  store_category: string | null;
  store_address: string | null;
  store_opening_time: string | null;
  store_closing_time: string | null;
  business_name: string | null;
  registration_number: string | null;
  business_type: string | null;
  business_category: string | null;
  business_product_type: string | null;
  business_description: string | null;
  years_in_business: string | null;
  business_address: string | null;
  business_city: string | null;
  business_state: string | null;
  business_country: string | null;
  business_postal_code: string | null;
  business_contact_name: string | null;
  business_contact_email: string | null;
  business_contact_phone: string | null;
  business_phone: string | null;
  business_alternative_phone: string | null;
  business_website: string | null;
  preferred_contact_method: string | null;
  business_registration_document_path: string | null;
};

type PayoutDraft = {
  bank_name: string;
  bank_code: string;
  account_number: string;
  account_name: string;
} | null;

function text(value: string | null | undefined) {
  return value ?? "";
}

function getStepNames(sellerType: VendorProfileDraft["seller_type"]) {
  return sellerType === "individual"
    ? ["Store details", "Pickup address", "Bank account", "Review"]
    : ["Business details", "Contact & address", "Documents", "Bank account", "Review"];
}

function getInitialStep(profile: VendorProfileDraft, payout: PayoutDraft) {
  if (profile.onboarding_status === "changes_requested") return 1;
  if (profile.seller_type === "individual") {
    if (!profile.store_name || !profile.store_description) return 1;
    if (!profile.store_category || !profile.store_address) return 2;
    return payout ? 4 : 3;
  }
  if (!profile.business_name || !profile.registration_number || !profile.business_type ||
    !profile.business_category || !profile.business_description || !profile.years_in_business) {
    return 1;
  }
  if (!profile.business_address || !profile.business_city || !profile.business_state ||
    !profile.business_country || !profile.business_contact_name || !profile.business_contact_email ||
    !profile.business_contact_phone || !profile.business_phone) {
    return 2;
  }
  if (!profile.business_registration_document_path) return 3;
  return payout ? 5 : 4;
}

export function VendorOnboardingWizard({
  profile,
  payout,
}: {
  profile: VendorProfileDraft;
  payout: PayoutDraft;
}) {
  const [state, setState] = useState<VendorOnboardingActionState>({});
  const [step, setStep] = useState(() => getInitialStep(profile, payout));
  const [pending, startTransition] = useTransition();
  const [banks, setBanks] = useState<BankOption[]>([]);
  const [bankRetry, setBankRetry] = useState(0);
  const [bankRequest, setBankRequest] = useState<{
    step: number;
    status: "loaded" | "error";
  } | null>(null);
  const [bankName, setBankName] = useState(payout?.bank_name ?? "");
  const [bankCode, setBankCode] = useState(payout?.bank_code ?? "");
  const stepNames = getStepNames(profile.seller_type);
  const isBusiness = profile.seller_type === "business";
  const isPayoutStep = isBusiness ? step === 4 : step === 3;
  const isReviewStep = step === stepNames.length;
  const banksLoading = isPayoutStep &&
    (bankRequest?.step !== step || bankRequest.status !== "loaded");
  const bankListError = isPayoutStep && bankRequest?.step === step &&
    bankRequest.status === "error"
    ? "Bank list is temporarily unavailable. Please try again."
    : "";

  useEffect(() => {
    if (!isPayoutStep) return;
    const controller = new AbortController();
    void fetch("/api/paystack/banks", {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        const payload: unknown = await response.json();
        if (
          !response.ok ||
          typeof payload !== "object" ||
          payload === null ||
          !("banks" in payload) ||
          !Array.isArray(payload.banks) ||
          !payload.banks.every((bank) =>
            typeof bank === "object" &&
            bank !== null &&
            "name" in bank &&
            typeof bank.name === "string" &&
            "code" in bank &&
            typeof bank.code === "string"
          )
        ) {
          throw new Error("Bank list is temporarily unavailable. Please try again.");
        }
        setBanks(payload.banks as BankOption[]);
        setBankRequest({ step, status: "loaded" });
      })
      .catch((error: unknown) => {
        if (error instanceof Error && error.name === "AbortError") return;
        setBankRequest({ step, status: "error" });
      });
    return () => controller.abort();
  }, [bankRetry, isPayoutStep, step]);

  function back() {
    setStep((current) => Math.max(1, current - 1));
  }

  function submit(formData: FormData) {
    startTransition(async () => {
      const result = await saveVendorOnboardingStepAction(state, formData);
      setState(result);
      if (result.nextStep) setStep(result.nextStep);
    });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    submit(new FormData(event.currentTarget));
  }

  return (
    <main className="vendor-onboarding-page">
      <div className="vendor-business-container vendor-store-container">
        <div className="vendor-business-content">
          <Image
            alt="MarketPlace: Shop, Sell, Grow"
            className="vendor-business-logo"
            height={110}
            src="/header.png"
            width={344}
            priority
          />
          <div
            aria-label={`${stepNames[step - 1]}, step ${step} of ${stepNames.length}`}
            className="vendor-onboarding-progress"
          >
            <div className="vendor-onboarding-progress-copy">
              <span>VENDOR SETUP · STEP {step} OF {stepNames.length}</span>
              <strong>{stepNames[step - 1]}</strong>
            </div>
            <div className="vendor-onboarding-progress-track">
              <span style={{ width: `${(step / stepNames.length) * 100}%` }} />
            </div>
          </div>
          <h1 className="vendor-business-title vendor-owner-title">
            Complete your <span>vendor setup</span>
          </h1>
          <p className="vendor-business-subtitle">
            Your account is ready. Save each step and submit your details for admin review when you&apos;re finished.
          </p>
          {profile.onboarding_status === "changes_requested" && (
            <p className="vendor-onboarding-review-note" role="status">
              Admin feedback: {profile.review_note || "Please review your application details and submit again."}
            </p>
          )}

          {!isBusiness && step === 1 && (
            <form onSubmit={handleSubmit} className="vendor-business-form vendor-store-form">
              <input name="step" type="hidden" value="store" />
              <Field label="Store name" name="storeName" required value={text(profile.store_name)} maxLength={200} />
              <div className="vendor-business-field">
                <label htmlFor="vendor-onboarding-store-description">Store description *</label>
                <textarea
                  className="vendor-onboarding-textarea"
                  id="vendor-onboarding-store-description"
                  maxLength={500}
                  name="storeDescription"
                  required
                  rows={4}
                  defaultValue={text(profile.store_description)}
                />
              </div>
              <Field label="Social media URL (optional)" name="storeSocialMedia" value={text(profile.store_social_media)} />
              <StepActions pending={pending} error={state.error} onBack={back} isFirst />
            </form>
          )}

          {!isBusiness && step === 2 && (
            <form onSubmit={handleSubmit} className="vendor-business-form vendor-store-form">
              <input name="step" type="hidden" value="pickup" />
              <div className="vendor-business-field">
                <label htmlFor="vendor-onboarding-store-category">Store category *</label>
                <select
                  className="vendor-onboarding-select"
                  defaultValue={text(profile.store_category)}
                  id="vendor-onboarding-store-category"
                  name="storeCategory"
                  required
                >
                  <option value="">Select a category</option>
                  {vendorProductCategories.map(({ category }) => (
                    <option key={category} value={category}>{category}</option>
                  ))}
                </select>
              </div>
              <Field label="Pickup address" name="storeAddress" required value={text(profile.store_address)} maxLength={300} />
              <div className="vendor-onboarding-two-columns">
                <Field label="Opening time (optional)" name="storeOpeningTime" type="time" value={text(profile.store_opening_time)} />
                <Field label="Closing time (optional)" name="storeClosingTime" type="time" value={text(profile.store_closing_time)} />
              </div>
              <StepActions pending={pending} error={state.error} onBack={back} />
            </form>
          )}

          {isBusiness && step === 1 && (
            <form onSubmit={handleSubmit} className="vendor-business-form vendor-store-form">
              <input name="step" type="hidden" value="business" />
              <Field label="Registered business name" name="businessName" required value={text(profile.business_name)} maxLength={200} />
              <Field label="Business registration number" name="registrationNumber" required value={text(profile.registration_number)} maxLength={100} />
              <div className="vendor-business-field">
                <label htmlFor="vendor-onboarding-business-type">Business type *</label>
                <select className="vendor-onboarding-select" defaultValue={text(profile.business_type)} id="vendor-onboarding-business-type" name="businessType" required>
                  <option value="">Select a business type</option>
                  <option value="sole_proprietorship">Sole proprietorship</option>
                  <option value="limited_company">Limited company</option>
                  <option value="partnership">Partnership</option>
                  <option value="nonprofit">Non-profit</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div className="vendor-business-field">
                <label htmlFor="vendor-onboarding-business-category">Business category *</label>
                <select className="vendor-onboarding-select" defaultValue={text(profile.business_category)} id="vendor-onboarding-business-category" name="businessCategory" required>
                  <option value="">Select a category</option>
                  {vendorProductCategories.map(({ category }) => <option key={category} value={category}>{category}</option>)}
                </select>
              </div>
              <div className="vendor-business-field">
                <label htmlFor="vendor-onboarding-business-description">Business description *</label>
                <textarea
                  className="vendor-onboarding-textarea"
                  id="vendor-onboarding-business-description"
                  maxLength={500}
                  name="businessDescription"
                  required
                  rows={4}
                  defaultValue={text(profile.business_description)}
                />
              </div>
              <div className="vendor-business-field">
                <label htmlFor="vendor-onboarding-years">Years in business *</label>
                <select className="vendor-onboarding-select" defaultValue={text(profile.years_in_business)} id="vendor-onboarding-years" name="yearsInBusiness" required>
                  <option value="">Select experience</option>
                  <option value="less_than_1">Less than 1 year</option>
                  <option value="1_to_2">1–2 years</option>
                  <option value="3_to_5">3–5 years</option>
                  <option value="6_to_10">6–10 years</option>
                  <option value="more_than_10">More than 10 years</option>
                </select>
              </div>
              <Field label="Product type (optional)" name="businessProductType" value={text(profile.business_product_type)} />
              <StepActions pending={pending} error={state.error} onBack={back} isFirst />
            </form>
          )}

          {isBusiness && step === 2 && (
            <form onSubmit={handleSubmit} className="vendor-business-form vendor-store-form">
              <input name="step" type="hidden" value="business-contact" />
              <Field label="Business address" name="businessAddress" required value={text(profile.business_address)} maxLength={300} />
              <div className="vendor-onboarding-three-columns">
                <Field label="City" name="businessCity" required value={text(profile.business_city)} maxLength={100} />
                <Field label="State" name="businessState" required value={text(profile.business_state)} maxLength={100} />
                <Field label="Country" name="businessCountry" required value={text(profile.business_country)} maxLength={100} />
              </div>
              <Field label="Postal code (optional)" name="businessPostalCode" value={text(profile.business_postal_code)} maxLength={30} />
              <Field label="Business contact name" name="businessContactName" required value={text(profile.business_contact_name)} maxLength={200} />
              <Field label="Business contact email" name="businessContactEmail" required type="email" value={text(profile.business_contact_email) || profile.contact_email} maxLength={254} />
              <div className="vendor-onboarding-two-columns">
                <Field label="Business contact phone" name="businessContactPhone" required type="tel" value={text(profile.business_contact_phone) || profile.contact_phone} maxLength={11} />
                <Field label="Business phone" name="businessPhone" required type="tel" value={text(profile.business_phone) || profile.contact_phone} maxLength={11} />
              </div>
              <div className="vendor-onboarding-two-columns">
                <Field label="Alternative phone (optional)" name="businessAlternativePhone" type="tel" value={text(profile.business_alternative_phone)} maxLength={11} />
                <Field label="Website (optional)" name="businessWebsite" type="url" value={text(profile.business_website)} />
              </div>
              <div className="vendor-business-field">
                <label htmlFor="vendor-onboarding-contact-method">Preferred contact method *</label>
                <select className="vendor-onboarding-select" defaultValue={text(profile.preferred_contact_method) || "phone"} id="vendor-onboarding-contact-method" name="preferredContactMethod" required>
                  <option value="phone">Phone</option>
                  <option value="email">Email</option>
                  <option value="whatsapp">WhatsApp</option>
                </select>
              </div>
              <StepActions pending={pending} error={state.error} onBack={back} />
            </form>
          )}

          {isBusiness && step === 3 && (
            <form onSubmit={handleSubmit} className="vendor-business-form vendor-store-form">
              <input name="step" type="hidden" value="business-documents" />
              <div className="vendor-business-field">
                <label htmlFor="vendor-onboarding-business-document">Business registration document *</label>
                <input
                  accept="application/pdf,image/jpeg,image/png"
                  id="vendor-onboarding-business-document"
                  name="businessDocument"
                  required={!profile.business_registration_document_path}
                  type="file"
                />
                <p className="vendor-business-subtitle">
                  PDF, PNG, or JPEG, up to 4 MB.
                  {profile.business_registration_document_path ? " A document is already saved; upload only to replace it." : ""}
                </p>
              </div>
              <StepActions pending={pending} error={state.error} onBack={back} />
            </form>
          )}

          {isPayoutStep && (
            <form onSubmit={handleSubmit} className="vendor-business-form vendor-store-form">
              <input name="step" type="hidden" value="payout" />
              <div className="vendor-business-field">
                <label htmlFor="vendor-onboarding-bank">Bank *</label>
                <select
                  className="vendor-onboarding-select"
                  id="vendor-onboarding-bank"
                  onChange={(event) => {
                    const selected = banks.find((bank) => bank.code === event.target.value);
                    setBankCode(selected?.code ?? "");
                    setBankName(selected?.name ?? "");
                  }}
                  required
                  value={bankCode}
                >
                  <option value="">{banksLoading ? "Loading banks..." : "Select your bank"}</option>
                  {banks.map((bank) => <option key={bank.code} value={bank.code}>{bank.name}</option>)}
                </select>
                <input name="bankName" type="hidden" value={bankName} />
                <input name="bankCode" type="hidden" value={bankCode} />
                {bankListError && (
                  <div>
                    <p className="form-message form-message-error" role="alert">{bankListError}</p>
                    <button
                      className="vendor-business-back-link"
                      onClick={() => {
                        setBankRequest(null);
                        setBankRetry((attempt) => attempt + 1);
                      }}
                      type="button"
                    >
                      Try again
                    </button>
                  </div>
                )}
              </div>
              <Field
                label="10-digit account number"
                name="bankAccountNumber"
                required
                type="text"
                inputMode="numeric"
                pattern="[0-9]{10}"
                maxLength={10}
                value={payout?.account_number ?? ""}
              />
              <input name="bankAccountType" type="hidden" value="personal" />
              <p className="vendor-business-subtitle">Paystack will look up the account name. The name does not need to match your personal details.</p>
              <StepActions
                pending={pending || banksLoading || Boolean(bankListError)}
                error={state.error}
                onBack={back}
              />
            </form>
          )}

          {isReviewStep && (
            <form onSubmit={handleSubmit} className="vendor-business-form vendor-store-form">
              <input name="step" type="hidden" value="submit" />
              <div className="vendor-onboarding-review-card">
                <h2>Ready to submit?</h2>
                <p>
                  {isBusiness
                    ? "Your business details, documents, and Paystack payout lookup will be sent for admin review."
                    : "Your store details and Paystack payout lookup will be sent for admin review."}
                </p>
                <p>You can continue editing your application if the admin requests changes.</p>
              </div>
              {state.error && <p className="form-message form-message-error" role="alert">{state.error}</p>}
              <div className="vendor-onboarding-actions">
                <button className="vendor-business-back-link" onClick={back} type="button">Back</button>
                <button className="vendor-business-next" disabled={pending} type="submit">
                  {pending ? "Submitting..." : "Submit for admin review"}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </main>
  );
}

function Field({
  label,
  name,
  value,
  required = false,
  type = "text",
  ...inputProps
}: {
  label: string;
  name: string;
  value: string;
  required?: boolean;
  type?: string;
  maxLength?: number;
  inputMode?: "numeric" | "text" | "decimal" | "tel" | "search" | "email" | "url" | "none";
  pattern?: string;
}) {
  const id = `vendor-onboarding-${name}`;
  return (
    <div className="vendor-business-field">
      <label htmlFor={id}>{label}{required ? " *" : ""}</label>
      <input
        className="vendor-onboarding-input"
        defaultValue={value}
        id={id}
        name={name}
        required={required}
        type={type}
        {...inputProps}
      />
    </div>
  );
}

function StepActions({
  pending,
  error,
  onBack,
  isFirst = false,
}: {
  pending: boolean;
  error?: string;
  onBack: () => void;
  isFirst?: boolean;
}) {
  return (
    <>
      {error && <p className="form-message form-message-error" role="alert">{error}</p>}
      <div className="vendor-onboarding-actions">
        {!isFirst && <button className="vendor-business-back-link" onClick={onBack} type="button">Back</button>}
        <button className="vendor-business-next" disabled={pending} type="submit">
          {pending ? "Saving..." : "Save and continue"}
        </button>
      </div>
    </>
  );
}
