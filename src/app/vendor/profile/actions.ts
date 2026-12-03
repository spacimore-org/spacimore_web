"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export type VendorProfileState = { error?: string; done?: string };

function readText(formData: FormData, key: string, maxLength: number) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function optionalText(value: string) {
  return value || null;
}

export async function updateVendorProfileAction(
  _previousState: VendorProfileState,
  formData: FormData,
): Promise<VendorProfileState> {
  const supabase = await createClient();
  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError) {
    console.error("Unable to authenticate vendor profile update.", authError);
    return { error: "Your session could not be verified. Sign in again and retry." };
  }
  if (!auth.user || auth.user.user_metadata.account_role !== "seller") {
    return { error: "Sign in as a vendor to update your profile." };
  }

  const { data: profile, error: profileError } = await supabase
    .from("vendor_profiles")
    .select("seller_type")
    .eq("user_id", auth.user.id)
    .maybeSingle();
  if (profileError) {
    console.error("Unable to load vendor profile for update.", profileError);
    return { error: "Your vendor profile could not be loaded. Please try again." };
  }
  if (!profile || !["individual", "business"].includes(profile.seller_type)) {
    return { error: "Your vendor profile could not be found." };
  }

  const contactEmail = readText(formData, "contact_email", 254);
  const contactPhone = readText(formData, "contact_phone", 24);
  const storeName = readText(formData, "store_name", 100);
  const storeDescription = readText(formData, "store_description", 1000);
  const storeSocialMedia = readText(formData, "store_social_media", 300);
  const storeCategory = readText(formData, "store_category", 100);
  const storeAddress = readText(formData, "store_address", 300);
  const openingTime = readText(formData, "store_opening_time", 8);
  const closingTime = readText(formData, "store_closing_time", 8);

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
    return { error: "Enter a valid contact email address." };
  }
  if (!/^\+?[0-9\s()-]{7,24}$/.test(contactPhone)) {
    return { error: "Enter a valid contact phone number." };
  }
  if (storeName && storeName.length < 2) {
    return { error: "Store name must be at least 2 characters." };
  }
  if (storeSocialMedia && !/^https?:\/\/\S+$/i.test(storeSocialMedia)) {
    return { error: "Enter a complete http or https link for social media." };
  }
  if ([openingTime, closingTime].some((time) => time && !/^\d{2}:\d{2}(:\d{2})?$/.test(time))) {
    return { error: "Choose valid store opening and closing times." };
  }

  const updates: Record<string, string | null> = {
    contact_email: contactEmail,
    contact_phone: contactPhone,
    store_name: optionalText(storeName),
    store_description: optionalText(storeDescription),
    store_social_media: optionalText(storeSocialMedia),
    store_category: optionalText(storeCategory),
    store_address: optionalText(storeAddress),
    store_opening_time: optionalText(openingTime),
    store_closing_time: optionalText(closingTime),
  };

  if (profile.seller_type === "business") {
    const businessDescription = readText(formData, "business_description", 1500);
    const businessPhone = readText(formData, "business_phone", 24);
    const businessAlternativePhone = readText(formData, "business_alternative_phone", 24);
    const businessEmail = readText(formData, "business_email", 254);
    const businessWebsite = readText(formData, "business_website", 300);
    const preferredContactMethod = readText(formData, "preferred_contact_method", 30);
    const businessContactName = readText(formData, "business_contact_name", 120);
    const businessContactEmail = readText(formData, "business_contact_email", 254);
    const businessContactPhone = readText(formData, "business_contact_phone", 24);

    if (!businessContactName || !businessContactEmail || !businessContactPhone) {
      return { error: "Business contact name, email and phone are required." };
    }
    if (businessEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(businessEmail)) {
      return { error: "Enter a valid business email address." };
    }
    if (businessContactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(businessContactEmail)) {
      return { error: "Enter a valid business contact email address." };
    }
    if ([businessPhone, businessAlternativePhone, businessContactPhone].some(
      (phone) => phone && !/^\+?[0-9\s()-]{7,24}$/.test(phone),
    )) {
      return { error: "Enter valid business phone numbers." };
    }
    if (businessWebsite && !/^https?:\/\/\S+$/i.test(businessWebsite)) {
      return { error: "Enter a complete http or https website link." };
    }
    if (!["email", "phone", "whatsapp", ""].includes(preferredContactMethod)) {
      return { error: "Choose a valid preferred contact method." };
    }

    Object.assign(updates, {
      business_description: optionalText(businessDescription),
      business_phone: optionalText(businessPhone),
      business_alternative_phone: optionalText(businessAlternativePhone),
      business_email: optionalText(businessEmail),
      business_website: optionalText(businessWebsite),
      preferred_contact_method: optionalText(preferredContactMethod),
      business_contact_name: optionalText(businessContactName),
      business_contact_email: optionalText(businessContactEmail),
      business_contact_phone: optionalText(businessContactPhone),
    });
  }

  const { data: updated, error: updateError } = await supabase
    .from("vendor_profiles")
    .update(updates)
    .eq("user_id", auth.user.id)
    .select("user_id")
    .maybeSingle();

  if (updateError) {
    console.error("Unable to save vendor profile changes.", updateError);
    return { error: "Your profile changes could not be saved. Please try again." };
  }
  if (!updated) return { error: "Your profile was not updated. Refresh and try again." };

  revalidatePath("/vendor/profile");
  revalidatePath("/vendor/dashboard");
  return { done: "Your profile has been updated." };
}
