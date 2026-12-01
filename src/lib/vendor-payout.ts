export type VendorTestPayoutDetails = {
  bankName: string;
  accountNumber: string;
  accountName: string;
};

export function parseVendorTestPayoutDetails(formData: FormData):
  | { details: VendorTestPayoutDetails }
  | { error: string } {
  const bankNameValue = formData.get("bankName");
  const accountNumberValue = formData.get("bankAccountNumber");
  const accountNameValue = formData.get("bankAccountName");
  const bankName = typeof bankNameValue === "string" ? bankNameValue.trim() : "";
  const accountNumber = typeof accountNumberValue === "string" ? accountNumberValue.trim() : "";
  const accountName = typeof accountNameValue === "string" ? accountNameValue.trim() : "";

  if (
    bankName.length < 2 || bankName.length > 100 ||
    !/^\d{10}$/.test(accountNumber) ||
    accountName.length < 2 || accountName.length > 120
  ) {
    return { error: "Enter a bank name, valid 10-digit account number, and account name." };
  }

  return { details: { bankName, accountNumber, accountName } };
}
