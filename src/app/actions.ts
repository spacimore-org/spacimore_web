"use server";

import { randomUUID } from "node:crypto";
import { isAuthSessionMissingError } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { getSiteUrl } from "@/lib/supabase/env";
import { sessionOnlyCookie } from "@/lib/supabase/session-cookies";
import { isValidResetPassword } from "@/lib/reset-password";
import { isVendorProductType, vendorProductCategories } from "@/lib/vendor-product-categories";
import { parseVendorPayoutDetails } from "@/lib/vendor-payout";
import { PaystackApiError, resolvePaystackAccount } from "@/lib/payments/paystack";
import { meetsSignupPasswordRequirements } from "@/lib/signup-password";
import {
  checkSignupPhoneOtp,
  getSignupOtpProvider,
  sendSignupPhoneOtp,
  type SignupOtpProvider,
} from "@/lib/signup-phone-otp";

const pendingEmailCookie = "pending_email_verification";
const pendingEmailOtpTypeCookie = "pending_email_otp_type";
const pendingBuyerSignupCookie = "pending_buyer_signup";
const pendingVendorSignupCookie = "pending_vendor_signup";
const pendingBuyerPhoneVerificationCookie = "pending_buyer_phone_verification";
const pendingPhoneCookie = "pending_phone_sign_in";
const emailOtpLifetime = 60 * 60;
const phoneOtpLifetime = 10 * 60;
const buyerPhoneOtpLifetime = 10 * 60;
const buyerPhoneOtpResendDelay = 60_000;
const vendorDocumentBucket = "vendor-verification-documents";
const vendorDocumentMaxBytes = 4 * 1024 * 1024;
const profilePhotoBucket = "profile-photos";
const profilePhotoMaxBytes = 2 * 1024 * 1024;
const vendorBusinessTypes = [
  "sole_proprietorship",
  "limited_company",
  "partnership",
  "nonprofit",
  "other",
] as const;

const accountOptionsByType: Record<string, readonly string[]> = {
  customer: ["buyer", "seller"],
  service_provider: ["book_service", "provide_service"],
  storage: ["rent_space", "lease_space"],
};
const shopperCountryCodes = [
  "+234",
  "+1",
  "+44",
  "+233",
  "+91",
  "+971",
  "+27",
  "+61",
  "+254",
  "+33",
];

export type AuthActionState = {
  error?: string;
  message?: string;
  nextStep?: "phone";
};

export type VendorOnboardingActionState = {
  error?: string;
  message?: string;
  nextStep?: number;
};

type PendingBuyerPhoneVerification = {
  userId: string;
  phone: string;
  pinId: string;
  sentAt: number;
  provider?: SignupOtpProvider;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function readPendingBuyerPhoneVerification(
  value: string | undefined,
): PendingBuyerPhoneVerification | null {
  if (!value) return null;
  try {
    const parsed: unknown = JSON.parse(value);
    if (
      !isRecord(parsed) ||
      typeof parsed.userId !== "string" ||
      typeof parsed.phone !== "string" ||
      typeof parsed.pinId !== "string" ||
      typeof parsed.sentAt !== "number" ||
      (parsed.provider !== undefined && parsed.provider !== "twilio" && parsed.provider !== "termii")
    ) {
      return null;
    }
    return {
      userId: parsed.userId,
      phone: parsed.phone,
      pinId: parsed.pinId,
      sentAt: parsed.sentAt,
      provider: parsed.provider,
    };
  } catch {
    return null;
  }
}

async function setPendingEmailVerification(
  email: string,
  otpType: "signup" | "email",
  isBuyerSignup = false,
  vendorType?: "individual" | "business" | "artisan",
) {
  const cookieStore = await cookies();
  const options = {
    httpOnly: true,
    maxAge: emailOtpLifetime,
    path: "/",
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
  };
  cookieStore.set(pendingEmailCookie, email, options);
  cookieStore.set(pendingEmailOtpTypeCookie, otpType, options);
  if (isBuyerSignup) {
    cookieStore.set(pendingBuyerSignupCookie, "true", options);
  } else {
    cookieStore.delete(pendingBuyerSignupCookie);
  }
  if (vendorType) {
    cookieStore.set(pendingVendorSignupCookie, vendorType, options);
  } else {
    cookieStore.delete(pendingVendorSignupCookie);
  }
}

async function clearPendingEmailVerification() {
  const cookieStore = await cookies();
  cookieStore.delete(pendingEmailCookie);
  cookieStore.delete(pendingEmailOtpTypeCookie);
  cookieStore.delete(pendingBuyerSignupCookie);
  cookieStore.delete(pendingVendorSignupCookie);
}

async function readPendingEmailVerification() {
  const cookieStore = await cookies();
  const email = cookieStore.get(pendingEmailCookie)?.value;
  const otpType = cookieStore.get(pendingEmailOtpTypeCookie)?.value;
  if (!email || (otpType !== "signup" && otpType !== "email")) {
    return null;
  }
  return { email, otpType };
}

async function setPendingPhoneSignIn(phone: string) {
  const cookieStore = await cookies();
  cookieStore.set(pendingPhoneCookie, phone, {
    httpOnly: true,
    maxAge: phoneOtpLifetime,
    path: "/",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
}

async function readPendingPhoneSignIn() {
  const cookieStore = await cookies();
  return cookieStore.get(pendingPhoneCookie)?.value ?? null;
}

async function clearPendingPhoneSignIn() {
  const cookieStore = await cookies();
  cookieStore.delete(pendingPhoneCookie);
}

async function setPendingBuyerPhoneVerification(
  pending: PendingBuyerPhoneVerification,
) {
  const cookieStore = await cookies();
  cookieStore.set(pendingBuyerPhoneVerificationCookie, JSON.stringify(pending), {
    httpOnly: true,
    maxAge: buyerPhoneOtpLifetime,
    path: "/",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
}

async function readPendingBuyerPhoneVerificationCookie() {
  const cookieStore = await cookies();
  return readPendingBuyerPhoneVerification(
    cookieStore.get(pendingBuyerPhoneVerificationCookie)?.value,
  );
}

async function clearPendingBuyerPhoneVerification() {
  const cookieStore = await cookies();
  cookieStore.delete(pendingBuyerPhoneVerificationCookie);
}

async function sendBuyerPhoneOtp(
  phone: string,
  userId: string,
): Promise<{ message: string } | { error: string }> {
  const provider = getSignupOtpProvider();
  if ("error" in provider) return provider;
  const result = await sendSignupPhoneOtp(provider.value, phone);
  if ("error" in result) return result;

  await setPendingBuyerPhoneVerification({
    userId,
    phone,
    pinId: result.value,
    sentAt: Date.now(),
    provider: provider.value,
  });
  return { message: "We sent a verification code to your phone." };
}

function readEmail(formData: FormData) {
  return readEmailField(formData, "email");
}

function readEmailField(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

function readPassword(formData: FormData) {
  const value = formData.get("password");
  return typeof value === "string" ? value : "";
}

const passwordRequirementsMessage =
  "Use at least 12 characters, including uppercase and lowercase letters, a number, and a special character.";

function isValidEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function readText(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function isValidPastDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value &&
    date <= new Date();
}

function isValidBusinessWebsite(value: string) {
  if (value.length > 2048) return false;
  try {
    const url = new URL(value);
    return (url.protocol === "https:" || url.protocol === "http:") &&
      !!url.hostname && !url.username && !url.password;
  } catch {
    return false;
  }
}

async function getVendorDocumentExtension(file: File) {
  if (file.size > vendorDocumentMaxBytes) {
    return null;
  }

  const signature = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  const isPdf =
    file.type === "application/pdf" &&
    signature[0] === 0x25 &&
    signature[1] === 0x50 &&
    signature[2] === 0x44 &&
    signature[3] === 0x46 &&
    signature[4] === 0x2d;
  const isPng =
    file.type === "image/png" &&
    signature.length === 8 &&
    signature[0] === 0x89 &&
    signature[1] === 0x50 &&
    signature[2] === 0x4e &&
    signature[3] === 0x47 &&
    signature[4] === 0x0d &&
    signature[5] === 0x0a &&
    signature[6] === 0x1a &&
    signature[7] === 0x0a;
  const isJpeg =
    file.type === "image/jpeg" &&
    signature[0] === 0xff &&
    signature[1] === 0xd8 &&
    signature[2] === 0xff;

  if (isPdf) return "pdf";
  if (isPng) return "png";
  if (isJpeg) return "jpg";
  return null;
}

async function getProfilePhotoExtension(file: File) {
  if (file.size > profilePhotoMaxBytes) {
    return null;
  }

  const signature = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  const isPng =
    file.type === "image/png" &&
    signature.length === 8 &&
    signature[0] === 0x89 &&
    signature[1] === 0x50 &&
    signature[2] === 0x4e &&
    signature[3] === 0x47 &&
    signature[4] === 0x0d &&
    signature[5] === 0x0a &&
    signature[6] === 0x1a &&
    signature[7] === 0x0a;
  const isJpeg =
    file.type === "image/jpeg" &&
    signature[0] === 0xff &&
    signature[1] === 0xd8 &&
    signature[2] === 0xff;

  if (isPng) return "png";
  if (isJpeg) return "jpg";
  return null;
}

async function removeVendorDocuments(admin: ReturnType<typeof createAdminClient>, paths: string[]) {
  if (!paths.length) return null;
  const { error } = await admin.storage.from(vendorDocumentBucket).remove(paths);
  return error;
}

async function deleteVendorAuthUser(
  admin: ReturnType<typeof createAdminClient>,
  userId: string,
) {
  const { error } = await admin.auth.admin.deleteUser(userId);
  return error;
}

async function setSignInPersistence(formData: FormData) {
  const cookieStore = await cookies();
  if (formData.get("remember") === "on") {
    cookieStore.delete(sessionOnlyCookie);
  } else {
    cookieStore.set(sessionOnlyCookie, "true", {
      httpOnly: true,
      path: "/",
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    });
  }
}

export async function signInAction(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const email = readEmail(formData);
  const password = readPassword(formData);

  if (!isValidEmail(email) || !password) {
    return { error: "Enter a valid email address and password." };
  }

  await setSignInPersistence(formData);
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    return { error: error.message };
  }
  if (!data.user) {
    return { error: "We couldn't sign you in. Please try again." };
  }

  if (data.user.user_metadata.account_verified === false) {
    const { error: otpError } = await supabase.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: false },
    });
    if (otpError) {
      return { error: otpError.message };
    }
    await setPendingEmailVerification(email, "email", data.user.user_metadata.account_role === "buyer");
    redirect("/verify-account");
  }

  redirect("/dashboard");
}

export async function startPhoneSignInAction(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const phoneCountryCode = readText(formData, "phoneCountryCode");
  const phoneNumber = readText(formData, "phone").replace(/\D/g, "");
  if (
    !shopperCountryCodes.some((code) => code === phoneCountryCode) ||
    !/^\d{7,10}$/.test(phoneNumber)
  ) {
    return { error: "Enter a valid phone number." };
  }

  const phone = `${phoneCountryCode}${phoneNumber}`;
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    phone,
    options: { shouldCreateUser: false },
  });
  if (error) {
    return { error: error.message };
  }

  await setPendingPhoneSignIn(phone);
  return { message: "A sign-in code has been sent to your phone." };
}

export async function verifyPhoneSignInOtpAction(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const token = readText(formData, "token");
  if (!/^\d{6}$/.test(token)) {
    return { error: "Enter the 6-digit code from your phone." };
  }

  const phone = await readPendingPhoneSignIn();
  if (!phone) {
    return { error: "This sign-in request has expired. Please try again." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.verifyOtp({
    phone,
    token,
    type: "sms",
  });
  if (error) {
    return { error: "That code is invalid or expired. Check it and try again." };
  }
  if (!data.user) {
    return { error: "We couldn't sign you in. Please request a new code." };
  }

  await clearPendingPhoneSignIn();
  redirect("/services");
}

export async function resendPhoneSignInOtpAction(
  _previousState: AuthActionState,
): Promise<AuthActionState> {
  void _previousState;
  const phone = await readPendingPhoneSignIn();
  if (!phone) {
    return { error: "This sign-in request has expired. Please try again." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    phone,
    options: { shouldCreateUser: false },
  });
  if (error) {
    return { error: error.message };
  }

  return { message: "A new sign-in code has been sent." };
}

export async function signUpAction(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const email = readEmail(formData);
  const password = readPassword(formData);
  const confirmation = formData.get("confirmPassword");
  const firstNameValue = formData.get("firstName");
  const middleName = readText(formData, "middleName");
  const lastNameValue = formData.get("lastName");
  const phoneValue = formData.get("phone");
  const phoneCountryCode = formData.get("phoneCountryCode");
  const dateOfBirth = readText(formData, "dateOfBirth");
  const gender = readText(formData, "gender");
  const profilePhotoValue = formData.get("profilePhoto");
  const profilePhoto =
    profilePhotoValue instanceof File && profilePhotoValue.size > 0
      ? profilePhotoValue
      : null;
  const accountType = formData.get("accountType");
  const accountOption = formData.get("accountOption");
  const validAccountTypes = [
    "customer",
    "business",
    "service_provider",
    "agent",
    "storage",
  ];

  if (!isValidEmail(email)) {
    return { error: "Enter a valid email address." };
  }
  if (typeof accountType !== "string" || !validAccountTypes.includes(accountType)) {
    return { error: "Choose a valid account type." };
  }
  const validOptions = accountOptionsByType[accountType];
  let accountRole: string | undefined;
  if (validOptions) {
    if (typeof accountOption !== "string" || !validOptions.includes(accountOption)) {
      return { error: "Choose a valid account option." };
    }
    accountRole = accountOption;
  } else if (accountOption !== null && accountOption !== "") {
    return { error: "Choose a valid account option." };
  }
  const firstName = typeof firstNameValue === "string" ? firstNameValue.trim() : "";
  const lastName = typeof lastNameValue === "string" ? lastNameValue.trim() : "";
  const phone = typeof phoneValue === "string" ? phoneValue.trim() : "";
  const profilePhotoExtension = profilePhoto
    ? await getProfilePhotoExtension(profilePhoto)
    : null;
  if (profilePhoto && !profilePhotoExtension) {
    return { error: "Profile photos must be a PNG or JPEG no larger than 2 MB." };
  }
  if (
    accountRole === "buyer" &&
    dateOfBirth &&
    (!/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth) ||
      Number.isNaN(Date.parse(`${dateOfBirth}T00:00:00Z`)) ||
      new Date(`${dateOfBirth}T00:00:00Z`).toISOString().slice(0, 10) !== dateOfBirth ||
      new Date(`${dateOfBirth}T00:00:00Z`) > new Date())
  ) {
    return { error: "Enter a valid date of birth that is not in the future." };
  }
  if (
    accountRole === "buyer" &&
    gender &&
    !["female", "male", "other", "prefer_not_to_say"].includes(gender)
  ) {
    return { error: "Choose a valid gender option." };
  }
  if (
    (accountRole === "buyer" || accountRole === "seller" || accountRole === "provide_service") &&
    (!firstName ||
      !lastName ||
      typeof phoneCountryCode !== "string" ||
      !shopperCountryCodes.some((code) => code === phoneCountryCode) ||
      !/^\d{7,10}$/.test(phone))
  ) {
    return { error: "Enter your first name, last name, and a valid phone number." };
  }
  if (!meetsSignupPasswordRequirements(password)) {
    return { error: passwordRequirementsMessage };
  }
  if (typeof confirmation !== "string" || password !== confirmation) {
    return { error: "Those passwords do not match." };
  }
  if (accountRole === "seller") {
    return { error: "Complete the seller registration details to create a vendor account." };
  }

  let admin: ReturnType<typeof createAdminClient> | null = null;
  let pendingProfilePhotoPath: string | null = null;
  if (profilePhoto && profilePhotoExtension) {
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return { error: "Profile photo uploads are not configured. Please contact support." };
    }
    admin = createAdminClient();
    pendingProfilePhotoPath = `pending/${randomUUID()}.${profilePhotoExtension}`;
    const { error: uploadError } = await admin.storage
      .from(profilePhotoBucket)
      .upload(pendingProfilePhotoPath, profilePhoto, {
        contentType: profilePhoto.type,
        upsert: false,
      });
    if (uploadError) {
      return { error: `Could not upload your profile photo: ${uploadError.message}` };
    }
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: new URL("/auth/callback", getSiteUrl()).toString(),
      data: {
        account_type: accountType,
        ...(accountRole ? { account_role: accountRole } : {}),
        ...(accountRole === "buyer"
          ? {
              first_name: firstName,
              middle_name: middleName || null,
              last_name: lastName,
              phone: `${phoneCountryCode}${phone}`,
              phone_country_code: phoneCountryCode,
              date_of_birth: dateOfBirth || null,
              gender: gender || null,
              account_verified: false,
            }
          : {}),
        ...(accountRole === "provide_service"
          ? {
              first_name: firstName,
              last_name: lastName,
              phone: `${phoneCountryCode}${phone}`,
              phone_country_code: phoneCountryCode,
              account_verified: false,
              artisan_profile_complete: false,
            }
          : {}),
      },
    },
  });

  if (error) {
    if (admin && pendingProfilePhotoPath) {
      const { error: cleanupError } = await admin.storage
        .from(profilePhotoBucket)
        .remove([pendingProfilePhotoPath]);
      return {
        error: cleanupError
          ? `${error.message} Profile photo cleanup failed: ${cleanupError.message}`
          : error.message,
      };
    }
    return { error: error.message };
  }

  if (accountRole === "buyer") {
    if (!data.user) {
      if (admin && pendingProfilePhotoPath) {
        const { error: cleanupError } = await admin.storage
          .from(profilePhotoBucket)
          .remove([pendingProfilePhotoPath]);
        if (cleanupError) {
          return {
            error: `We couldn't start verification, and profile photo cleanup failed: ${cleanupError.message}`,
          };
        }
      }
      return { error: "We couldn't start verification. Please try signing up again." };
    }
    if (admin && pendingProfilePhotoPath && profilePhotoExtension) {
      const finalProfilePhotoPath =
        `${data.user.id}/${randomUUID()}.${profilePhotoExtension}`;
      const { error: moveError } = await admin.storage
        .from(profilePhotoBucket)
        .move(pendingProfilePhotoPath, finalProfilePhotoPath);
      if (moveError) {
        const { error: cleanupError } = await admin.storage
          .from(profilePhotoBucket)
          .remove([pendingProfilePhotoPath]);
        const deleteError = await deleteVendorAuthUser(admin, data.user.id);
        const cleanupMessages = [cleanupError?.message, deleteError?.message].filter(Boolean);
        return {
          error: cleanupMessages.length
            ? `Could not finalize your profile photo: ${moveError.message}. Cleanup failed: ${cleanupMessages.join("; ")}`
            : `Could not finalize your profile photo: ${moveError.message}`,
        };
      }

      const photoUrl = admin.storage
        .from(profilePhotoBucket)
        .getPublicUrl(finalProfilePhotoPath).data.publicUrl;
      const { error: metadataError } = await admin.auth.admin.updateUserById(data.user.id, {
        user_metadata: {
          ...data.user.user_metadata,
          profile_photo_path: finalProfilePhotoPath,
          profile_photo_url: photoUrl,
        },
      });
      if (metadataError) {
        const { error: cleanupError } = await admin.storage
          .from(profilePhotoBucket)
          .remove([finalProfilePhotoPath]);
        const deleteError = await deleteVendorAuthUser(admin, data.user.id);
        const cleanupMessages = [cleanupError?.message, deleteError?.message].filter(Boolean);
        return {
          error: cleanupMessages.length
            ? `Could not save your profile photo: ${metadataError.message}. Cleanup failed: ${cleanupMessages.join("; ")}`
            : `Could not save your profile photo: ${metadataError.message}`,
        };
      }
    }
    let otpType: "signup" | "email" = "signup";
    if (data.session) {
      const { error: otpError } = await supabase.auth.signInWithOtp({
        email,
        options: { shouldCreateUser: false },
      });
      if (otpError) {
        return { error: otpError.message };
      }
      otpType = "email";
    }
    await setPendingEmailVerification(email, otpType, accountRole === "buyer");
    redirect("/verify-account");
  }

  if (accountRole === "provide_service") {
    if (!data.user) {
      return { error: "We couldn't start verification. Please try signing up again." };
    }
    let otpType: "signup" | "email" = "signup";
    if (data.session) {
      const { error: otpError } = await supabase.auth.signInWithOtp({
        email,
        options: { shouldCreateUser: false },
      });
      if (otpError) {
        return { error: otpError.message };
      }
      otpType = "email";
    }
    await setPendingEmailVerification(email, otpType, false, "artisan");
    redirect("/verify-account");
  }

  if (data.session) {
    redirect("/dashboard");
  }

  return {
    message: "Check your inbox for a confirmation link to finish creating your account.",
  };
}

export async function vendorSignUpAction(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const sellerType = readText(formData, "sellerType");
  const sellerKind = readText(formData, "sellerKind") === "food" ? "food" : "marketplace";
  const personalFirstName = readText(formData, "personalFirstName");
  const personalLastName = readText(formData, "personalLastName");
  const personalEmail = readEmailField(formData, "personalEmail");
  const personalPhone = readText(formData, "personalPhone");
  const ownerFullName = readText(formData, "ownerFullName");
  const ownerFirstName = readText(formData, "ownerFirstName");
  const ownerLastName = readText(formData, "ownerLastName");
  const ownerEmail = readEmailField(formData, "ownerEmail");
  const ownerPhone = readText(formData, "ownerPhone");
  const accountFromOwner = sellerType === "business" && readText(formData, "accountFromOwner") === "1";
  const individualNameParts = [
    personalFirstName.trim().split(/\s+/)[0] ?? "",
    personalLastName.trim() || personalFirstName.trim().split(/\s+/).slice(1).join(" "),
  ].filter(Boolean);
  const ownerNameParts = ownerFirstName || ownerLastName
    ? [ownerFirstName, ownerLastName].filter((part) => part.trim())
    : ownerFullName.trim().split(/\s+/);
  const firstName = sellerType === "individual"
    ? individualNameParts[0] ?? ""
    : accountFromOwner ? ownerNameParts[0] ?? ""
    : readText(formData, "firstName");
  const lastName = sellerType === "individual"
    ? individualNameParts.slice(1).join(" ") || readText(formData, "lastName")
    : accountFromOwner ? ownerNameParts.slice(1).join(" ")
    : readText(formData, "lastName");
  const email = sellerType === "individual" ? personalEmail : accountFromOwner ? ownerEmail : readEmail(formData);
  const password = sellerType === "individual" ? `${randomUUID()}Aa1!` : readPassword(formData);
  const confirmation = formData.get("confirmPassword");
  const phone = sellerType === "individual" ? personalPhone : accountFromOwner ? ownerPhone : readText(formData, "phone");
  const phoneCountryCode = sellerType === "individual" ? "+234" : readText(formData, "phoneCountryCode");
  const storeName = readText(formData, "storeName");
  const storeDescription = readText(formData, "storeDescription");
  const storeSocialMedia = readText(formData, "storeSocialMedia");
  const storeCategory = readText(formData, "storeCategory");
  const storeAddress = readText(formData, "storeAddress");
  const storeOpeningTime = readText(formData, "storeOpeningTime");
  const storeClosingTime = readText(formData, "storeClosingTime");

  if (sellerType !== "individual" && !isValidEmail(email)) {
    return { error: "Enter a valid email address." };
  }
  if (sellerType !== "individual" && sellerType !== "business") {
    return { error: "Choose an individual or registered business seller type." };
  }
  if (
    sellerType === "business" && !accountFromOwner &&
    (!firstName || !lastName || !/^\d{7,10}$/.test(phone) ||
      !shopperCountryCodes.some((code) => code === phoneCountryCode))
  ) {
    return { error: "Enter your first name, last name, and a valid phone number." };
  }
  if (sellerType === "business") {
    if (!meetsSignupPasswordRequirements(password)) {
      return { error: passwordRequirementsMessage };
    }
    if (typeof confirmation !== "string" || password !== confirmation) {
      return { error: "Those passwords do not match." };
    }
  }
  const payoutDetailsResult = parseVendorPayoutDetails(formData, {
    requireAccountName: false,
  });
  if ("error" in payoutDetailsResult) return { error: payoutDetailsResult.error };
  let payoutDetails = payoutDetailsResult.details;
  if (payoutDetails.accountType !== "personal") {
    return {
      error: sellerType === "business"
        ? "Business bank accounts are not available yet. Choose a personal account in the owner's name."
        : "Choose a personal account for vendor payouts.",
    };
  }

  const dateOfBirth = readText(formData, "personalDateOfBirth") || null;
  const personalGender = readText(formData, "personalGender");
  const businessName = readText(formData, "businessName");
  const registrationNumber = readText(formData, "registrationNumber");
  const businessType = readText(formData, "businessType");
  const businessCategory = readText(formData, "businessCategory");
  const businessProductType = readText(formData, "businessProductType");
  const businessDescription = readText(formData, "businessDescription");
  const yearsInBusiness = readText(formData, "yearsInBusiness");
  const ownerDateOfBirth = readText(formData, "ownerDateOfBirth");
  const ownerGender = readText(formData, "ownerGender");
  const businessPhone = readText(formData, "businessPhone");
  const businessAlternativePhone = readText(formData, "businessAlternativePhone");
  const businessEmail = readEmailField(formData, "businessEmail");
  const businessWebsite = readText(formData, "businessWebsite");
  const preferredContactMethod = readText(formData, "preferredContactMethod");
  const businessAddress = readText(formData, "businessAddress");
  const businessCity = readText(formData, "businessCity");
  const businessState = readText(formData, "businessState");
  const businessCountry = readText(formData, "businessCountry");
  const businessPostalCode = readText(formData, "businessPostalCode");
  const businessLatitude = readText(formData, "businessLatitude");
  const businessLongitude = readText(formData, "businessLongitude");
  const businessContactName = readText(formData, "businessContactName") || ownerFullName;
  const businessContactEmail = readEmailField(formData, "businessContactEmail") || ownerEmail || email;
  const businessContactPhone = readText(formData, "businessContactPhone") || ownerPhone;
  const identityDocumentValue = formData.get("identityDocument");
  const businessDocumentValue = formData.get("businessDocument");
  const businessLogoValue = formData.get("businessLogo");
  const additionalDocumentValue = formData.get("additionalDocument");
  const storeLogoValue = formData.get("storeLogo");
  const storeBannerValue = formData.get("storeBanner");
  const identityDocument =
    identityDocumentValue instanceof File && identityDocumentValue.size > 0
      ? identityDocumentValue
      : null;
  const businessDocument =
    businessDocumentValue instanceof File && businessDocumentValue.size > 0
      ? businessDocumentValue
      : null;
  const businessLogo = sellerType === "business" && businessLogoValue instanceof File && businessLogoValue.size > 0
    ? businessLogoValue : null;
  const additionalDocument = sellerType === "business" && additionalDocumentValue instanceof File && additionalDocumentValue.size > 0
    ? additionalDocumentValue : null;
  const storeLogo = sellerType === "individual" && storeLogoValue instanceof File && storeLogoValue.size > 0 ? storeLogoValue : null;
  const storeBanner = sellerType === "individual" && storeBannerValue instanceof File && storeBannerValue.size > 0 ? storeBannerValue : null;

  if (sellerType === "individual") {
    if (["storeCategory", "storeAddress", "storeOpeningTime", "storeClosingTime"].some((field) => formData.has(field)) &&
        (!vendorProductCategories.some(({ category }) => category === storeCategory) ||
          !storeAddress || storeAddress.length > 300 ||
          (storeOpeningTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(storeOpeningTime)) ||
          (storeClosingTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(storeClosingTime)) ||
          (storeOpeningTime && !storeClosingTime) ||
          (!storeOpeningTime && storeClosingTime))) {
      return { error: "Enter a valid category and pickup address. Operating hours are optional, but both times must be provided together." };
    }
    if ((formData.has("storeLogo") || formData.has("storeBanner")) && (!storeLogo || !storeBanner)) {
      return { error: "Upload both a store logo and banner, or skip this step." };
    }
    if ((formData.has("storeName") || formData.has("storeDescription") || formData.has("storeSocialMedia")) &&
        (!storeName || storeName.length > 200 || !storeDescription || storeDescription.length > 500 ||
          (storeSocialMedia && !isValidBusinessWebsite(storeSocialMedia)))) {
      return { error: "Enter a store name, a description of no more than 500 characters, and a valid social media URL if provided." };
    }
    if (
      !personalFirstName.trim() || personalFirstName.length > 100 || !firstName || !lastName ||
      personalEmail.length > 254 || !isValidEmail(personalEmail) ||
      personalEmail !== email ||
      !dateOfBirth || !isValidPastDate(dateOfBirth) ||
      !["female", "male", "other", "prefer_not_to_say"].includes(personalGender) ||
      !/^\d{11}$/.test(personalPhone)
    ) {
      return { error: "Complete your personal information with a valid email, date of birth, gender, and phone number." };
    }
  } else {
    if (formData.has("businessProductType") && !isVendorProductType(businessCategory, businessProductType)) {
      return { error: "Select a valid product type for your business category." };
    }
    if (
      (businessCity || businessState || businessCountry || businessPostalCode || businessLatitude || businessLongitude) &&
      (!businessAddress || businessAddress.length > 300 ||
        !businessCity || businessCity.length > 100 || !businessState || businessState.length > 100 ||
        !businessCountry || businessCountry.length > 100 || businessPostalCode.length > 30 ||
        ((businessLatitude || businessLongitude) &&
          (!businessLatitude || !businessLongitude ||
            businessLatitude.length > 32 || businessLongitude.length > 32 ||
            !/^-?(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(businessLatitude) ||
            !/^-?(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(businessLongitude) ||
            !Number.isFinite(Number(businessLatitude)) || !Number.isFinite(Number(businessLongitude)) ||
            Math.abs(Number(businessLatitude)) > 90 || Math.abs(Number(businessLongitude)) > 180)))
    ) {
      return { error: "Enter a valid business address and, if provided, both map coordinates." };
    }
    if (
      (businessPhone || businessAlternativePhone || businessEmail || businessWebsite || preferredContactMethod) &&
      (!/^\d{11}$/.test(businessPhone) ||
        (businessAlternativePhone && !/^\d{11}$/.test(businessAlternativePhone)) ||
        businessEmail.length > 254 || !isValidEmail(businessEmail) ||
        (businessWebsite && !isValidBusinessWebsite(businessWebsite)) ||
        !["phone", "email", "whatsapp"].includes(preferredContactMethod))
    ) {
      return { error: "Enter valid business contact information and select a preferred contact method." };
    }
    if (
      (accountFromOwner || ownerFullName || ownerEmail || ownerDateOfBirth || ownerGender || ownerPhone) &&
      (ownerFullName.length < 3 || ownerFullName.length > 200 ||
        ownerEmail.length > 254 || !isValidEmail(ownerEmail) ||
        !isValidPastDate(ownerDateOfBirth) ||
        !["female", "male", "other", "prefer_not_to_say"].includes(ownerGender) ||
        !/^\d{11}$/.test(ownerPhone))
    ) {
      return { error: "Complete the owner's personal information with a valid date of birth and phone number." };
    }
    if (
      ownerNameParts.length < 2 ||
      ownerNameParts[0].length > 100 ||
      ownerNameParts.slice(1).join(" ").length > 100
    ) {
      return { error: "Enter the business owner's first and last names as shown on their personal bank account." };
    }
    if (
      (businessCategory || businessDescription || yearsInBusiness) &&
      (!vendorProductCategories.some(({ category }) => category === businessCategory) ||
        !businessDescription || businessDescription.length > 500 ||
        !["less_than_1", "1_to_2", "3_to_5", "6_to_10", "more_than_10"].includes(yearsInBusiness))
    ) {
      return { error: "Complete your business information, including a description of no more than 500 characters." };
    }
    if (
      !businessName ||
      businessName.length > 200 ||
      !registrationNumber ||
      registrationNumber.length > 100 ||
      !vendorBusinessTypes.some((type) => type === businessType) ||
      !businessAddress ||
      !businessContactName ||
      !isValidEmail(businessContactEmail) ||
      !/^\d{11}$/.test(businessContactPhone)
    ) {
      return { error: "Complete all registered business and contact details." };
    }
    if (!businessDocument) {
      return { error: "Upload the business registration document." };
    }
    if (formData.has("businessDocumentsStep") && !identityDocument) {
      return { error: "Upload the owner's ID card." };
    }
  }

  if (sellerType === "individual" || sellerType === "business") {
    try {
      const account = await resolvePaystackAccount(
        payoutDetails.accountNumber,
        payoutDetails.bankCode,
      );
      payoutDetails = { ...payoutDetails, accountName: account.accountName };
    } catch (error) {
      if (!(error instanceof PaystackApiError)) throw error;
      if (error.configurationError) {
        console.error("Paystack account verification is not configured");
        return {
          error: "Paystack account verification is not configured. Please contact support.",
        };
      }
      if (error.statusCode === 429) {
        return {
          error: "Paystack test mode has reached its daily bank lookup limit. Wait until the limit resets or configure a live Paystack key.",
        };
      }
      if (error.definitive) {
        return {
          error: "We could not verify this bank account. Check the bank and account number.",
        };
      }
      return {
        error: "Account verification is temporarily unavailable. Please try again.",
      };
    }
  }

  const uploadedFiles = [identityDocument, businessDocument, businessLogo, additionalDocument, storeLogo, storeBanner].filter((file): file is File => file !== null);
  if (uploadedFiles.reduce((total, file) => total + file.size, 0) > vendorDocumentMaxBytes) {
    return { error: "The combined size of all uploads must be no more than 4 MB." };
  }
  const identityDocumentExtension = identityDocument
    ? await getVendorDocumentExtension(identityDocument)
    : null;
  const businessDocumentExtension = businessDocument
    ? await getVendorDocumentExtension(businessDocument)
    : null;
  const businessLogoExtension = businessLogo ? await getVendorDocumentExtension(businessLogo) : null;
  const additionalDocumentExtension = additionalDocument ? await getVendorDocumentExtension(additionalDocument) : null;
  const storeLogoExtension = storeLogo ? await getVendorDocumentExtension(storeLogo) : null;
  const storeBannerExtension = storeBanner ? await getVendorDocumentExtension(storeBanner) : null;
  if (identityDocument && !identityDocumentExtension) {
    return { error: "Identity documents must be a PDF, PNG, or JPEG no larger than 4 MB." };
  }
  if (businessDocument && !businessDocumentExtension) {
    return { error: "Business documents must be a PDF, PNG, or JPEG no larger than 4 MB." };
  }
  if (businessLogo && (businessLogo.size > 2 * 1024 * 1024 || !businessLogoExtension || businessLogoExtension === "pdf")) {
    return { error: "The business logo must be a JPG or PNG no larger than 2 MB." };
  }
  if (additionalDocument && !additionalDocumentExtension) {
    return { error: "Additional documents must be a PDF, PNG, or JPEG." };
  }
  if ((storeLogo && (!storeLogoExtension || storeLogoExtension === "pdf")) ||
      (storeBanner && (!storeBannerExtension || storeBannerExtension === "pdf"))) {
    return { error: "Store logo and banner must be PNG or JPG images." };
  }
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return { error: "Vendor registration storage is not configured. Please contact support." };
  }

  const admin = createAdminClient();
  const documents: Array<{
    pendingPath: string;
    finalPath: string;
    extension: string;
    profileColumn: "identity_document_path" | "business_registration_document_path" | "business_logo_path" | "additional_document_path" | "store_logo_path" | "store_banner_path";
  }> = [];
  const documentsToUpload: Array<{
    file: File;
    extension: string;
    profileColumn: "identity_document_path" | "business_registration_document_path" | "business_logo_path" | "additional_document_path" | "store_logo_path" | "store_banner_path";
  }> = [];
  if (identityDocument && identityDocumentExtension) {
    documentsToUpload.push({
      file: identityDocument,
      extension: identityDocumentExtension,
      profileColumn: "identity_document_path",
    });
  }
  if (businessDocument && businessDocumentExtension) {
    documentsToUpload.push({
      file: businessDocument,
      extension: businessDocumentExtension,
      profileColumn: "business_registration_document_path",
    });
  }
  if (businessLogo && businessLogoExtension) {
    documentsToUpload.push({ file: businessLogo, extension: businessLogoExtension, profileColumn: "business_logo_path" });
  }
  if (additionalDocument && additionalDocumentExtension) {
    documentsToUpload.push({ file: additionalDocument, extension: additionalDocumentExtension, profileColumn: "additional_document_path" });
  }
  if (storeLogo && storeLogoExtension) {
    documentsToUpload.push({ file: storeLogo, extension: storeLogoExtension, profileColumn: "store_logo_path" });
  }
  if (storeBanner && storeBannerExtension) {
    documentsToUpload.push({ file: storeBanner, extension: storeBannerExtension, profileColumn: "store_banner_path" });
  }

  for (const document of documentsToUpload) {
    const id = randomUUID();
    const pendingPath = `pending/${id}.${document.extension}`;
    const { error } = await admin.storage
      .from(vendorDocumentBucket)
      .upload(pendingPath, document.file, {
        contentType: document.file.type,
        upsert: false,
      });

    if (error) {
      const cleanupError = await removeVendorDocuments(
        admin,
        documents.map(({ pendingPath: uploadedPath }) => uploadedPath),
      );
      return {
        error: cleanupError
          ? `Could not upload the vendor document: ${error.message}. Cleanup also failed: ${cleanupError.message}`
          : `Could not upload the vendor document: ${error.message}`,
      };
    }

    documents.push({
      pendingPath,
      finalPath: "",
      extension: document.extension,
      profileColumn: document.profileColumn,
    });
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: new URL("/auth/callback", getSiteUrl()).toString(),
      data: {
        account_type: "customer",
        account_role: "seller",
        seller_type: sellerType,
        seller_kind: sellerKind,
        account_verified: false,
      },
    },
  });

  if (error || !data.user) {
    const cleanupError = await removeVendorDocuments(
      admin,
      documents.map(({ pendingPath }) => pendingPath),
    );
    if (cleanupError) {
      return { error: `Could not complete vendor registration or clean up uploaded documents: ${cleanupError.message}` };
    }
    return { error: error?.message ?? "We couldn't create your vendor account. Please try again." };
  }

  for (const document of documents) {
    const finalPath = `${data.user.id}/${randomUUID()}.${document.extension}`;
    const { error: moveError } = await admin.storage
      .from(vendorDocumentBucket)
      .move(document.pendingPath, finalPath);
    if (moveError) {
      const cleanupError = await removeVendorDocuments(
        admin,
        documents.flatMap(({ pendingPath, finalPath }) => [
          pendingPath,
          ...(finalPath ? [finalPath] : []),
        ]),
      );
      const deleteError = await deleteVendorAuthUser(admin, data.user.id);
      const cleanupMessages = [
        cleanupError?.message,
        deleteError?.message,
      ].filter(Boolean);
      return {
        error: cleanupMessages.length
          ? `Could not complete vendor registration or clean up: ${cleanupMessages.join("; ")}`
          : `Could not finalize the vendor document upload: ${moveError.message}`,
      };
    }
    document.finalPath = finalPath;
  }

  const documentPaths = Object.fromEntries(
    documents.map(({ profileColumn, finalPath }) => [profileColumn, finalPath]),
  );
  const { error: profileError } = await admin.from("vendor_profiles").insert({
    user_id: data.user.id,
    seller_type: sellerType,
    first_name: firstName,
    last_name: lastName,
    legal_full_name: sellerType === "individual" ? personalFirstName.trim() : accountFromOwner ? ownerFullName : `${firstName} ${lastName}`,
    date_of_birth: sellerType === "individual" ? dateOfBirth : null,
    contact_email: sellerType === "individual" ? personalEmail : email,
    contact_phone: sellerType === "individual" || accountFromOwner ? phone : `${phoneCountryCode}${phone}`,
    ...(sellerType === "individual" ? { gender: personalGender } : {}),
    ...(sellerType === "individual" && storeName ? {
      store_name: storeName,
      store_description: storeDescription,
      store_social_media: storeSocialMedia || null,
    } : {}),
    ...(sellerType === "individual" && storeCategory ? {
      store_category: storeCategory,
      store_address: storeAddress,
      store_opening_time: storeOpeningTime,
      store_closing_time: storeClosingTime,
    } : {}),
    business_name: sellerType === "business" ? businessName : null,
    registration_number: sellerType === "business" ? registrationNumber : null,
    business_type: sellerType === "business" ? businessType : null,
    ...(sellerType === "business" && businessCategory ? {
      business_category: businessCategory,
      business_description: businessDescription,
      years_in_business: yearsInBusiness,
    } : {}),
    ...(sellerType === "business" && businessProductType ? {
      business_product_type: businessProductType,
    } : {}),
    ...(sellerType === "business" && ownerFullName ? {
      owner_full_name: ownerFullName,
      owner_email: ownerEmail,
      owner_date_of_birth: ownerDateOfBirth,
      owner_gender: ownerGender,
      owner_phone: ownerPhone,
    } : {}),
    ...(sellerType === "business" && businessPhone ? {
      business_phone: businessPhone,
      business_alternative_phone: businessAlternativePhone || null,
      business_email: businessEmail,
      business_website: businessWebsite || null,
      preferred_contact_method: preferredContactMethod,
    } : {}),
    business_address: sellerType === "business" ? businessAddress : null,
    ...(sellerType === "business" && businessCity ? {
      business_city: businessCity,
      business_state: businessState,
      business_country: businessCountry,
      business_postal_code: businessPostalCode || null,
      business_latitude: businessLatitude ? Number(businessLatitude) : null,
      business_longitude: businessLongitude ? Number(businessLongitude) : null,
    } : {}),
    business_contact_name: sellerType === "business" ? businessContactName : null,
    business_contact_email: sellerType === "business" ? businessContactEmail : null,
    business_contact_phone: sellerType === "business" ? businessContactPhone : null,
    ...documentPaths,
  });

  if (profileError) {
    const cleanupError = await removeVendorDocuments(
      admin,
      documents.map(({ finalPath }) => finalPath),
    );
    const deleteError = await deleteVendorAuthUser(admin, data.user.id);
    const cleanupMessages = [
      cleanupError?.message,
      deleteError?.message,
    ].filter(Boolean);
    return {
      error: cleanupMessages.length
        ? `Could not save your vendor details or clean up: ${cleanupMessages.join("; ")}`
        : `Could not save your vendor details: ${profileError.message}`,
    };
  }

  const { error: payoutDetailsError } = await admin.from("vendor_payout_details").insert({
    vendor_id: data.user.id,
    bank_name: payoutDetails.bankName,
    bank_code: payoutDetails.bankCode,
    account_number: payoutDetails.accountNumber,
    account_name: payoutDetails.accountName,
    account_type: payoutDetails.accountType,
  });
  if (payoutDetailsError) {
    const cleanupError = await removeVendorDocuments(
      admin,
      documents.map(({ finalPath }) => finalPath),
    );
    const deleteError = await deleteVendorAuthUser(admin, data.user.id);
    const cleanupMessages = [cleanupError?.message, deleteError?.message].filter(Boolean);
    return {
      error: cleanupMessages.length
        ? `Could not save your payout details or clean up: ${cleanupMessages.join("; ")}`
        : "Could not save your payout details. Confirm the payout migration is applied and try again.",
    };
  }

  if (data.session) {
    const { error: otpError } = await supabase.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: false },
    });
    if (otpError) {
      return { error: `Your account was created, but we couldn't send its verification code: ${otpError.message}` };
    }
    await setPendingEmailVerification(email, "email", false, sellerType);
  } else {
    await setPendingEmailVerification(email, "signup", false, sellerType);
  }

  redirect("/verify-account");
}

export async function startVendorAccountAction(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const sellerType = readText(formData, "sellerType");
  const sellerKind = readText(formData, "sellerKind") === "food" ? "food" : "marketplace";
  const firstName = readText(formData, "firstName").trim();
  const lastName = readText(formData, "lastName").trim();
  const email = readEmail(formData);
  const phone = readText(formData, "phone").trim();
  const dateOfBirth = readText(formData, "dateOfBirth");
  const gender = readText(formData, "gender");

  if (sellerType !== "individual" && sellerType !== "business") {
    return { error: "Choose an individual or business vendor account." };
  }
  if (!firstName || firstName.length > 100 || !lastName || lastName.length > 100) {
    return { error: "Enter your first and last name." };
  }
  if (!isValidEmail(email)) return { error: "Enter a valid email address." };
  if (!/^\d{11}$/.test(phone)) return { error: "Enter a valid 11-digit phone number." };
  if (!dateOfBirth || !isValidPastDate(dateOfBirth)) {
    return { error: "Enter a valid date of birth." };
  }
  if (!["female", "male", "other", "prefer_not_to_say"].includes(gender)) {
    return { error: "Choose a gender." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password: `${randomUUID()}Aa1!`,
    options: {
      emailRedirectTo: new URL("/auth/callback", getSiteUrl()).toString(),
      data: {
        account_type: "customer",
        account_role: "seller",
        seller_type: sellerType,
        seller_kind: sellerKind,
        first_name: firstName,
        last_name: lastName,
        phone,
        account_verified: false,
      },
    },
  });
  if (error || !data.user) {
    return { error: error?.message ?? "We couldn't create your vendor account. Please try again." };
  }

  const admin = createAdminClient();
  const { error: profileError } = await admin.from("vendor_profiles").insert({
    user_id: data.user.id,
    seller_type: sellerType,
    first_name: firstName,
    last_name: lastName,
    legal_full_name: `${firstName} ${lastName}`,
    date_of_birth: dateOfBirth,
    gender,
    contact_email: email,
    contact_phone: phone,
    verification_status: "pending",
    onboarding_status: "draft",
  });
  if (profileError) {
    const cleanupError = await deleteVendorAuthUser(admin, data.user.id);
    return {
      error: cleanupError
        ? `We couldn't save your initial vendor details or clean up the account: ${cleanupError.message}`
        : "We couldn't save your initial vendor details. Please try again.",
    };
  }

  if (data.session) {
    const { error: otpError } = await supabase.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: false },
    });
    if (otpError) {
      return { error: `Your account was created, but we couldn't send its verification code: ${otpError.message}` };
    }
    await setPendingEmailVerification(email, "email", false, sellerType);
  } else {
    await setPendingEmailVerification(email, "signup", false, sellerType);
  }

  redirect("/verify-account");
}

export async function saveVendorOnboardingStepAction(
  _previousState: VendorOnboardingActionState,
  formData: FormData,
): Promise<VendorOnboardingActionState> {
  const supabase = await createClient();
  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError) throw authError;
  const user = auth.user;
  if (
    !user ||
    user.user_metadata.account_role !== "seller" ||
    user.user_metadata.account_verified !== true ||
    !user.email_confirmed_at
  ) {
    return { error: "Verify your email and sign in before completing vendor setup." };
  }

  const admin = createAdminClient();
  const { data: profile, error: profileError } = await admin
    .from("vendor_profiles")
    .select("*")
    .eq("user_id", user.id)
    .maybeSingle();
  if (profileError) throw profileError;
  if (!profile || !["individual", "business"].includes(profile.seller_type)) {
    return { error: "Your vendor profile is unavailable. Please contact support." };
  }
  if (profile.onboarding_status === "submitted" || profile.verification_status === "approved") {
    return { error: "Your vendor application has already been submitted." };
  }

  const sellerType = profile.seller_type as "individual" | "business";
  const step = readText(formData, "step");
  let nextStep: number;
  let patch: Record<string, unknown> | null = null;

  if (sellerType === "individual" && step === "store") {
    const storeName = readText(formData, "storeName").trim();
    const storeDescription = readText(formData, "storeDescription").trim();
    const socialMedia = readText(formData, "storeSocialMedia").trim();
    if (!storeName || storeName.length > 200 || !storeDescription || storeDescription.length > 500 ||
      (socialMedia && !isValidBusinessWebsite(socialMedia))) {
      return { error: "Enter a store name, a description of no more than 500 characters, and a valid social media URL if provided." };
    }
    patch = {
      store_name: storeName,
      store_description: storeDescription,
      store_social_media: socialMedia || null,
    };
    nextStep = 2;
  } else if (sellerType === "individual" && step === "pickup") {
    const storeCategory = readText(formData, "storeCategory");
    const storeAddress = readText(formData, "storeAddress").trim();
    const opening = readText(formData, "storeOpeningTime");
    const closing = readText(formData, "storeClosingTime");
    if (!vendorProductCategories.some(({ category }) => category === storeCategory) ||
      !storeAddress || storeAddress.length > 300 ||
      (opening && !/^([01]\d|2[0-3]):[0-5]\d$/.test(opening)) ||
      (closing && !/^([01]\d|2[0-3]):[0-5]\d$/.test(closing)) ||
      Boolean(opening) !== Boolean(closing)) {
      return { error: "Enter a valid store category and pickup address. Provide both opening and closing times, or leave both blank." };
    }
    patch = {
      store_category: storeCategory,
      store_address: storeAddress,
      store_opening_time: opening || null,
      store_closing_time: closing || null,
    };
    nextStep = 3;
  } else if (sellerType === "business" && step === "business") {
    const businessName = readText(formData, "businessName").trim();
    const registrationNumber = readText(formData, "registrationNumber").trim();
    const businessType = readText(formData, "businessType");
    const businessCategory = readText(formData, "businessCategory");
    const businessDescription = readText(formData, "businessDescription").trim();
    const yearsInBusiness = readText(formData, "yearsInBusiness");
    const businessProductType = readText(formData, "businessProductType");
    if (!businessName || businessName.length > 200 ||
      !registrationNumber || registrationNumber.length > 100 ||
      !vendorBusinessTypes.some((type) => type === businessType) ||
      !vendorProductCategories.some(({ category }) => category === businessCategory) ||
      !businessDescription || businessDescription.length > 500 ||
      !["less_than_1", "1_to_2", "3_to_5", "6_to_10", "more_than_10"].includes(yearsInBusiness) ||
      (businessProductType && !isVendorProductType(businessCategory, businessProductType))) {
      return { error: "Complete the required business details and choose a valid business category and product type." };
    }
    patch = {
      business_name: businessName,
      registration_number: registrationNumber,
      business_type: businessType,
      business_category: businessCategory,
      business_product_type: businessProductType || null,
      business_description: businessDescription,
      years_in_business: yearsInBusiness,
      owner_full_name: profile.legal_full_name,
      owner_email: profile.contact_email,
      owner_date_of_birth: profile.date_of_birth,
      owner_gender: profile.gender,
      owner_phone: profile.contact_phone,
    };
    nextStep = 2;
  } else if (sellerType === "business" && step === "business-contact") {
    const businessAddress = readText(formData, "businessAddress").trim();
    const businessContactName = readText(formData, "businessContactName").trim();
    const businessContactEmail = readEmailField(formData, "businessContactEmail");
    const businessContactPhone = readText(formData, "businessContactPhone").trim();
    const businessPhone = readText(formData, "businessPhone").trim();
    const businessAlternativePhone = readText(formData, "businessAlternativePhone").trim();
    const businessWebsite = readText(formData, "businessWebsite").trim();
    const preferredContactMethod = readText(formData, "preferredContactMethod");
    const businessCity = readText(formData, "businessCity").trim();
    const businessState = readText(formData, "businessState").trim();
    const businessCountry = readText(formData, "businessCountry").trim();
    const businessPostalCode = readText(formData, "businessPostalCode").trim();
    if (!businessAddress || businessAddress.length > 300 ||
      !businessContactName || businessContactName.length > 200 ||
      !isValidEmail(businessContactEmail) || !/^\d{11}$/.test(businessContactPhone) ||
      !businessPhone || !/^\d{11}$/.test(businessPhone) ||
      (businessAlternativePhone && !/^\d{11}$/.test(businessAlternativePhone)) ||
      (businessWebsite && !isValidBusinessWebsite(businessWebsite)) ||
      !["phone", "email", "whatsapp"].includes(preferredContactMethod) ||
      !businessCity || businessCity.length > 100 || !businessState || businessState.length > 100 ||
      !businessCountry || businessCountry.length > 100 || businessPostalCode.length > 30) {
      return { error: "Enter valid business contact and address details." };
    }
    patch = {
      business_address: businessAddress,
      business_contact_name: businessContactName,
      business_contact_email: businessContactEmail,
      business_contact_phone: businessContactPhone,
      business_phone: businessPhone,
      business_alternative_phone: businessAlternativePhone || null,
      business_email: businessContactEmail,
      business_website: businessWebsite || null,
      preferred_contact_method: preferredContactMethod,
      business_city: businessCity,
      business_state: businessState,
      business_country: businessCountry,
      business_postal_code: businessPostalCode || null,
    };
    nextStep = 3;
  } else if (sellerType === "business" && step === "business-documents") {
    const document = formData.get("businessDocument");
    if (document instanceof File && document.size > 0) {
      if (document.size > vendorDocumentMaxBytes) {
        return { error: "Upload the business registration document (PDF, PNG, or JPEG, up to 4 MB)." };
      }
      const extension = await getVendorDocumentExtension(document);
      if (!extension) return { error: "Business documents must be a valid PDF, PNG, or JPEG up to 4 MB." };
      const path = `${user.id}/business-registration.${extension}`;
      const { error: uploadError } = await admin.storage
        .from(vendorDocumentBucket)
        .upload(path, document, { contentType: document.type, upsert: true });
      if (uploadError) return { error: `Could not upload the business registration document: ${uploadError.message}` };
      patch = { business_registration_document_path: path };
    } else if (!profile.business_registration_document_path) {
      return { error: "Upload the business registration document (PDF, PNG, or JPEG, up to 4 MB)." };
    }
    nextStep = 4;
  } else if (step === "payout") {
    const payoutDetailsResult = parseVendorPayoutDetails(formData, { requireAccountName: false });
    if ("error" in payoutDetailsResult) return { error: payoutDetailsResult.error };
    const payout = payoutDetailsResult.details;
    if (payout.accountType !== "personal") {
      return { error: "Choose a personal account for vendor payouts." };
    }
    try {
      const account = await resolvePaystackAccount(payout.accountNumber, payout.bankCode);
      const { error: payoutError } = await admin.from("vendor_payout_details").upsert({
        vendor_id: user.id,
        bank_name: payout.bankName,
        bank_code: payout.bankCode,
        account_number: payout.accountNumber,
        account_name: account.accountName,
        account_type: payout.accountType,
      }, { onConflict: "vendor_id" });
      if (payoutError) return { error: "Could not save your verified payout details. Please try again." };
    } catch (error) {
      if (!(error instanceof PaystackApiError)) throw error;
      if (error.configurationError) {
        console.error("Paystack account verification is not configured");
        return { error: "Paystack account verification is not configured. Please contact support." };
      }
      if (error.statusCode === 429) {
        return { error: "Paystack test mode has reached its daily bank lookup limit. Wait until the limit resets or configure a live Paystack key." };
      }
      if (error.definitive) return { error: "We could not verify this bank account. Check the bank and account number." };
      return { error: "Account verification is temporarily unavailable. Please try again." };
    }
    nextStep = sellerType === "business" ? 5 : 4;
  } else if (step === "submit") {
    const { data: payout, error: payoutError } = await admin
      .from("vendor_payout_details")
      .select("vendor_id")
      .eq("vendor_id", user.id)
      .maybeSingle();
    if (payoutError) throw payoutError;
    if (!payout) return { error: "Complete the Paystack bank lookup before submitting your application." };
    if (sellerType === "individual") {
      if (!profile.store_name || !profile.store_description || !profile.store_category || !profile.store_address) {
        return { error: "Complete your store information and pickup address before submitting." };
      }
    } else if (!profile.business_name || !profile.registration_number || !profile.business_type ||
      !profile.business_category || !profile.business_description || !profile.years_in_business ||
      !profile.business_address || !profile.business_city || !profile.business_state ||
      !profile.business_country || !profile.business_contact_name || !profile.business_contact_email ||
      !profile.business_contact_phone || !profile.business_phone || !profile.preferred_contact_method ||
      !profile.business_registration_document_path) {
      return { error: "Complete all business details and upload the registration document before submitting." };
    }
    const { error: submitError } = await admin
      .from("vendor_profiles")
      .update({
        onboarding_status: "submitted",
        verification_status: "pending",
        review_note: null,
      })
      .eq("user_id", user.id);
    if (submitError) return { error: "We couldn't submit your vendor application. Please try again." };
    revalidatePath("/vendor/dashboard");
    redirect("/vendor/dashboard");
  } else {
    return { error: "That onboarding step is unavailable. Reload the page and try again." };
  }

  if (patch) {
    const { error: updateError } = await admin
      .from("vendor_profiles")
      .update(patch)
      .eq("user_id", user.id);
    if (updateError) return { error: "We couldn't save this step. Please try again." };
  }
  revalidatePath("/vendor/onboarding");
  return { message: "Progress saved.", nextStep };
}

export async function verifyEmailSignupOtpAction(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const tokenValue = formData.get("token");
  const token = typeof tokenValue === "string" ? tokenValue.trim() : "";
  if (!/^\d{6}$/.test(token)) {
    return { error: "Enter the 6-digit code from your email." };
  }

  const pendingVerification = await readPendingEmailVerification();
  if (!pendingVerification) {
    return { error: "This verification request has expired. Please sign up again." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.verifyOtp({
    email: pendingVerification.email,
    token,
    type: pendingVerification.otpType,
  });

  if (error) {
    return { error: "That code is invalid or expired. Check it and try again." };
  }
  if (!data.user) {
    return { error: "We couldn't verify your account. Please request a new code." };
  }

  const isBuyer = data.user.user_metadata.account_role === "buyer";
  const isArtisan = data.user.user_metadata.account_role === "provide_service";
  if (isBuyer || isArtisan || data.user.user_metadata.account_role === "seller") {
    const { error: metadataError } = await supabase.auth.updateUser({
      data: {
        ...data.user.user_metadata,
        account_verified: true,
        email_verified: true,
      },
    });
    if (metadataError) {
      return { error: "Your email was verified, but we couldn't update your account. Please sign in to try again." };
    }
  }

  await clearPendingEmailVerification();
  if (isBuyer) {
    await clearPendingBuyerPhoneVerification();
    redirect("/signup/success");
  }
  if (
    data.user.user_metadata.account_role === "seller" &&
    ["business", "individual"].includes(data.user.user_metadata.seller_type)
  ) {
    redirect("/signup/vendor-password");
  }
  if (isArtisan) {
    redirect("/signup/artisan-profile");
  }
  redirect("/dashboard");
}

export async function updateArtisanProfileAction(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const category = readText(formData, "category");
  const skills = readText(formData, "skills");
  const location = readText(formData, "location");
  const experience = readText(formData, "experience");
  const workType = readText(formData, "workType");
  const bio = readText(formData, "bio");

  if (!category || !skills || !location || !experience || !workType || bio.length > 500) {
    return { error: "Complete your profile with a category, skills, location, experience, and work type." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error) throw error;
  if (!data.user) return { error: "Sign in again to complete your Artisan profile." };
  if (data.user.user_metadata.account_role !== "provide_service") {
    return { error: "This profile setup is only available to Artisan accounts." };
  }

  const { error: metadataError } = await supabase.auth.updateUser({
    data: {
      ...data.user.user_metadata,
      artisan_profile: {
        category,
        skills: skills.split(",").map((skill) => skill.trim()).filter(Boolean),
        location,
        experience,
        workType,
        bio,
        profileComplete: true,
      },
      artisan_profile_complete: true,
    },
  });
  if (metadataError) {
    return { error: "We couldn't save your profile. Please try again." };
  }

  redirect("/services");
}

export async function completeIndividualVendorPasswordAction(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const password = readPassword(formData);
  const confirmation = formData.get("confirmPassword");

  if (!meetsSignupPasswordRequirements(password)) {
    return { error: passwordRequirementsMessage };
  }
  if (typeof confirmation !== "string" || password !== confirmation) {
    return { error: "Those passwords do not match." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error) {
    return { error: "We couldn't access your account. Please try again." };
  }
  if (
    !data.user ||
    data.user.user_metadata.account_role !== "seller" ||
    !["individual", "business"].includes(data.user.user_metadata.seller_type) ||
    data.user.user_metadata.account_verified !== true ||
    !data.user.email_confirmed_at
  ) {
    return { error: "Verify your email before setting your password." };
  }

  const { error: passwordError } = await supabase.auth.updateUser({ password });
  if (passwordError) {
    return { error: passwordError.message };
  }

  redirect("/vendor/dashboard");
}

export async function resendBuyerPhoneSignupOtpAction(
  _previousState: AuthActionState,
): Promise<AuthActionState> {
  void _previousState;
  const pending = await readPendingBuyerPhoneVerificationCookie();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error) {
    throw error;
  }
  const user = data.user;
  const phone = user?.user_metadata.phone;
  if (
    !user ||
    user.user_metadata.account_role !== "buyer" ||
    !user.email_confirmed_at ||
    user.user_metadata.account_verified === true ||
    typeof phone !== "string" ||
    !/^\+\d{8,15}$/.test(phone) ||
    (pending &&
      (pending.userId !== user.id ||
        pending.phone !== phone))
  ) {
    return {
      error: "This phone verification request has expired. Please sign up again.",
      nextStep: "phone",
    };
  }

  const waitRemaining = pending
    ? buyerPhoneOtpResendDelay - (Date.now() - pending.sentAt)
    : 0;
  if (pending?.pinId && waitRemaining > 0) {
    return {
      error: `Please wait ${Math.ceil(waitRemaining / 1000)} seconds before requesting another code.`,
      nextStep: "phone",
    };
  }

  const result = await sendBuyerPhoneOtp(phone, user.id);
  if ("error" in result) {
    return { error: result.error, nextStep: "phone" };
  }
  return { message: result.message, nextStep: "phone" };
}

export async function startBuyerPhoneSignupOtpAction(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const phoneCountryCode = readText(formData, "phoneCountryCode");
  const phoneNumber = readText(formData, "phone").replace(/\D/g, "");
  if (
    !shopperCountryCodes.some((code) => code === phoneCountryCode) ||
    !/^\d{7,10}$/.test(phoneNumber)
  ) {
    return { error: "Enter a valid phone number.", nextStep: "phone" };
  }

  const phone = `${phoneCountryCode}${phoneNumber}`;
  const pending = await readPendingBuyerPhoneVerificationCookie();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error) {
    throw error;
  }
  const user = data.user;
  if (
    !user ||
    user.user_metadata.account_role !== "buyer" ||
    !user.email_confirmed_at ||
    user.user_metadata.account_verified === true
  ) {
    return {
      error: "This phone verification request has expired. Please sign up again.",
      nextStep: "phone",
    };
  }
  if (pending?.pinId && pending.userId !== user.id) {
    return {
      error: "This phone verification request has expired. Please sign up again.",
      nextStep: "phone",
    };
  }
  if (pending?.pinId && pending.phone !== phone) {
    return {
      error: "A code has already been sent to this account's phone. Verify it before changing the number.",
      nextStep: "phone",
    };
  }
  const waitRemaining = pending
    ? buyerPhoneOtpResendDelay - (Date.now() - pending.sentAt)
    : 0;
  if (pending?.pinId && waitRemaining > 0) {
    const remaining = Math.max(
      1,
      Math.ceil(waitRemaining / 1000),
    );
    return {
      error: `Please wait ${remaining} seconds before requesting another code.`,
      nextStep: "phone",
    };
  }

  const { error: metadataError } = await supabase.auth.updateUser({
    data: {
      ...user.user_metadata,
      phone,
      phone_country_code: phoneCountryCode,
      phone_verified: false,
      account_verified: false,
    },
  });
  if (metadataError) {
    return {
      error: "We couldn't save your phone number. Please try again.",
      nextStep: "phone",
    };
  }

  const result = await sendBuyerPhoneOtp(phone, user.id);
  if ("error" in result) {
    return { error: result.error, nextStep: "phone" };
  }
  return { message: result.message, nextStep: "phone" };
}

export async function verifyBuyerPhoneSignupOtpAction(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const tokenValue = formData.get("token");
  const token = typeof tokenValue === "string" ? tokenValue.trim() : "";
  if (!/^\d{6}$/.test(token)) {
    return { error: "Enter the 6-digit code sent to your phone.", nextStep: "phone" };
  }

  const pending = await readPendingBuyerPhoneVerificationCookie();
  if (!pending?.pinId) {
    return {
      error: "Request a new phone verification code before continuing.",
      nextStep: "phone",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error) {
    throw error;
  }
  if (
    !data.user ||
    pending.userId !== data.user.id ||
    data.user.user_metadata.account_role !== "buyer" ||
    !data.user.email_confirmed_at ||
    data.user.user_metadata.phone !== pending.phone
  ) {
    return {
      error: "This phone verification request has expired. Please sign up again.",
      nextStep: "phone",
    };
  }

  const result = await checkSignupPhoneOtp(
    pending.provider ?? "termii",
    pending.phone,
    pending.pinId,
    token,
  );
  if ("error" in result) {
    return { error: result.error, nextStep: "phone" };
  }

  const { error: updateError } = await supabase.auth.updateUser({
    data: {
      ...data.user.user_metadata,
      account_verified: true,
      email_verified: true,
      phone_verified: true,
    },
  });
  if (updateError) {
    return {
      error: "Your phone is verified, but we couldn't finish setting up your account. Please try again.",
      nextStep: "phone",
    };
  }

  await clearPendingBuyerPhoneVerification();
  await clearPendingEmailVerification();
  redirect("/signup/success");
}

export async function resendEmailSignupOtpAction(
  _previousState: AuthActionState,
): Promise<AuthActionState> {
  void _previousState;
  const pendingVerification = await readPendingEmailVerification();
  if (!pendingVerification) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getUser();
    if (error && !isAuthSessionMissingError(error)) {
      return { error: "We couldn't access your account. Please try again." };
    }
    if (!data.user || data.user.user_metadata.account_role !== "buyer" ||
        data.user.user_metadata.account_verified !== false || !data.user.email) {
      return { error: "This verification request has expired. Please sign in to request a new code." };
    }
    const { error: sendError } = await supabase.auth.signInWithOtp({
      email: data.user.email,
      options: { shouldCreateUser: false },
    });
    if (sendError) return { error: sendError.message };
    await setPendingEmailVerification(data.user.email, "email", true);
    return { message: "A new verification code has been sent to your email." };
  }

  const supabase = await createClient();
  const result =
    pendingVerification.otpType === "signup"
      ? await supabase.auth.resend({
          type: "signup",
          email: pendingVerification.email,
        })
      : await supabase.auth.signInWithOtp({
          email: pendingVerification.email,
          options: { shouldCreateUser: false },
        });

  if (result.error) {
    return { error: result.error.message };
  }
  return { message: "A new verification code has been sent." };
}

export async function startSocialSignUpAction(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const provider = formData.get("provider");
  if (provider !== "google" && provider !== "apple") {
    return { error: "Choose a valid sign-up provider." };
  }

  const callbackUrl = new URL("/auth/callback", getSiteUrl());
  callbackUrl.searchParams.set("signup", "buyer");
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo: callbackUrl.toString() },
  });

  if (error) {
    return { error: error.message };
  }
  if (!data.url) {
    return { error: "Unable to start social sign-up. Please try again." };
  }

  redirect(data.url);
}

export async function startSocialSignInAction(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const provider = formData.get("provider");
  if (provider !== "google" && provider !== "apple") {
    return { error: "Choose a valid sign-in provider." };
  }

  await setSignInPersistence(formData);
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo: new URL("/auth/callback", getSiteUrl()).toString() },
  });
  if (error) {
    return { error: error.message };
  }
  if (!data.url) {
    return { error: "Unable to start social sign-in. Please try again." };
  }

  redirect(data.url);
}

export async function requestPasswordResetAction(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const email = readEmail(formData);

  if (!isValidEmail(email)) {
    return { error: "Enter a valid email address." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: new URL(
      "/auth/callback?next=/update-password",
      getSiteUrl(),
    ).toString(),
  });

  if (error) {
    return { error: error.message };
  }

  return {
    message: "If an account exists for that address, a password reset link is on its way.",
  };
}

export async function updatePasswordAction(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const password = readPassword(formData);
  const confirmation = formData.get("confirmPassword");

  if (!isValidResetPassword(password)) {
    return { error: "Use at least 8 characters, including a letter and a number." };
  }
  if (typeof confirmation !== "string" || password !== confirmation) {
    return { error: "Those passwords do not match." };
  }

  const supabase = await createClient();
  const { data, error: userError } = await supabase.auth.getUser();

  if (userError) {
    return { error: userError.message };
  }
  if (!data.user) {
    return { error: "This password reset link has expired. Request a new one to continue." };
  }

  const { error } = await supabase.auth.updateUser({ password });

  if (error) {
    return { error: error.message };
  }

  redirect("/dashboard");
}

export async function signOutAction() {
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut();

  if (error) {
    throw error;
  }

  (await cookies()).delete(sessionOnlyCookie);
  redirect("/login");
}
