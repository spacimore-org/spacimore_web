import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const source = readFileSync(new URL("../src/app/actions.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

function setup() {
  let profile;
  const admin = {
    storage: { from: () => ({
      upload: async () => ({ error: null }),
      move: async () => ({ error: null }),
    }) },
    from: () => ({ insert: async (value) => { profile = value; return { error: null }; } }),
  };
  const modules = {
    "node:crypto": { randomUUID: () => "uuid" },
    "@supabase/supabase-js": {},
    "next/headers": { cookies: async () => ({ set() {}, delete() {} }) },
    "next/navigation": { redirect: (url) => { throw new Error(`redirect:${url}`); } },
    "@/lib/supabase/admin": { createAdminClient: () => admin },
    "@/lib/supabase/server": { createClient: async () => ({ auth: {
      signUp: async () => ({ data: { user: { id: "vendor" }, session: null }, error: null }),
    } }) },
    "@/lib/supabase/env": { getSiteUrl: () => "https://example.test" },
    "@/lib/supabase/session-cookies": {},
    "@/lib/reset-password": {},
    "@/lib/signup-phone-otp": {},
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
  return { action: exports.vendorSignUpAction, getProfile: () => profile };
}

function businessForm() {
  const form = new FormData();
  for (const [key, value] of Object.entries({
    firstName: "Ada", lastName: "Example", email: "ada@example.test",
    phone: "1234567890", phoneCountryCode: "+234", password: "Password123!",
    confirmPassword: "Password123!", sellerType: "business", businessName: "Sample Shop",
    registrationNumber: "123", businessType: "limited_company", businessAddress: "Example Street",
    businessContactName: "Ada Example", businessContactEmail: "ada@example.test",
    businessContactPhone: "+2341234567890", businessCategory: "Fashion",
    businessDescription: "Locally made fashion.", yearsInBusiness: "3_to_5",
  })) form.set(key, value);
  form.set("businessDocument", new File(["%PDF-test"], "business.pdf", { type: "application/pdf" }));
  return form;
}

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
    ownerDateOfBirth: "1990-04-15", ownerGender: "prefer_not_to_say", ownerPhone: "+2341234567890",
  })) form.set(key, value);
  const { action, getProfile } = setup();
  await assert.rejects(action({}, form), /redirect:\/verify-account/);
  const profile = getProfile();
  assert.equal(profile.owner_full_name, "Owner Example");
  assert.equal(profile.owner_email, "owner@example.test");
  assert.equal(profile.owner_date_of_birth, "1990-04-15");
  assert.equal(profile.owner_gender, "prefer_not_to_say");
  assert.equal(profile.owner_phone, "+2341234567890");
  assert.equal(profile.business_contact_name, "Ada Example");
});

test("invalid or partial owner information is rejected", async () => {
  const valid = {
    ownerFullName: "Owner Example", ownerEmail: "owner@example.test",
    ownerDateOfBirth: "1990-04-15", ownerGender: "female", ownerPhone: "+2341234567890",
  };
  for (const [field, value] of [
    ["ownerFullName", "  "], ["ownerEmail", "invalid"],
    ["ownerDateOfBirth", "2100-01-01"], ["ownerDateOfBirth", "2024-02-30"],
    ["ownerGender", "invalid"], ["ownerPhone", "123"],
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
    businessPhone: "+2341234567890", businessAlternativePhone: "+2349876543210",
    businessEmail: "shop@example.test", businessWebsite: "https://example.test/shop",
    preferredContactMethod: "whatsapp",
  })) form.set(key, value);
  const { action, getProfile } = setup();
  await assert.rejects(action({}, form), /redirect:\/verify-account/);
  const profile = getProfile();
  assert.equal(profile.business_phone, "+2341234567890");
  assert.equal(profile.business_alternative_phone, "+2349876543210");
  assert.equal(profile.business_email, "shop@example.test");
  assert.equal(profile.business_website, "https://example.test/shop");
  assert.equal(profile.preferred_contact_method, "whatsapp");
  assert.equal(profile.business_contact_email, "ada@example.test");
});

test("business contact optional fields can be omitted", async () => {
  const form = businessForm();
  form.set("businessPhone", "1234567890");
  form.set("businessEmail", "shop@example.test");
  form.set("preferredContactMethod", "phone");
  const { action, getProfile } = setup();
  await assert.rejects(action({}, form), /redirect:\/verify-account/);
  assert.equal(getProfile().business_alternative_phone, null);
  assert.equal(getProfile().business_website, null);
});

test("invalid or incomplete business contact information is rejected", async () => {
  const valid = {
    businessPhone: "+2341234567890", businessAlternativePhone: "",
    businessEmail: "shop@example.test", businessWebsite: "",
    preferredContactMethod: "phone",
  };
  for (const [field, value] of [
    ["businessPhone", ""], ["businessPhone", "123"],
    ["businessAlternativePhone", "123"], ["businessEmail", "invalid"],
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
