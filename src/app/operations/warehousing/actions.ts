"use server";

import { revalidatePath } from "next/cache";
import { requireOperationsPermission } from "@/lib/operations-access";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function text(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function integer(formData: FormData, key: string) {
  const value = text(formData, key);
  if (!/^\d+$/.test(value)) throw new Error("Enter a valid whole number.");
  return Number(value);
}

export async function receiveMerchantInbound(formData: FormData) {
  const inboundId = text(formData, "inboundId");
  const weight = Number(text(formData, "verifiedWeight"));
  if (!uuidPattern.test(inboundId) || !Number.isFinite(weight) || weight < 0 || weight > 100000) {
    throw new Error("Enter a valid inbound shipment and verified weight.");
  }
  const supabase = await requireOperationsPermission("warehousing.manage");
  const { error } = await supabase.rpc("admin_receive_merchant_inbound", {
    p_inbound_id: inboundId,
    p_verified_weight_kg: weight,
  });
  if (error) throw error;
  revalidatePath("/operations/warehousing");
}

export async function updateMerchantInboundItem(formData: FormData) {
  const itemId = text(formData, "itemId");
  if (!uuidPattern.test(itemId)) throw new Error("Enter a valid inbound item ID.");
  const supabase = await requireOperationsPermission("warehousing.manage");
  const { error } = await supabase.rpc("admin_update_merchant_inbound_item", {
    p_item_id: itemId,
    p_received_quantity: integer(formData, "received"),
    p_accepted_quantity: integer(formData, "accepted"),
    p_rejected_quantity: integer(formData, "rejected"),
    p_damaged_quantity: integer(formData, "damaged"),
    p_barcode: text(formData, "barcode") || null,
    p_qc_notes: text(formData, "notes") || null,
  });
  if (error) throw error;
  revalidatePath("/operations/warehousing");
}

export async function allocateMerchantInboundItem(formData: FormData) {
  const itemId = text(formData, "itemId");
  const hubId = text(formData, "hubId");
  if (!uuidPattern.test(itemId) || !uuidPattern.test(hubId)) throw new Error("Enter valid item and hub IDs.");
  const supabase = await requireOperationsPermission("warehousing.manage");
  const { error } = await supabase.rpc("admin_allocate_merchant_inbound_item", {
    p_item_id: itemId,
    p_hub_id: hubId,
  });
  if (error) throw error;
  revalidatePath("/operations/warehousing");
}

export async function updateMerchantFulfilment(formData: FormData) {
  const jobId = text(formData, "jobId");
  const status = text(formData, "status");
  if (!uuidPattern.test(jobId)) throw new Error("Enter a valid fulfilment job ID.");
  const supabase = await requireOperationsPermission("warehousing.manage");
  const { error } = await supabase.rpc("admin_update_merchant_fulfilment_status", {
    p_job_id: jobId,
    p_status: status,
    p_description: text(formData, "description") || null,
  });
  if (error) throw error;
  revalidatePath("/operations/warehousing");
}

export async function receiveMerchantStockTransfer(formData: FormData) {
  const transferId = text(formData, "transferId");
  if (!uuidPattern.test(transferId)) throw new Error("Enter a valid transfer ID.");
  const supabase = await requireOperationsPermission("warehousing.manage");
  const { error } = await supabase.rpc("admin_receive_merchant_stock_transfer", {
    p_transfer_id: transferId,
  });
  if (error) throw error;
  revalidatePath("/operations/warehousing");
}

export async function updateInboundProcessingPricing(formData: FormData) {
  const naira = text(formData, "rateNaira");
  if (!/^\d+(?:\.\d{1,2})?$/.test(naira)) throw new Error("Enter a valid NGN processing rate.");
  const amountKobo = Math.round(Number(naira) * 100);
  if (!Number.isSafeInteger(amountKobo) || amountKobo < 0) throw new Error("Enter a supported processing rate.");
  const supabase = await requireOperationsPermission("warehousing.pricing.manage");
  const { error } = await supabase.rpc("admin_update_merchant_operational_pricing", {
    p_setting_key: "premium_inbound_processing_per_kg_kobo",
    p_amount_kobo: amountKobo,
  });
  if (error) throw error;
  revalidatePath("/operations/warehousing");
  revalidatePath("/vendor/merchant-studio/inbound");
}

export async function confirmMerchantInboundCharge(formData: FormData) {
  const inboundId = text(formData, "inboundId");
  if (!uuidPattern.test(inboundId)) throw new Error("Enter a valid inbound shipment ID.");
  const supabase = await requireOperationsPermission("warehousing.manage");
  const { error } = await supabase.rpc("admin_confirm_merchant_inbound_charge", {
    p_inbound_id: inboundId,
  });
  if (error) throw error;
  revalidatePath("/operations/warehousing");
  revalidatePath("/vendor/merchant-studio");
}

export async function createMerchantStockTransfer(formData: FormData) {
  const vendorId = text(formData, "vendorId");
  const sourceHubId = text(formData, "sourceHubId");
  const destinationHubId = text(formData, "destinationHubId");
  if (![vendorId, sourceHubId, destinationHubId].every((value) => uuidPattern.test(value))) {
    throw new Error("Enter valid merchant and hub IDs.");
  }
  let items: unknown;
  try {
    items = JSON.parse(text(formData, "items"));
  } catch {
    throw new Error("Enter transfer items as valid JSON.");
  }
  const supabase = await requireOperationsPermission("warehousing.manage");
  const { error } = await supabase.rpc("admin_create_merchant_stock_transfer", {
    p_vendor_id: vendorId,
    p_source_hub_id: sourceHubId,
    p_destination_hub_id: destinationHubId,
    p_items: items,
  });
  if (error) throw error;
  revalidatePath("/operations/warehousing");
}
