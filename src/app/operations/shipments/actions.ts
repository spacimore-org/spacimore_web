"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { dispatchCustomerNotifications } from "@/lib/customer-notifications";
import { requireOperationsPermission } from "@/lib/operations-access";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const shipmentStatuses = new Set([
  "awaiting_vendor",
  "ready_for_pickup",
  "assigned",
  "picked_up",
  "in_transit",
  "delivered",
  "delivery_failed",
  "returned",
]);

type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readString(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function parsePlanVendors(value: unknown) {
  if (!isRecord(value) || !Array.isArray(value.vendors)) {
    throw new Error("The shipment plan could not be read.");
  }
  const vendors = value.vendors.map((vendor) => {
    if (!isRecord(vendor) || typeof vendor.vendor_id !== "string" || !uuidPattern.test(vendor.vendor_id)) {
      throw new Error("The shipment plan contains an invalid vendor.");
    }
    return vendor.vendor_id;
  });
  if (!vendors.length) throw new Error("This order has no vendor items to ship.");
  return vendors;
}

function parseActivePartnerIds(value: unknown) {
  if (!isRecord(value) || !Array.isArray(value.delivery_partners)) {
    throw new Error("Delivery partners could not be read.");
  }
  return new Set(value.delivery_partners.flatMap((partner) => (
    isRecord(partner) && typeof partner.id === "string" && uuidPattern.test(partner.id) ? [partner.id] : []
  )));
}

function parseFeeKobo(value: string) {
  if (!/^\d{1,10}(?:\.\d{1,2})?$/.test(value)) throw new Error("Enter a valid delivery cost in naira.");
  const feeKobo = Math.round(Number(value) * 100);
  if (!Number.isSafeInteger(feeKobo)) throw new Error("The delivery cost is outside the supported range.");
  return feeKobo;
}

async function dispatchQueuedCustomerNotifications() {
  try {
    await dispatchCustomerNotifications();
  } catch (error) {
    console.error("Shipment change was saved, but customer email dispatch failed.", error);
  }
}

export async function createOrderShipments(orderId: string, formData: FormData) {
  if (!uuidPattern.test(orderId)) throw new Error("Invalid order.");
  const supabase = await requireOperationsPermission("shipments.manage");
  const { data: rawPlan, error: planError } = await supabase.rpc("admin_get_order_shipment_plan", {
    p_order_id: orderId,
  });
  if (planError) throw planError;

  const plan: unknown = rawPlan;
  if (!isRecord(plan) || !isRecord(plan.order) || plan.order.can_create !== true) {
    throw new Error("This order is not ready for shipment planning.");
  }
  const vendorIds = parsePlanVendors(plan);
  const activePartnerIds = parseActivePartnerIds(plan);
  const deliveryPlans = vendorIds.map((vendorId) => {
    const method = readString(formData, `delivery_method_${vendorId}`);
    if (!["vendor", "spacimore", "third_party"].includes(method)) {
      throw new Error("Choose a valid delivery method for each seller.");
    }

    const feeKobo = parseFeeKobo(readString(formData, `delivery_fee_naira_${vendorId}`) || "0");
    const partnerId = readString(formData, `delivery_partner_id_${vendorId}`);
    if (method === "third_party" && (!uuidPattern.test(partnerId) || !activePartnerIds.has(partnerId))) {
      throw new Error("Choose an active delivery partner for third-party delivery.");
    }

    return {
      vendor_id: vendorId,
      delivery_method: method,
      delivery_fee_kobo: feeKobo,
      delivery_partner_id: method === "third_party" ? partnerId : null,
    };
  });

  const { error } = await supabase.rpc("admin_create_shipments_for_order", {
    p_order_id: orderId,
    p_delivery_plans: deliveryPlans,
  });
  if (error) throw error;

  await dispatchQueuedCustomerNotifications();
  revalidatePath("/operations/shipments");
  revalidatePath(`/operations/shipments/orders/${orderId}`);
  revalidatePath("/dashboard/account/orders/[id]", "page");
  redirect("/operations/shipments");
}

export async function updateShipmentStatus(shipmentId: string, formData: FormData) {
  if (!uuidPattern.test(shipmentId)) throw new Error("Invalid shipment.");
  const status = readString(formData, "status");
  const description = readString(formData, "description");
  if (!shipmentStatuses.has(status)) throw new Error("Choose a valid shipment status.");
  if (description.length > 500) throw new Error("The operations note cannot exceed 500 characters.");

  const supabase = await requireOperationsPermission("shipments.manage");
  const { error } = await supabase.rpc("admin_update_shipment_status", {
    p_shipment_id: shipmentId,
    p_next_status: status,
    p_description: description || null,
  });
  if (error) throw error;

  await dispatchQueuedCustomerNotifications();
  revalidatePath("/operations/shipments");
  revalidatePath(`/operations/shipments/${shipmentId}`);
  revalidatePath("/dashboard/account/orders/[id]", "page");
}

export async function updateShipmentTracking(shipmentId: string, formData: FormData) {
  if (!uuidPattern.test(shipmentId)) throw new Error("Invalid shipment.");
  const trackingNumber = readString(formData, "carrier_tracking_number");
  const trackingUrl = readString(formData, "tracking_url");
  if (trackingNumber.length > 120 || trackingUrl.length > 2048) {
    throw new Error("Tracking details are longer than allowed.");
  }
  if (trackingUrl) {
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(trackingUrl);
    } catch {
      throw new Error("Enter a valid HTTPS tracking link.");
    }
    if (parsedUrl.protocol !== "https:" || !parsedUrl.hostname) {
      throw new Error("Tracking links must use HTTPS and include a valid host.");
    }
  }

  const supabase = await requireOperationsPermission("shipments.manage");
  const { error } = await supabase.rpc("admin_update_shipment_tracking", {
    p_shipment_id: shipmentId,
    p_carrier_tracking_number: trackingNumber || null,
    p_tracking_url: trackingUrl || null,
  });
  if (error) throw error;

  await dispatchQueuedCustomerNotifications();
  revalidatePath(`/operations/shipments/${shipmentId}`);
  revalidatePath("/dashboard/account/orders/[id]", "page");
}

export async function updateShipmentEta(shipmentId: string, formData: FormData) {
  if (!uuidPattern.test(shipmentId)) throw new Error("Invalid shipment.");
  const estimatedDate = readString(formData, "estimated_delivery_date");
  if (estimatedDate) {
    const parsedDate = new Date(`${estimatedDate}T00:00:00.000Z`);
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(estimatedDate) ||
      Number.isNaN(parsedDate.getTime()) ||
      parsedDate.toISOString().slice(0, 10) !== estimatedDate
    ) {
      throw new Error("Enter a valid estimated delivery date.");
    }
  }

  const supabase = await requireOperationsPermission("shipments.manage");
  const { error } = await supabase.rpc("admin_update_shipment_eta", {
    p_shipment_id: shipmentId,
    p_estimated_delivery_date: estimatedDate || null,
  });
  if (error) throw error;

  await dispatchQueuedCustomerNotifications();
  revalidatePath(`/operations/shipments/${shipmentId}`);
  revalidatePath("/dashboard/account/orders/[id]", "page");
}
