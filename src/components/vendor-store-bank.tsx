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
  const [resolutionError, setResolutionError] = useState("");
  const [banksLoading, setBanksLoading] = useState(true);
  const [resolvingAccount, setResolvingAccount] = useState(false);
  const { accountNumber, bankCode, bankName } = value;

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
    if (!bankCode || !/^\d{10}$/.test(accountNumber)) return;

    let active = true;
    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      setResolvingAccount(true);
      setResolutionError("");
      try {
        const response = await fetch("/api/paystack/resolve-account", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ accountNumber, bankCode }),
          cache: "no-store",
          signal: controller.signal,
        });
        const payload: unknown = await response.json();
        if (!isRecord(payload)) {
          throw new Error("Account verification is temporarily unavailable. Please try again.");
        }
        if (!response.ok) {
          throw new Error(
            typeof payload.error === "string"
              ? payload.error
              : "Account verification is temporarily unavailable. Please try again.",
          );
        }
        if (typeof payload.accountName !== "string") {
          throw new Error("Account verification is temporarily unavailable. Please try again.");
        }
        if (active) onChange({ bankName, bankCode, accountNumber, accountName: payload.accountName });
      } catch (fetchError) {
        if (active && !(fetchError instanceof Error && fetchError.name === "AbortError")) {
          setResolutionError(
            fetchError instanceof Error
              ? fetchError.message
              : "Account verification is temporarily unavailable. Please try again.",
          );
        }
      } finally {
        if (active) setResolvingAccount(false);
      }
    }, 350);

    return () => {
      active = false;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [accountNumber, bankCode, bankName, onChange]);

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
          Enter your bank details for vendor payouts.<br />
          Withdrawals remain unavailable until approval.
        </p>
        <form className="vendor-business-form vendor-store-form" onSubmit={(event) => {
          event.preventDefault();
          if (!value.accountName) {
            setResolutionError("Verify your account number before continuing.");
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
                  });
                  setResolutionError("");
                  setResolvingAccount(false);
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
                setResolutionError("");
                setResolvingAccount(false);
              }} pattern="[0-9]{10}" placeholder="Enter 10-digit account number" required value={value.accountNumber} />
            </div>
          </div>
          <div className="vendor-business-field">
            <label htmlFor="vendor-bank-account-name">Account Name *</label>
            <div className="vendor-business-input">
              <UserRound aria-hidden="true" />
              <input autoComplete="off" id="vendor-bank-account-name" placeholder="account name" readOnly required value={value.accountName} />
            </div>
            {resolvingAccount && <p className="vendor-business-subtitle" role="status">Verifying account...</p>}
          </div>
          {resolutionError && <p className="form-message form-message-error" role="alert">{resolutionError}</p>}
          {error && <p className="form-message form-message-error" role="alert">{error}</p>}
          <button className="vendor-business-next" disabled={pending || banksLoading || !banks.length || resolvingAccount} type="submit">
            {pending ? "Creating your account..." : "Continue registration"}
          </button>
          <button className="vendor-business-back-link" onClick={onBack} type="button">Back</button>
        </form>
      </div>
    </div>
  );
}
