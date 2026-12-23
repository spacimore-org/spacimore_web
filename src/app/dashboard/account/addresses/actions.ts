"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCustomerAccount } from "@/lib/customer-account";

function text(formData: FormData, name: string, maxLength: number) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

export async function saveAddress(formData: FormData) {
  const { supabase, user } = await getCustomerAccount();
  const addressId = text(formData, "address_id", 36);
  const label = text(formData, "label", 40);
  const fullName = text(formData, "full_name", 120);
  const phone = text(formData, "phone", 11);
  const addressLine1 = text(formData, "address_line_1", 160);
  const addressLine2 = text(formData, "address_line_2", 160);
  const city = text(formData, "city", 100);
  const state = text(formData, "state", 100);
  const isDefault = formData.get("is_default") === "on";

  if (
    label.length < 1 ||
    fullName.length < 2 ||
    !/^[0-9]{11}$/.test(phone) ||
    addressLine1.length < 4 ||
    city.length < 1 ||
    state.length < 1
  ) {
    redirect("/dashboard/account/addresses?address_error=invalid");
  }

  const { count, error: countError } = await supabase
    .from("customer_addresses")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id);
  if (countError) throw countError;
  if (!addressId && (count ?? 0) >= 10) redirect("/dashboard/account/addresses?address_error=limit");

  if (isDefault || (count ?? 0) === 0) {
    const { error } = await supabase
      .from("customer_addresses")
      .update({ is_default: false })
      .eq("user_id", user.id)
      .eq("is_default", true);
    if (error) throw error;
  }

  const address = {
    user_id: user.id,
    label,
    full_name: fullName,
    phone,
    address_line_1: addressLine1,
    address_line_2: addressLine2 || null,
    city,
    state,
    country: "Nigeria",
    is_default: isDefault || (count ?? 0) === 0,
  };
  const { error } = addressId
    ? await supabase
        .from("customer_addresses")
        .update(address)
        .eq("user_id", user.id)
        .eq("id", addressId)
    : await supabase.from("customer_addresses").insert(address);
  if (error) throw error;

  revalidatePath("/dashboard/account/addresses");
  redirect("/dashboard/account/addresses");
}

export async function setDefaultAddress(formData: FormData) {
  const { supabase, user } = await getCustomerAccount();
  const addressId = text(formData, "address_id", 36);
  if (!addressId) redirect("/dashboard/account/addresses");

  const { error: resetError } = await supabase
    .from("customer_addresses")
    .update({ is_default: false })
    .eq("user_id", user.id);
  if (resetError) throw resetError;

  const { error } = await supabase
    .from("customer_addresses")
    .update({ is_default: true })
    .eq("user_id", user.id)
    .eq("id", addressId);
  if (error) throw error;

  revalidatePath("/dashboard/account/addresses");
  redirect("/dashboard/account/addresses");
}

export async function deleteAddress(formData: FormData) {
  const { supabase, user } = await getCustomerAccount();
  const addressId = text(formData, "address_id", 36);
  if (!addressId) redirect("/dashboard/account/addresses");

  const { error } = await supabase
    .from("customer_addresses")
    .delete()
    .eq("user_id", user.id)
    .eq("id", addressId);
  if (error) throw error;

  revalidatePath("/dashboard/account/addresses");
  redirect("/dashboard/account/addresses");
}
