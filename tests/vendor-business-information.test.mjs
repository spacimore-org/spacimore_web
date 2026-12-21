import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import vendorProductCategories from "./vendor-product-categories-helper.mjs";
import signupPassword from "./signup-password-helper.mjs";

const source = readFileSync(new URL("../src/app/actions.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const payoutSource = readFileSync(new URL("../src/lib/vendor-payout.ts", import.meta.url), "utf8");
const compiledPayout = ts.transpileModule(payoutSource, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const payoutExports = {};
vm.runInNewContext(compiledPayout, { exports: payoutExports });

class MockQoreIDError extends Error {
  constructor(message, kind, diagnostic) {
    super(message);
    this.kind = kind;
    this.diagnostic = diagnostic;
  }
}

class MockVendorVerificationRateLimitError extends Error {
  constructor(kind) {
    super("Vendor verification rate limiting is unavailable.");
    this.kind = kind;
  }
}

class MockPaystackApiError extends Error {
  constructor(message, definitive, configurationError = false) {
    super(message);
    this.definitive = definitive;
    this.configurationError = configurationError;
  }
}

function setup({
  ninResult = { matched: true },
  ninError = null,
  paystackResult = { accountNumber: "1234567890", accountName: "Ada Example" },
  paystackError = null,
  cacResult = { companyName: "Sample Shop", verified: true },
  cacError = null,
  rateLimitAllowed = true,
  rateLimitError = null,
} = {}) {
  let profile;
  let payoutDetails;
  let signupParameters;
  let uuid = 0;
  const uploads = [];
  const ninRequests = [];
  const cacRequests = [];
  const paystackRequests = [];
  const rateLimitRequests = [];
  const admin = {
    storage: { from: () => ({
      upload: async (path, file) => { uploads.push({ path, name: file.name }); return { error: null }; },
      move: async () => ({ error: null }),
    }) },
    from: (table) => ({ insert: async (value) => {
      if (table === "vendor_profiles") profile = value;
      if (table === "vendor_payout_details") payoutDetails = value;
      return { error: null };
    } }),
  };
  const modules = {
    "node:crypto": { randomUUID: () => `uuid-${++uuid}` },
    "@supabase/supabase-js": {},
    "next/headers": {
      cookies: async () => ({ set() {}, delete() {} }),
      headers: async () => new Headers({ "x-forwarded-for": "203.0.113.42" }),
    },
    "next/navigation": { redirect: (url) => { throw new Error(`redirect:${url}`); } },
    "@/lib/supabase/admin": { createAdminClient: () => admin },
    "@/lib/supabase/server": { createClient: async () => ({ auth: {
      signUp: async (parameters) => {
        signupParameters = parameters;
        return { data: { user: { id: "vendor" }, session: null }, error: null };
      },
    } }) },
    "@/lib/supabase/env": { getSiteUrl: () => "https://example.test" },
    "@/lib/supabase/session-cookies": {},
    "@/lib/reset-password": {},
    "@/lib/signup-phone-otp": {},
    "@/lib/vendor-product-categories": vendorProductCategories,
    "@/lib/vendor-payout": payoutExports,
    "@/lib/qoreid": {
      QoreIDError: MockQoreIDError,
      verifyQoreIDNin: async (input) => {
        ninRequests.push(input);
        if (ninError) throw ninError;
        return ninResult;
      },
      verifyQoreIDCAC: async (registrationNumber) => {
        cacRequests.push(registrationNumber);
        if (cacError) throw cacError;
        return cacResult;
      },
    },
    "@/lib/payments/paystack": {
      PaystackApiError: MockPaystackApiError,
      resolvePaystackAccount: async (accountNumber, bankCode) => {
        paystackRequests.push({ accountNumber, bankCode });
        if (paystackError) throw paystackError;
        return paystackResult;
      },
    },
    "@/lib/vendor-verification-rate-limit": {
      VendorVerificationRateLimitError: MockVendorVerificationRateLimitError,
      consumeVendorVerificationRateLimit: async (...parameters) => {
        rateLimitRequests.push(parameters);
        if (rateLimitError) throw rateLimitError;
        return rateLimitAllowed;
      },
    },
    "@/lib/signup-password": signupPassword,
  };
  const exports = {};
  vm.runInNewContext(compiled, {
    exports,
    require(name) {
      if (!(name in modules)) throw new Error(`Unexpected import: ${name}`);
      return modules[name];
    },
    process: { env: { SUPABASE_SERVICE_ROLE_KEY: "test" } },
    FormData, File, URL, Date, Uint8Array,
  });

  return {
    action: exports.vendorSignUpAction,
    getProfile: () => profile,
    getPayoutDetails: () => payoutDetails,
    getSignupParameters: () => signupParameters,
    getNINRequests: () => ninRequests,
    getCACRequests: () => cacRequests,
    getPaystackRequests: () => paystackRequests,
    getRateLimitRequests: () => rateLimitRequests,
    uploads,
  };
}

test("vendor registration requires valid payout details for both seller types", async () => {
  for (const form of [businessForm(), individualForm()]) {
    for (const [field, value] of [
      ["bankName", ""],
      ["bankName", "X".repeat(101)],
      ["bankCode", ""],
      ["bankCode", "bad code"],
      ["bankAccountNumber", "123456789"],
      ["bankAccountNumber", "12345678901"],
    ]) {
      form.set(field, value);
      assert.match((await setup().action({}, form)).error, /bank|account number/i, `${field}=${value}`);
      form.set(field, field === "bankName" ? "Test Bank"
        : field === "bankCode" ? "058"
          : field === "bankAccountNumber" ? "1234567890" : "Ada Example");
    }
    for (const value of ["X".repeat(121)]) {
      const form = businessForm();
      form.set("bankAccountName", value);
      assert.match((await setup().action({}, form)).error, /bank|account details/i);
    }
  }
});

test("business documents are stored privately and associated with the profile", async () => {
  const form = businessForm();
  form.set("businessDocumentsStep", "1");
  form.set("identityDocument", new File(["%PDF-id"], "id.pdf", { type: "application/pdf" }));
  form.set("businessLogo", new File([new Uint8Array([0xff, 0xd8, 0xff])], "logo.jpg", { type: "image/jpeg" }));
  form.set("additionalDocument", new File(["%PDF-license"], "license.pdf", { type: "application/pdf" }));
  const { action, getProfile, getPayoutDetails, uploads } = setup();
  await assert.rejects(action({}, form), /redirect:\/verify-account/);
  assert.equal(uploads.length, 4);
  const profile = getProfile();
  for (const column of ["identity_document_path", "business_registration_document_path", "business_logo_path", "additional_document_path"]) {
    assert.match(profile[column], /^vendor\/uuid-/);
  }
  assert.equal(new Set([profile.identity_document_path, profile.business_registration_document_path, profile.business_logo_path, profile.additional_document_path]).size, 4);
  assert.deepEqual({ ...getPayoutDetails() }, {
    vendor_id: "vendor",
    bank_name: "Test Bank",
    bank_code: "058",
    account_number: "1234567890",
    account_name: "Ada Example",
    account_type: "personal",
  });
  assert.equal("accountNumber" in profile, false);
});

test("individual registration verifies NIN and resolves the Paystack account server-side", async () => {
  const form = individualForm();
  form.set("bankAccountNumber", "1234567890");
  form.delete("bankAccountName");
  const { action, getPayoutDetails, getNINRequests, getPaystackRequests, getProfile } = setup();
  await assert.rejects(action({}, form), /redirect:\/verify-account/);
  assert.deepEqual(JSON.parse(JSON.stringify(getNINRequests())), [{
    idNumber: "12345678901",
    firstname: "Ada",
    lastname: "Example",
  }]);
  assert.deepEqual(JSON.parse(JSON.stringify(getPaystackRequests())), [{
    accountNumber: "1234567890",
    bankCode: "058",
  }]);
  assert.deepEqual({ ...getPayoutDetails() }, {
    vendor_id: "vendor",
    bank_name: "Test Bank",
    bank_code: "058",
    account_number: "1234567890",
    account_name: "Ada Example",
    account_type: "personal",
  });
  assert.equal("nin" in getProfile(), false);
  assert.equal("personalNin" in getProfile(), false);
});

test("vendor registration saves the name returned by Paystack instead of the submitted name", async () => {
  const harness = setup({
    paystackResult: { accountNumber: "1234567890", accountName: "Ada Example" },
  });
  const form = individualForm();
  form.set("bankAccountName", "Unverified Client Name");
  await assert.rejects(harness.action({}, form), /redirect:\/verify-account/);
  assert.equal(harness.getPayoutDetails().account_name, "Ada Example");
});

test("vendor registration stops when Paystack cannot resolve the account", async () => {
  const harness = setup({
    paystackError: new MockPaystackApiError("account not found", true),
  });
  const result = await harness.action({}, individualForm());
  assert.match(result.error, /could not verify this bank account/i);
  assert.equal(harness.getSignupParameters(), undefined);
});

test("vendor registration reports Paystack configuration errors", async () => {
  const harness = setup({
    paystackError: new MockPaystackApiError("missing key", false, true),
  });
  const result = await harness.action({}, individualForm());
  assert.match(result.error, /Paystack account verification is not configured/i);
  assert.equal(harness.getSignupParameters(), undefined);
});

test("individual registration requires a valid NIN and explicit consent before provider access", async () => {
  for (const [field, value] of [
    ["personalNin", ""],
    ["personalNin", "1234567890"],
    ["personalNin", "12345ABC901"],
    ["personalNinConsent", "0"],
  ]) {
    const form = individualForm();
    form.set(field, value);
    const { action, getNINRequests, getSignupParameters } = setup();
    const result = await action({}, form);
    assert.match(result.error, /NIN|consent/i);
    assert.equal(getNINRequests().length, 0);
    assert.equal(getSignupParameters(), undefined);
  }
});

test("vendor registration is blocked before paid checks when its rate limit is reached", async () => {
  const harness = setup({ rateLimitAllowed: false });
  const result = await harness.action({}, individualForm());
  assert.match(result.error, /too many verification attempts/i);
  assert.equal(harness.getRateLimitRequests().length, 1);
  assert.equal(harness.getNINRequests().length, 0);
  assert.equal(harness.getPaystackRequests().length, 0);
});

test("vendor registration fails closed when the rate-limit store is unavailable", async () => {
  const harness = setup({
    rateLimitError: new MockVendorVerificationRateLimitError("storage"),
  });
  const result = await harness.action({}, individualForm());
  assert.match(result.error, /could not start/i);
  assert.equal(harness.getNINRequests().length, 0);
  assert.equal(harness.getPaystackRequests().length, 0);
});

test("individual registration stops when NIN name matching fails", async () => {
  const { action, getNINRequests, getPaystackRequests, getSignupParameters } = setup({
    ninResult: { matched: false },
  });
  const result = await action({}, individualForm());
  assert.match(result.error, /NIN details did not match your name/i);
  assert.equal(getNINRequests().length, 1);
  assert.equal(getPaystackRequests().length, 0);
  assert.equal(getSignupParameters(), undefined);
});

test("individual registration reports NIN configuration errors without creating an account", async () => {
  const { action, getSignupParameters } = setup({
    ninError: new MockQoreIDError("credentials missing", "configuration"),
  });
  const result = await action({}, individualForm());
  assert.match(result.error, /NIN verification is not configured/i);
  assert.equal(getSignupParameters(), undefined);
});

test("business registration verifies the owner's NIN, personal payout account, and CAC", async () => {
  const form = businessForm();
  form.set("businessName", "  sample   SHOP ");
  form.set("firstName", "Vendor");
  form.set("lastName", "Login");
  const { action, getNINRequests, getCACRequests, getPaystackRequests, getPayoutDetails } = setup();
  await assert.rejects(action({}, form), /redirect:\/verify-account/);
  assert.deepEqual(JSON.parse(JSON.stringify(getNINRequests())), [{
    idNumber: "12345678901",
    firstname: "Ada",
    lastname: "Example",
  }]);
  assert.deepEqual(JSON.parse(JSON.stringify(getCACRequests())), ["123"]);
  assert.deepEqual(JSON.parse(JSON.stringify(getPaystackRequests())), [{
    accountNumber: "1234567890",
    bankCode: "058",
  }]);
  assert.equal(getPayoutDetails().account_name, "Ada Example");
  assert.equal(getPayoutDetails().account_type, "personal");
});

test("business registration validates the registration number before calling QoreID", async () => {
  const form = businessForm();
  form.set("registrationNumber", "");
  const { action, getCACRequests } = setup();
  const result = await action({}, form);
  assert.match(result.error, /registered business and contact details/i);
  assert.equal(getCACRequests().length, 0);
});

test("business registration stops before account creation for CAC number or name mismatches", async () => {
  for (const [cacResult, expectedError] of [
    [{ companyName: "Sample Shop", verified: false }, /could not verify this business registration number/i],
    [{ companyName: "Different Shop", verified: true }, /does not match the CAC record/i],
  ]) {
    const { action, getSignupParameters } = setup({ cacResult });
    const result = await action({}, businessForm());
    assert.match(result.error, expectedError);
    assert.equal(getSignupParameters(), undefined);
  }
});

test("business registration reports CAC configuration errors without creating an account", async () => {
  const { action, getSignupParameters } = setup({
    cacError: new MockQoreIDError("credentials missing", "configuration"),
  });
  const result = await action({}, businessForm());
  assert.match(result.error, /not configured/i);
  assert.equal(getSignupParameters(), undefined);
});

test("business registration rejects business payout accounts on the server", async () => {
  const form = businessForm();
  form.set("bankAccountType", "business");
  const { action, getCACRequests, getPaystackRequests, getSignupParameters } = setup();
  const result = await action({}, form);
  assert.match(result.error, /business bank accounts are not available/i);
  assert.equal(getCACRequests().length, 0);
  assert.equal(getPaystackRequests().length, 0);
  assert.equal(getSignupParameters(), undefined);
});

test("business registration rejects a Paystack account name mismatch with the owner", async () => {
  const harness = setup({
    paystackResult: { accountNumber: "1234567890", accountName: "Different Person" },
  });
  const result = await harness.action({}, businessForm());
  assert.match(result.error, /did not match the business owner's name/i);
  assert.equal(harness.getSignupParameters(), undefined);
});

test("vendor registration verifies the Paystack account again at form submission", () => {
  assert.match(source, /@\/lib\/payments\/paystack/);
  assert.match(source, /resolvePaystackAccount\(/);
  assert.doesNotMatch(source, /verifyQoreIDNuban|vendor-nuban-receipt/);
});

test("business payout form enables owner personal accounts and disables business accounts", () => {
  const form = readFileSync(new URL("../src/components/vendor-store-bank.tsx", import.meta.url), "utf8");
  const migration = readFileSync(new URL("../supabase/migrations/20261219010000_vendor_payout_account_type.sql", import.meta.url), "utf8");

  assert.match(form, /<select[\s\S]*banks\.map/);
  assert.match(form, /maxLength=\{10\}/);
  assert.match(form, /pattern="\[0-9\]\{10\}"/);
  assert.match(form, /Personal account \(business owner\)/);
  assert.match(form, /option disabled value="business">Business account \(coming soon\)/);
  assert.doesNotMatch(form, /registered business account name/);
  assert.match(form, /fetch\("\/api\/paystack\/resolve-account"/);
  assert.match(form, /<label htmlFor="vendor-bank-account-name">Account Name<\/label>/);
  assert.match(form, /readOnly/);
  assert.doesNotMatch(form, /qoreid\/nuban|QoreID/);
  assert.doesNotMatch(form, /verificationReceipt/);
  assert.match(migration, /account_type in \('personal', 'business'\)/);
});

test("new business document step requires ID and validates optional uploads and total size", async () => {
  const form = businessForm();
  form.set("businessDocumentsStep", "1");
  let result = await setup().action({}, form);
  assert.match(result.error, /owner's ID/);
  form.set("identityDocument", new File(["%PDF-id"], "id.pdf", { type: "application/pdf" }));
  form.set("businessLogo", new File(["%PDF-logo"], "logo.pdf", { type: "application/pdf" }));
  result = await setup().action({}, form);
  assert.match(result.error, /business logo/);
  form.delete("businessLogo");
  form.set("additionalDocument", new File(["not a PDF"], "fake.pdf", { type: "application/pdf" }));
  result = await setup().action({}, form);
  assert.match(result.error, /Additional documents/);
  form.set("additionalDocument", new File([new Uint8Array(4 * 1024 * 1024)], "large.pdf", { type: "application/pdf" }));
  result = await setup().action({}, form);
  assert.match(result.error, /combined size/);
});

function businessForm() {
  const form = new FormData();
  for (const [key, value] of Object.entries({
    firstName: "Ada", lastName: "Example", email: "ada@example.test",
    phone: "1234567890", phoneCountryCode: "+234", password: "Password123!",
    confirmPassword: "Password123!", sellerType: "business", businessName: "Sample Shop",
    registrationNumber: "123", businessType: "limited_company", businessAddress: "Example Street",
    businessContactName: "Ada Example", businessContactEmail: "ada@example.test",
    businessContactPhone: "07022123232", businessCategory: "Fashion",
    businessDescription: "Locally made fashion.", yearsInBusiness: "3_to_5",
    bankName: "Test Bank", bankCode: "058",
    bankAccountNumber: "1234567890", bankAccountName: "",
    bankAccountType: "personal",
    ownerNin: "12345678901", ownerNinConsent: "1",
    ownerFullName: "Ada Example", ownerEmail: "ada@example.test",
    ownerDateOfBirth: "1990-04-15", ownerGender: "female", ownerPhone: "07022123232",
  })) form.set(key, value);
  form.set("businessDocument", new File(["%PDF-test"], "business.pdf", { type: "application/pdf" }));
  return form;
}

function individualForm() {
  const form = new FormData();
  for (const [key, value] of Object.entries({
    firstName: "Ada", lastName: "Example", email: "ada@example.test",
    phone: "08152022000", phoneCountryCode: "+234", sellerType: "individual",
    personalFirstName: "Ada Example", personalEmail: "ada@example.test",
    personalDateOfBirth: "1990-04-15", personalGender: "female",
    personalPhone: "08152022000",
    personalNin: "12345678901", personalNinConsent: "1",
    bankName: "Test Bank", bankCode: "058",
    bankAccountNumber: "1234567890", bankAccountName: "",
    bankAccountType: "personal",
  })) form.set(key, value);
  return form;
}

test("individual personal information is required and saved with the profile", async () => {
  const { action, getProfile, getPayoutDetails, getSignupParameters } = setup();
  await assert.rejects(action({}, individualForm()), /redirect:\/verify-account/);
  const profile = getProfile();
  assert.equal(profile.first_name, "Ada");
  assert.equal(profile.legal_full_name, "Ada Example");
  assert.equal(profile.date_of_birth, "1990-04-15");
  assert.equal(profile.gender, "female");
  assert.equal(profile.contact_email, "ada@example.test");
  assert.equal(profile.contact_phone, "08152022000");
  assert.equal(getPayoutDetails().vendor_id, "vendor");
  assert.equal(getPayoutDetails().account_number, "1234567890");
  assert.equal(getSignupParameters().email, "ada@example.test");
  assert.match(getSignupParameters().password, /Aa1!$/);
});

test("individual personal information rejects missing or invalid fields", async () => {
  for (const [field, value] of [
    ["personalFirstName", " "],
    ["personalEmail", "invalid"],
    ["personalDateOfBirth", ""],
    ["personalDateOfBirth", "2100-01-01"],
    ["personalDateOfBirth", "2024-02-30"],
    ["personalGender", "invalid"],
    ["personalPhone", "123"],
    ["personalPhone", "0815202200"],
    ["personalPhone", "081520220001"],
    ["personalPhone", "08152abc000"],
  ]) {
    const form = individualForm();
    form.set(field, value);
    const { action, getProfile } = setup();
    assert.match((await action({}, form)).error, /Complete your personal information/);
    assert.equal(getProfile(), undefined);
  }
});

test("individual registration uses the email from personal information", async () => {
  const form = individualForm();
  form.set("email", "legacy-credentials@example.test");
  const { action, getSignupParameters } = setup();
  await assert.rejects(action({}, form), /redirect:\/verify-account/);
  assert.equal(getSignupParameters().email, "ada@example.test");
});

test("individual store information is saved or can be skipped", async () => {
  const form = individualForm();
  form.set("storeName", " Ada's Store ");
  form.set("storeDescription", " Handcrafted goods ");
  form.set("storeSocialMedia", "https://example.test/store");
  const saved = setup();
  await assert.rejects(saved.action({}, form), /redirect:\/verify-account/);
  assert.equal(saved.getProfile().store_name, "Ada's Store");
  assert.equal(saved.getProfile().store_description, "Handcrafted goods");
  assert.equal(saved.getProfile().store_social_media, "https://example.test/store");
  const skipped = setup();
  await assert.rejects(skipped.action({}, individualForm()), /redirect:\/verify-account/);
  assert.equal(skipped.getProfile().store_name, undefined);
});

test("individual store information rejects incomplete and invalid inputs", async () => {
  for (const [name, description, social] of [
    [" ", " ", ""],
    ["", "Description", ""], ["Store", "", ""], ["x".repeat(201), "Description", ""],
    ["Store", "x".repeat(501), ""], ["Store", "Description", "javascript:alert(1)"],
    ["Store", "Description", "https://user:password@example.test"],
  ]) {
    const form = individualForm();
    form.set("storeName", name);
    form.set("storeDescription", description);
    form.set("storeSocialMedia", social);
    const { action, getProfile } = setup();
    assert.match((await action({}, form)).error, /Enter a store name/);
    assert.equal(getProfile(), undefined);
  }
});

test("individual store media uploads are saved privately", async () => {
  const form = individualForm();
  form.set("storeLogo", new File([new Uint8Array([0xff, 0xd8, 0xff])], "logo.jpg", { type: "image/jpeg" }));
  form.set("storeBanner", new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])], "banner.png", { type: "image/png" }));
  const { action, getProfile, uploads } = setup();
  await assert.rejects(action({}, form), /redirect:\/verify-account/);
  assert.equal(uploads.length, 2);
  assert.match(getProfile().store_logo_path, /^vendor\/uuid-/);
  assert.match(getProfile().store_banner_path, /^vendor\/uuid-/);
});

test("individual store media rejects missing, fake, and oversized uploads", async () => {
  const form = individualForm();
  form.set("storeLogo", new File([new Uint8Array([0xff, 0xd8, 0xff])], "logo.jpg", { type: "image/jpeg" }));
  assert.match((await setup().action({}, form)).error, /both a store logo and banner/);
  form.set("storeBanner", new File(["fake"], "banner.png", { type: "image/png" }));
  assert.match((await setup().action({}, form)).error, /must be PNG or JPG/);
  form.set("storeBanner", new File([new Uint8Array(4 * 1024 * 1024)], "large.png", { type: "image/png" }));
  assert.match((await setup().action({}, form)).error, /combined size/);
});

test("individual store category and hours are saved or skipped", async () => {
  const form = individualForm();
  for (const [key, value] of Object.entries({
    storeCategory: "Fashion", storeAddress: " 123 Market Street ",
    storeOpeningTime: "21:30", storeClosingTime: "02:00",
  })) form.set(key, value);
  const saved = setup();
  await assert.rejects(saved.action({}, form), /redirect:\/verify-account/);
  assert.equal(saved.getProfile().store_category, "Fashion");
  assert.equal(saved.getProfile().store_address, "123 Market Street");
  assert.equal(saved.getProfile().store_opening_time, "21:30");
  assert.equal(saved.getProfile().store_closing_time, "02:00");
  const skipped = setup();
  await assert.rejects(skipped.action({}, individualForm()), /redirect:\/verify-account/);
  assert.equal(skipped.getProfile().store_category, undefined);
});

test("individual store operating hours are optional", async () => {
  const form = individualForm();
  form.set("storeCategory", "Fashion");
  form.set("storeAddress", "123 Market Street");
  form.set("storeOpeningTime", "");
  form.set("storeClosingTime", "");
  const saved = setup();
  await assert.rejects(saved.action({}, form), /redirect:\/verify-account/);
  assert.equal(saved.getProfile().store_address, "123 Market Street");
  assert.equal(saved.getProfile().store_opening_time, "");
  assert.equal(saved.getProfile().store_closing_time, "");
});

test("individual store category rejects invalid or incomplete details", async () => {
  for (const [field, value] of [
    ["storeCategory", "invalid"], ["storeAddress", " "], ["storeAddress", "x".repeat(301)],
    ["storeOpeningTime", "24:00"], ["storeClosingTime", "15:99"],
    ["storeClosingTime", ""],
  ]) {
    const form = individualForm();
    for (const [key, text] of Object.entries({
      storeCategory: "Fashion", storeAddress: "Market Street", storeOpeningTime: "09:00", storeClosingTime: "15:00",
    })) form.set(key, text);
    form.set(field, value);
    const { action, getProfile } = setup();
    assert.match((await action({}, form)).error, /valid category|pickup address|Operating hours/);
    assert.equal(getProfile(), undefined);
  }
});

test("business information is saved with the vendor profile", async () => {
  const { action, getProfile } = setup();
  await assert.rejects(action({}, businessForm()), /redirect:\/verify-account/);
  const profile = getProfile();
  assert.equal(profile.business_name, "Sample Shop");
  assert.equal(profile.business_type, "limited_company");
  assert.equal(profile.business_category, "Fashion");
  assert.equal(profile.business_description, "Locally made fashion.");
  assert.equal(profile.years_in_business, "3_to_5");
});

test("product type is saved with its matching category", async () => {
  const form = businessForm();
  form.set("businessCategory", "Electronics");
  form.set("businessProductType", "Phones & Accessories");
  const { action, getProfile } = setup();
  await assert.rejects(action({}, form), /redirect:\/verify-account/);
  assert.equal(getProfile().business_category, "Electronics");
  assert.equal(getProfile().business_product_type, "Phones & Accessories");
});

test("empty, invalid, or mismatched product types are rejected", async () => {
  for (const productType of ["", "invalid", "Phones & Accessories"]) {
    const form = businessForm();
    form.set("businessProductType", productType);
    const { action, getProfile } = setup();
    assert.match((await action({}, form)).error, /valid product type/);
    assert.equal(getProfile(), undefined);
  }
});

test("invalid or partial business information is rejected", async () => {
  for (const [field, value] of [
    ["businessCategory", "invalid"],
    ["businessDescription", " ".repeat(5)],
    ["businessDescription", "x".repeat(501)],
    ["yearsInBusiness", "invalid"],
  ]) {
    const form = businessForm();
    form.set(field, value);
    const { action, getProfile } = setup();
    assert.match((await action({}, form)).error, /Complete your business information/);
    assert.equal(getProfile(), undefined);
  }
});

test("owner information is saved separately from account and business contacts", async () => {
  const form = businessForm();
  for (const [key, value] of Object.entries({
    ownerFullName: "Owner Example", ownerEmail: "owner@example.test",
    ownerDateOfBirth: "1990-04-15", ownerGender: "prefer_not_to_say", ownerPhone: "07022123232",
  })) form.set(key, value);
  const { action, getProfile } = setup({
    paystackResult: { accountNumber: "1234567890", accountName: "Owner Example" },
  });
  await assert.rejects(action({}, form), /redirect:\/verify-account/);
  const profile = getProfile();
  assert.equal(profile.owner_full_name, "Owner Example");
  assert.equal(profile.owner_email, "owner@example.test");
  assert.equal(profile.owner_date_of_birth, "1990-04-15");
  assert.equal(profile.owner_gender, "prefer_not_to_say");
  assert.equal(profile.owner_phone, "07022123232");
  assert.equal(profile.business_contact_name, "Ada Example");
});

test("business wizard uses owner details for signup and preserves business contacts", async () => {
  const form = businessForm();
  for (const [key, value] of Object.entries({
    accountFromOwner: "1",
    ownerFullName: "Owner Example", ownerEmail: "owner@example.test",
    ownerDateOfBirth: "1990-04-15", ownerGender: "female", ownerPhone: "07022123232",
    businessContactName: "Owner Example", businessContactEmail: "shop@example.test",
    businessContactPhone: "08033445566", businessPhone: "08033445566",
    businessAlternativePhone: "09012345678", businessEmail: "shop@example.test",
    businessWebsite: "https://example.test/shop", preferredContactMethod: "whatsapp",
  })) form.set(key, value);
  const { action, getProfile, getSignupParameters } = setup({
    paystackResult: { accountNumber: "1234567890", accountName: "Owner Example" },
  });
  await assert.rejects(action({}, form), /redirect:\/verify-account/);
  const profile = getProfile();
  assert.equal(getSignupParameters().email, "owner@example.test");
  assert.equal(profile.first_name, "Owner");
  assert.equal(profile.last_name, "Example");
  assert.equal(profile.legal_full_name, "Owner Example");
  assert.equal(profile.contact_phone, "07022123232");
  assert.equal(profile.business_contact_email, "shop@example.test");
  assert.equal(profile.business_contact_phone, "08033445566");
  assert.equal(profile.business_alternative_phone, "09012345678");
  assert.equal(profile.preferred_contact_method, "whatsapp");
});

test("business owner payout verification requires first and last names", async () => {
  const form = businessForm();
  for (const [key, value] of Object.entries({
    accountFromOwner: "1", ownerFullName: "Ada", ownerEmail: "owner@example.test",
    ownerDateOfBirth: "1990-04-15", ownerGender: "female", ownerPhone: "07022123232",
  })) form.set(key, value);
  const { action, getProfile } = setup();
  assert.match((await action({}, form)).error, /first and last names as shown on their personal bank account/i);
  assert.equal(getProfile(), undefined);
});

test("business owner account rejects missing or invalid owner details", async () => {
  for (const [field, value] of [["ownerFullName", ""], ["ownerPhone", "123"], ["ownerDateOfBirth", ""]]) {
    const form = businessForm();
    for (const [key, entry] of Object.entries({
      accountFromOwner: "1", ownerFullName: "Owner Example", ownerEmail: "owner@example.test",
      ownerDateOfBirth: "1990-04-15", ownerGender: "female", ownerPhone: "07022123232",
    })) form.set(key, entry);
    form.set(field, value);
    const { action, getProfile } = setup();
    assert.match((await action({}, form)).error, /owner's personal information/);
    assert.equal(getProfile(), undefined);
  }
});

test("invalid or partial owner information is rejected", async () => {
  const valid = {
    ownerFullName: "Owner Example", ownerEmail: "owner@example.test",
    ownerDateOfBirth: "1990-04-15", ownerGender: "female", ownerPhone: "07022123232",
  };
  for (const [field, value] of [
    ["ownerFullName", "  "], ["ownerEmail", "invalid"],
    ["ownerDateOfBirth", "2100-01-01"], ["ownerDateOfBirth", "2024-02-30"],
    ["ownerGender", "invalid"], ["ownerPhone", "123"], ["ownerPhone", "+2341234567"],
    ["ownerPhone", "070221232321"],
  ]) {
    const form = businessForm();
    for (const [key, entry] of Object.entries(valid)) form.set(key, entry);
    form.set(field, value);
    const { action, getProfile } = setup();
    assert.match((await action({}, form)).error, /owner's personal information/);
    assert.equal(getProfile(), undefined);
  }
});

test("business contact information is saved separately from contact-person information", async () => {
  const form = businessForm();
  for (const [key, value] of Object.entries({
    businessPhone: "07022123232", businessAlternativePhone: "08033445566",
    businessEmail: "shop@example.test", businessWebsite: "https://example.test/shop",
    preferredContactMethod: "whatsapp",
  })) form.set(key, value);
  const { action, getProfile } = setup();
  await assert.rejects(action({}, form), /redirect:\/verify-account/);
  const profile = getProfile();
  assert.equal(profile.business_phone, "07022123232");
  assert.equal(profile.business_alternative_phone, "08033445566");
  assert.equal(profile.business_email, "shop@example.test");
  assert.equal(profile.business_website, "https://example.test/shop");
  assert.equal(profile.preferred_contact_method, "whatsapp");
  assert.equal(profile.business_contact_email, "ada@example.test");
});

test("business profile contact details fall back to the owner when no business-contact step is submitted", async () => {
  const form = businessForm();
  for (const field of ["businessContactName", "businessContactEmail", "businessContactPhone"]) form.delete(field);
  form.set("ownerFullName", "Owner Example");
  form.set("ownerEmail", "owner@example.test");
  form.set("ownerDateOfBirth", "1990-04-15");
  form.set("ownerGender", "female");
  form.set("ownerPhone", "07022123232");

  const { action, getProfile } = setup({
    paystackResult: { accountNumber: "1234567890", accountName: "Owner Example" },
  });
  await assert.rejects(action({}, form), /redirect:\/verify-account/);

  const profile = getProfile();
  assert.equal(profile.business_contact_name, "Owner Example");
  assert.equal(profile.business_contact_email, "owner@example.test");
  assert.equal(profile.business_contact_phone, "07022123232");
});

test("business contact optional fields can be omitted", async () => {
  const form = businessForm();
  form.set("businessPhone", "07022123232");
  form.set("businessEmail", "shop@example.test");
  form.set("preferredContactMethod", "phone");
  const { action, getProfile } = setup();
  await assert.rejects(action({}, form), /redirect:\/verify-account/);
  assert.equal(getProfile().business_alternative_phone, null);
  assert.equal(getProfile().business_website, null);
});

test("invalid or incomplete business contact information is rejected", async () => {
  const valid = {
    businessPhone: "07022123232", businessAlternativePhone: "",
    businessEmail: "shop@example.test", businessWebsite: "",
    preferredContactMethod: "phone",
  };
  for (const [field, value] of [
    ["businessPhone", ""], ["businessPhone", "123"], ["businessPhone", "+2341234567"],
    ["businessAlternativePhone", "123"], ["businessAlternativePhone", "080334455667"],
    ["businessEmail", "invalid"],
    ["businessWebsite", "javascript:alert(1)"], ["businessWebsite", "https://user:pass@example.test"],
    ["preferredContactMethod", "invalid"],
  ]) {
    const form = businessForm();
    for (const [key, entry] of Object.entries(valid)) form.set(key, entry);
    form.set(field, value);
    const { action, getProfile } = setup();
    assert.match((await action({}, form)).error, /valid business contact information/);
    assert.equal(getProfile(), undefined);
  }
});

test("business address fields and zero-valued coordinates are saved", async () => {
  const form = businessForm();
  for (const [key, value] of Object.entries({
    businessCity: "Lagos", businessState: "Lagos", businessCountry: "Nigeria",
    businessPostalCode: "100001", businessLatitude: "0", businessLongitude: "0",
  })) form.set(key, value);
  const { action, getProfile } = setup();
  await assert.rejects(action({}, form), /redirect:\/verify-account/);
  const profile = getProfile();
  assert.equal(profile.business_address, "Example Street");
  assert.equal(profile.business_city, "Lagos");
  assert.equal(profile.business_state, "Lagos");
  assert.equal(profile.business_country, "Nigeria");
  assert.equal(profile.business_postal_code, "100001");
  assert.equal(profile.business_latitude, 0);
  assert.equal(profile.business_longitude, 0);
});

test("address accepts omitted optional details and rejects invalid locations", async () => {
  const valid = { businessCity: "Lagos", businessState: "Lagos", businessCountry: "Nigeria" };
  const form = businessForm();
  for (const [key, value] of Object.entries(valid)) form.set(key, value);
  const { action, getProfile } = setup();
  await assert.rejects(action({}, form), /redirect:\/verify-account/);
  assert.equal(getProfile().business_postal_code, null);
  assert.equal(getProfile().business_latitude, null);
  assert.equal(getProfile().business_longitude, null);
  for (const [field, value] of [
    ["businessCity", " "], ["businessState", ""], ["businessCountry", ""],
    ["businessLatitude", "6"], ["businessLatitude", "91"],
    ["businessLongitude", "-181"], ["businessLongitude", "nope"],
    ["businessPostalCode", "x".repeat(31)],
  ]) {
    const invalid = businessForm();
    for (const [key, entry] of Object.entries({ ...valid, businessLatitude: "6", businessLongitude: "3" })) invalid.set(key, entry);
    if (field === "businessLatitude" && value === "6") invalid.set("businessLongitude", "");
    invalid.set(field, value);
    const attempt = setup();
    assert.match((await attempt.action({}, invalid)).error, /valid business address/);
    assert.equal(attempt.getProfile(), undefined);
  }
});
