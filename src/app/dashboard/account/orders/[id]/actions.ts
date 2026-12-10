"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { dispatchCustomerNotifications } from "@/lib/customer-notifications";
import { getCustomerAccount } from "@/lib/customer-account";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function requestUrl(orderId: string, query: string) {
  return `/dashboard/account/orders/${orderId}?${query}`;
}

export async function submitCustomerOrderRequest(orderId: string, formData: FormData) {
  if (!uuidPattern.test(orderId)) redirect("/dashboard/account/orders");
  const { supabase } = await getCustomerAccount();
  const requestType = formData.get("request_type");
  const reason = formData.get("reason");
  if (
    (requestType !== "cancellation" && requestType !== "return")
    || typeof reason !== "string"
    || !reason.trim()
    || reason.trim().length > 1000
  ) {
    redirect(requestUrl(orderId, "request_error=invalid"));
  }

  const items: { order_item_id: string; quantity: number }[] = [];
  if (requestType === "return") {
    const itemIds = formData.getAll("return_item_id");
    if (!itemIds.length || itemIds.some((itemId) => typeof itemId !== "string" || !uuidPattern.test(itemId))) {
      redirect(requestUrl(orderId, "request_error=select-items"));
    }
    for (const itemId of itemIds) {
      if (typeof itemId !== "string") redirect(requestUrl(orderId, "request_error=invalid"));
      const quantityValue = formData.get(`return_quantity_${itemId}`);
      const quantity = typeof quantityValue === "string" ? Number(quantityValue) : NaN;
      if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 100) {
        redirect(requestUrl(orderId, "request_error=invalid"));
      }
      items.push({ order_item_id: itemId, quantity });
    }
    if (new Set(items.map((item) => item.order_item_id)).size !== items.length) {
      redirect(requestUrl(orderId, "request_error=invalid"));
    }
  }

  const { error } = await supabase.rpc("customer_create_order_request", {
    p_order_id: orderId,
    p_request_type: requestType,
    p_reason: reason.trim(),
    p_items: items,
  });
  if (error) {
    console.error("Unable to submit the customer order request.", error);
    const query = error.code === "42501"
      ? "request_error=forbidden"
      : error.code === "P0002"
        ? "request_error=order-unavailable"
        : error.code === "22023"
          ? "request_error=not-eligible"
          : "request_error=save-failed";
    redirect(requestUrl(orderId, query));
  }

  revalidatePath(`/dashboard/account/orders/${orderId}`);
  revalidatePath("/dashboard/account/orders");
  let notificationStatus = "sent";
  try {
    const result = await dispatchCustomerNotifications();
    if (result.failed) notificationStatus = "pending";
  } catch (error) {
    console.error("Order request was saved, but its email notification could not be dispatched.", error);
    notificationStatus = "pending";
  }
  redirect(requestUrl(
    orderId,
    notificationStatus === "sent" ? "request=submitted" : "request=submitted&notification=pending",
  ));
}
