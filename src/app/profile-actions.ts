"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export type UsernameState = { error?: string; done?: string };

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
