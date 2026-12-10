"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function getAuthenticatedUser() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error) throw error;
  if (!data.user) throw new Error("Sign in to manage notifications.");
  return { supabase, user: data.user };
}

export async function openNotification(formData: FormData) {
  const notificationId = formData.get("notificationId");
  if (typeof notificationId !== "string" || !uuidPattern.test(notificationId)) {
    throw new Error("This notification could not be identified.");
  }

  const { supabase, user } = await getAuthenticatedUser();
  const { data: notification, error: readError } = await supabase
    .from("notifications")
    .select("href")
    .eq("id", notificationId)
    .eq("recipient_id", user.id)
    .maybeSingle();
  if (readError) throw readError;
  if (!notification) throw new Error("This notification is no longer available.");
  if (!notification.href.startsWith("/") || notification.href.startsWith("//")) {
    throw new Error("This notification has an invalid destination.");
  }

  const { error: updateError } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", notificationId)
    .eq("recipient_id", user.id)
    .is("read_at", null);
  if (updateError) throw updateError;

  revalidatePath("/dashboard/account/notifications");
  revalidatePath("/vendor/notifications");
  redirect(notification.href);
}

export async function markAllNotificationsRead() {
  const { supabase, user } = await getAuthenticatedUser();
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("recipient_id", user.id)
    .is("read_at", null);
  if (error) throw error;

  revalidatePath("/dashboard/account/notifications");
  revalidatePath("/vendor/notifications");
}
