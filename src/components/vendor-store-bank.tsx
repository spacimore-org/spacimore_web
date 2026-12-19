"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, CreditCard, Landmark, UserRound } from "lucide-react";
import Image from "next/image";
import { VendorBusinessProgress } from "./vendor-business-information";
import { VendorStoreProgress } from "./vendor-store-information";
import "./vendor-store-information.css";

type BankOption = {
  name: string;
  code: string;
};

export type VendorPayoutDetails = {
  bankName: string;
  bankCode: string;
  accountNumber: string;
  accountName: string;
  accountType: "personal" | "business";
  verificationReceipt: string;
};

function isBankOption(value: unknown): value is BankOption {
  return (
    typeof value === "object" &&
    value !== null &&
    "name" in value &&
    typeof value.name === "string" &&
    "code" in value &&
    typeof value.code === "string"
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function VendorStoreBankForm({
  value,
  onChange,
  onBack,
  onContinue,
  sellerType,
  verificationName,
  error,
  pending = false,
}: {
  value: VendorPayoutDetails;
  onChange: (value: VendorPayoutDetails) => void;
  onBack: () => void;
  onContinue: (details: VendorPayoutDetails) => void;
  sellerType: "individual" | "business";
  verificationName: string;
  error?: string;
  pending?: boolean;
}) {
  const [banks, setBanks] = useState<BankOption[]>([]);
  const [bankListError, setBankListError] = useState("");
  const [banksLoading, setBanksLoading] = useState(true);
  const [verificationPending, setVerificationPending] = useState(false);
  const [verificationError, setVerificationError] = useState("");
  const [lookupAccountName, setLookupAccountName] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/paystack/banks", { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const payload: unknown = await response.json();
        if (
          !response.ok ||
          !isRecord(payload) ||
          !Array.isArray(payload.banks) ||
          !payload.banks.every(isBankOption)
        ) {
          throw new Error("Bank list is temporarily unavailable. Please try again.");
        }
        setBanks(payload.banks);
      })
      .catch((fetchError: unknown) => {
        if (fetchError instanceof Error && fetchError.name === "AbortError") return;
        setBankListError(
          "Bank list is temporarily unavailable. Please try again.",
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setBanksLoading(false);
      });

    return () => controller.abort();
  }, []);

  return (
    <div className="vendor-business-container vendor-store-container">
      <button aria-label="Go back" className="vendor-business-back" onClick={onBack} type="button"><ChevronLeft aria-hidden="true" size={24} /></button>
      <div className="vendor-business-content">
        <Image alt="MarketPlace: Shop, Sell, Grow" className="vendor-business-logo" height={110} src="/header.png" width={344} priority />
        {sellerType === "individual" && <VendorStoreProgress current={5} />}
        {sellerType === "business" && <VendorBusinessProgress current={7} />}
        {sellerType === "individual" && <Image alt="" className="vendor-business-hero" height={410} src="/ind5icon.svg" width={800} priority />}
        <h1 className="vendor-business-title vendor-owner-title" id="signup-title">Bank &amp; Payout <span>Information</span></h1>
        <p className="vendor-business-subtitle">
          {sellerType === "individual"
            ? "Enter your personal bank details. QoreID will verify the account name against your personal information."
            : "Use a personal account owned by the business owner. QoreID will verify the account name against the owner's details."}
          <br />Withdrawals remain unavailable until approval.
        </p>
        <form className="vendor-business-form vendor-store-form" onSubmit={async (event) => {
          event.preventDefault();
          setVerificationError("");
          setLookupAccountName("");
          if (!value.verificationReceipt || !value.accountName) {
            const [firstname = "", ...lastnameParts] = verificationName.trim().split(/\s+/);
            setVerificationPending(true);
            try {
              const response = await fetch("/api/qoreid/nuban", {
                method: "POST",
                cache: "no-store",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  firstname,
                  lastname: lastnameParts.join(" "),
                  accountNumber: value.accountNumber,
                  bankCode: value.bankCode,
                }),
              });
              const result: unknown = await response.json();
              if (
                response.ok &&
                isRecord(result) &&
                result.matched === false &&
                typeof result.accountName === "string"
              ) {
                setLookupAccountName(result.accountName);
                setVerificationError(
                  "QoreID returned an account name but could not confirm it matches the personal details entered.",
                );
                return;
              }
              if (
                !response.ok ||
                !isRecord(result) ||
                typeof result.matched !== "boolean" ||
                typeof result.accountName !== "string" ||
                result.matched !== true ||
                typeof result.verificationReceipt !== "string"
              ) {
                setVerificationError(
                  isRecord(result) && typeof result.error === "string"
                    ? result.error
                    : "We could not verify the bank account. Check the details and try again.",
                );
                return;
              }
              const verifiedDetails = {
                ...value,
                accountName: result.accountName,
                verificationReceipt: result.verificationReceipt,
              };
              onChange(verifiedDetails);
              onContinue(verifiedDetails);
            } catch {
              setVerificationError(
                "Bank verification is temporarily unavailable. Please try again.",
              );
            } finally {
              setVerificationPending(false);
            }
            return;
          }
          onContinue(value);
        }}>
          <div className="vendor-business-field">
            <label htmlFor="vendor-bank-name">Bank Name *</label>
            <div className="vendor-business-input">
              <Landmark aria-hidden="true" />
              <select
                autoComplete="off"
                disabled={banksLoading || !banks.length}
                id="vendor-bank-name"
                onChange={(event) => {
                  const bank = banks.find(({ code }) => code === event.target.value);
                  onChange({
                    ...value,
                    bankName: bank?.name ?? "",
                    bankCode: bank?.code ?? "",
                    accountName: "",
                    verificationReceipt: "",
                  });
                  setLookupAccountName("");
                }}
                required
                value={value.bankCode}
              >
                <option disabled value="">
                  {banksLoading ? "Loading banks..." : "Select your bank"}
                </option>
                {banks.map((bank) => (
                  <option key={bank.code} value={bank.code}>{bank.name}</option>
                ))}
              </select>
            </div>
            {bankListError && <p className="form-message form-message-error" role="alert">{bankListError}</p>}
          </div>
          {sellerType === "business" && (
            <div className="vendor-business-field">
              <label htmlFor="vendor-payout-account-type">Payout Account Type *</label>
              <div className="vendor-business-input">
                <UserRound aria-hidden="true" />
                <select
                  id="vendor-payout-account-type"
                  onChange={(event) => {
                    if (event.target.value === "personal") {
                      onChange({ ...value, accountType: "personal" });
                    }
                  }}
                  required
                  value={value.accountType}
                >
                  <option value="personal">Personal account (business owner)</option>
                  <option disabled value="business">Business account (coming soon)</option>
                </select>
              </div>
            </div>
          )}
          <div className="vendor-business-field">
            <label htmlFor="vendor-bank-number">Account Number *</label>
            <div className="vendor-business-input">
              <CreditCard aria-hidden="true" />
              <input autoComplete="off" id="vendor-bank-number" inputMode="numeric" maxLength={10} onChange={(event) => {
                onChange({
                  ...value,
                  accountNumber: event.target.value.replace(/\D/g, "").slice(0, 10),
                  accountName: "",
                  verificationReceipt: "",
                });
                setLookupAccountName("");
              }} pattern="[0-9]{10}" placeholder="Enter 10-digit account number" required value={value.accountNumber} />
            </div>
          </div>
          <p className="form-message" role="status">
            {value.accountName
              ? `Verified account name: ${value.accountName}`
              : lookupAccountName
                ? `QoreID returned account name: ${lookupAccountName}`
                : "Continue to verify the account name against the account holder's details."}
          </p>
          {verificationError && <p className="form-message form-message-error" role="alert">{verificationError}</p>}
          {error && <p className="form-message form-message-error" role="alert">{error}</p>}
          <button className="vendor-business-next" disabled={pending || verificationPending || banksLoading || !banks.length} type="submit">
            {pending || verificationPending
              ? sellerType === "individual"
                ? "Verifying bank account..."
                : "Verifying owner's account..."
              : value.accountName
                ? "Continue registration"
              : "Continue registration"}
          </button>
          <button className="vendor-business-back-link" onClick={onBack} type="button">Back</button>
        </form>
      </div>
    </div>
  );
}
