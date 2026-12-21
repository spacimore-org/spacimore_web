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
  error,
  pending = false,
}: {
  value: VendorPayoutDetails;
  onChange: (value: VendorPayoutDetails) => void;
  onBack: () => void;
  onContinue: (details: VendorPayoutDetails) => void;
  sellerType: "individual" | "business";
  error?: string;
  pending?: boolean;
}) {
  const [banks, setBanks] = useState<BankOption[]>([]);
  const [bankListError, setBankListError] = useState("");
  const [banksLoading, setBanksLoading] = useState(true);
  const [accountLookupPending, setAccountLookupPending] = useState(false);
  const [accountLookupError, setAccountLookupError] = useState("");
  const [lookupAccountName, setLookupAccountName] = useState(value.accountName);
  const { accountName, accountNumber, bankCode } = value;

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

  useEffect(() => {
    if (accountName || !bankCode || !/^\d{10}$/.test(accountNumber)) return;

    const controller = new AbortController();
    const lookupTimer = window.setTimeout(() => {
      setAccountLookupPending(true);
      setAccountLookupError("");
      void (async () => {
        try {
          const response = await fetch("/api/paystack/resolve-account", {
            method: "POST",
            cache: "no-store",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ accountNumber, bankCode }),
            signal: controller.signal,
          });
          const result: unknown = await response.json();
          if (controller.signal.aborted) return;
          if (
            !response.ok ||
            !isRecord(result) ||
            typeof result.accountName !== "string" ||
            result.accountName.trim().length < 2
          ) {
            setLookupAccountName("");
            setAccountLookupError(
              isRecord(result) && typeof result.error === "string"
                ? result.error
                : "We could not look up this account name. Check the bank and account number.",
            );
            return;
          }
          setLookupAccountName(result.accountName.trim());
        } catch {
          if (!controller.signal.aborted) {
            setLookupAccountName("");
            setAccountLookupError(
              "Account name enquiry is temporarily unavailable. Please try again.",
            );
          }
        } finally {
          if (!controller.signal.aborted) setAccountLookupPending(false);
        }
      })();
    }, 350);

    return () => {
      window.clearTimeout(lookupTimer);
      controller.abort();
    };
  }, [accountName, accountNumber, bankCode]);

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
            ? "Enter your personal bank details. Paystack will look up the account name for the selected bank and account number."
            : "Use a personal account owned by the business owner. Paystack will look up the account name for the selected bank and account number."}
          <br />Withdrawals remain unavailable until approval.
        </p>
        <form className="vendor-business-form vendor-store-form" onSubmit={(event) => {
          event.preventDefault();
          setAccountLookupError("");
          const resolvedAccountName = value.accountName || lookupAccountName;
          if (!resolvedAccountName) {
            setAccountLookupError(
              "Select a bank and enter a valid 10-digit account number to look up the account name.",
            );
            return;
          }
          const payoutDetails = { ...value, accountName: resolvedAccountName };
          onChange(payoutDetails);
          onContinue(payoutDetails);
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
                  });
                  setLookupAccountName("");
                  setAccountLookupPending(false);
                  setAccountLookupError("");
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
                });
                setLookupAccountName("");
                setAccountLookupPending(false);
                setAccountLookupError("");
              }} pattern="[0-9]{10}" placeholder="Enter 10-digit account number" required value={value.accountNumber} />
            </div>
          </div>
          <div className="vendor-business-field">
            <label htmlFor="vendor-bank-account-name">Account Name</label>
            <div className="vendor-business-input">
              <UserRound aria-hidden="true" />
              <input
                id="vendor-bank-account-name"
                placeholder="Account name will appear here"
                readOnly
                value={value.accountName || lookupAccountName}
              />
            </div>
            {accountLookupPending && <p className="form-message" role="status">Looking up account name with Paystack...</p>}
            {!accountLookupPending && !accountLookupError && !(value.accountName || lookupAccountName) && (
              <p className="form-message" role="status">Choose a bank and enter a 10-digit account number to look up the account name.</p>
            )}
            {accountLookupError && <p className="form-message form-message-error" role="alert">{accountLookupError}</p>}
          </div>
          {error && <p className="form-message form-message-error" role="alert">{error}</p>}
          <button
            className="vendor-business-next"
            disabled={pending || accountLookupPending || banksLoading || !banks.length || !(value.accountName || lookupAccountName)}
            type="submit"
          >
            {pending
              ? "Submitting registration..."
              : accountLookupPending
                ? "Looking up account name..."
                : "Continue registration"}
          </button>
          <button className="vendor-business-back-link" onClick={onBack} type="button">Back</button>
        </form>
      </div>
    </div>
  );
}
