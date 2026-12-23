"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export type UsernameState = { error?: string; done?: string };
export type CustomerProfileState = { error?: string; done?: string };

const reservedUsernames = new Set([
  "admin",
  "administrator",
  "api",
  "help",
  "null",
  "official",
  "root",
  "spacimore",
  "support",
  "system",
]);

export async function updateCustomerProfileAction(
  _previousState: CustomerProfileState,
  formData: FormData,
): Promise<CustomerProfileState> {
  const firstName = typeof formData.get("firstName") === "string"
    ? String(formData.get("firstName")).trim()
    : "";
  const middleName = typeof formData.get("middleName") === "string"
    ? String(formData.get("middleName")).trim()
    : "";
  const lastName = typeof formData.get("lastName") === "string"
    ? String(formData.get("lastName")).trim()
    : "";

  if (!firstName || !lastName) {
    return { error: "First name and last name are required." };
  }
  if ([firstName, middleName, lastName].some((name) => name.length > 80)) {
    return { error: "Names must be 80 characters or fewer." };
  }

  const supabase = await createClient();
  const { data, error: authError } = await supabase.auth.getUser();
  if (authError) {
    console.error("Unable to authenticate profile update.", authError);
    return { error: "Your session could not be verified. Sign in again and retry." };
  }
  if (!data.user || data.user.user_metadata.account_role !== "buyer") {
    return { error: "Sign in with a shopper account to edit this profile." };
  }

  const fullName = [firstName, middleName, lastName].filter(Boolean).join(" ");
  const { error } = await supabase.auth.updateUser({
    data: {
      ...data.user.user_metadata,
      first_name: firstName,
      middle_name: middleName || null,
      last_name: lastName,
      full_name: fullName,
    },
  });

  if (error) {
    console.error("Unable to save customer profile.", error);
    return { error: "Your profile could not be saved. Please try again." };
  }

  revalidatePath("/dashboard/account");
  revalidatePath("/dashboard/account/settings");
  revalidatePath("/dashboard");
  return { done: "Your personal information has been saved." };
}

export async function updateUsernameAction(
  _previousState: UsernameState,
  formData: FormData,
): Promise<UsernameState> {
  const value = formData.get("username");
  const username = typeof value === "string" ? value.trim().toLowerCase() : "";

  if (!/^[a-z0-9_]{3,24}$/.test(username)) {
    return { error: "Use 3–24 lowercase letters, numbers, or underscores." };
  }
  if (reservedUsernames.has(username)) {
    return { error: "That username cannot be used. Choose another one." };
  }

  const supabase = await createClient();
  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError) {
    console.error("Unable to authenticate username update.", authError);
    return { error: "Your session could not be verified. Sign in again and retry." };
  }
  if (!auth.user || auth.user.app_metadata.role === "admin") {
    return { error: "Sign in with a non-admin account to choose a username." };
  }

  const { data, error } = await supabase
    .from("user_profiles")
    .update({ username })
    .eq("user_id", auth.user.id)
    .select("user_id")
    .maybeSingle();

  if (error?.code === "23505") {
    return { error: "That username is already taken. Try another one." };
  }
  if (error?.code === "23514") {
    return { error: "That username cannot be used. Check the format and try again." };
  }
  if (error) {
    console.error("Unable to save username.", error);
    return { error: "Your username could not be saved. Please try again." };
  }
  if (!data) {
    return { error: "Your profile could not be found. Refresh and try again." };
  }

  revalidatePath("/dashboard/account/settings");
  revalidatePath("/vendor/profile");
  revalidatePath("/signup/artisan-profile");
  return { done: "Your username has been saved." };
}
