export type VendorPayoutDetails = {
  bankName: string;
  bankCode: string;
  accountNumber: string;
  accountName: string;
  accountType: "personal" | "business";
  verificationReceipt: string;
};

export function parseVendorPayoutDetails(
  formData: FormData,
  { requireAccountName = true }: { requireAccountName?: boolean } = {},
):
  | { details: VendorPayoutDetails }
  | { error: string } {
  const bankNameValue = formData.get("bankName");
  const bankCodeValue = formData.get("bankCode");
  const accountNumberValue = formData.get("bankAccountNumber");
  const accountNameValue = formData.get("bankAccountName");
  const accountTypeValue = formData.get("bankAccountType");
  const verificationReceiptValue = formData.get("bankVerificationReceipt");
  const bankName = typeof bankNameValue === "string" ? bankNameValue.trim() : "";
  const bankCode = typeof bankCodeValue === "string" ? bankCodeValue.trim() : "";
  const accountNumber = typeof accountNumberValue === "string" ? accountNumberValue.trim() : "";
  const accountName = typeof accountNameValue === "string" ? accountNameValue.trim() : "";
  const accountType = typeof accountTypeValue === "string" ? accountTypeValue.trim() : "";
  const verificationReceipt =
    typeof verificationReceiptValue === "string" ? verificationReceiptValue.trim() : "";

  if (
    bankName.length < 2 || bankName.length > 100 ||
    !/^[A-Za-z0-9_-]{2,10}$/.test(bankCode) ||
    !/^\d{10}$/.test(accountNumber) ||
    (accountType !== "personal" && accountType !== "business") ||
    (requireAccountName && (accountName.length < 2 || accountName.length > 120)) ||
    accountName.length > 120 ||
    verificationReceipt.length > 2048
  ) {
    return { error: "Select a bank, enter a 10-digit account number, and provide valid account details." };
  }

  return {
    details: {
      bankName,
      bankCode,
      accountNumber,
      accountName,
      accountType,
      verificationReceipt,
    },
  };
}
