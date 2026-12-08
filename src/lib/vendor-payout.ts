export type VendorPayoutDetails = {
  bankName: string;
  bankCode: string;
  accountNumber: string;
  accountName: string;
};

export function parseVendorPayoutDetails(formData: FormData):
  | { details: VendorPayoutDetails }
  | { error: string } {
  const bankNameValue = formData.get("bankName");
  const bankCodeValue = formData.get("bankCode");
  const accountNumberValue = formData.get("bankAccountNumber");
  const accountNameValue = formData.get("bankAccountName");
  const bankName = typeof bankNameValue === "string" ? bankNameValue.trim() : "";
  const bankCode = typeof bankCodeValue === "string" ? bankCodeValue.trim() : "";
  const accountNumber = typeof accountNumberValue === "string" ? accountNumberValue.trim() : "";
  const accountName = typeof accountNameValue === "string" ? accountNameValue.trim() : "";

  if (
    bankName.length < 2 || bankName.length > 100 ||
    !/^[A-Za-z0-9_-]{2,10}$/.test(bankCode) ||
    !/^\d{10}$/.test(accountNumber) ||
    accountName.length < 2 || accountName.length > 120
  ) {
    return { error: "Select a bank, enter a 10-digit account number, and provide the account name." };
  }

  return { details: { bankName, bankCode, accountNumber, accountName } };
}
