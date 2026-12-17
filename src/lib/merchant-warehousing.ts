import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { getVendorWorkspace } from "@/lib/vendor-workspace";
import { createClient } from "@/lib/supabase/server";
import { hasMerchantSubscriptionAccess, isMerchantPlanKey, type MerchantPlanKey } from "@/lib/merchant-plans";

export type MerchantWarehousingOverview = {
  tier: MerchantPlanKey | null;
  storedInventory: number;
  pendingInboundShipments: number;
  ordersAwaitingFulfilment: number;
  ordersInFulfilment: number;
  completedFulfilment: number;
  outstandingOperationalChargesKobo: number;
};

export const getMerchantWarehousingAccess = cache(async function getMerchantWarehousingAccess(
  requiredTier?: MerchantPlanKey | "fullOrPremium",
) {
  const vendor = await getVendorWorkspace();
  const supabase = await createClient();
  const { data: subscription, error } = await supabase
    .from("merchant_subscriptions")
    .select("plan_key, status, approval_status, last_payment_at")
    .eq("vendor_id", vendor.userId)
    .eq("status", "active")
    .maybeSingle();
  if (error) throw error;
  if (
    !subscription ||
    !isMerchantPlanKey(subscription.plan_key) ||
    !hasMerchantSubscriptionAccess(
      subscription.status,
      subscription.approval_status,
      subscription.last_payment_at,
    )
  ) redirect("/vendor/merchant-studio/subscription");
  if (requiredTier === "fullOrPremium" && !["full", "premium"].includes(subscription.plan_key)) {
    redirect("/vendor/merchant-studio/subscription");
  }
  if (requiredTier && requiredTier !== "fullOrPremium" && subscription.plan_key !== requiredTier) {
    redirect("/vendor/merchant-studio/subscription");
  }
  return { vendor, supabase, tier: subscription.plan_key };
});

export async function getMerchantWarehousingOverview(): Promise<MerchantWarehousingOverview> {
  const { supabase, tier: activeTier } = await getMerchantWarehousingAccess();
  const { data, error } = await supabase.rpc("merchant_get_warehousing_overview");
  if (error) {
    if (error.code === "PGRST202" || error.code === "42P01") {
      return {
        tier: activeTier,
        storedInventory: 0,
        pendingInboundShipments: 0,
        ordersAwaitingFulfilment: 0,
        ordersInFulfilment: 0,
        completedFulfilment: 0,
        outstandingOperationalChargesKobo: 0,
      };
    }
    throw error;
  }
  if (typeof data !== "object" || data === null) throw new Error("Warehouse overview is unavailable.");
  const row = data as Record<string, unknown>;
  const resolvedTier = isMerchantPlanKey(row.tier) ? row.tier : activeTier;
  return {
    tier: resolvedTier,
    storedInventory: Number(row.stored_inventory) || 0,
    pendingInboundShipments: Number(row.pending_inbound_shipments) || 0,
    ordersAwaitingFulfilment: Number(row.orders_awaiting_fulfilment) || 0,
    ordersInFulfilment: Number(row.orders_in_fulfilment) || 0,
    completedFulfilment: Number(row.completed_fulfilment) || 0,
    outstandingOperationalChargesKobo: Number(row.outstanding_operational_charges_kobo) || 0,
  };
}

export async function getMerchantInventory() {
  const { vendor, supabase } = await getMerchantWarehousingAccess();
  const [{ data: inventory, error: inventoryError }, { data: hubs, error: hubsError }] = await Promise.all([
    supabase
      .from("merchant_warehouse_inventory")
      .select("id, sku, barcode, quantity, reserved_quantity, hub_id, updated_at")
      .eq("vendor_id", vendor.userId)
      .order("updated_at", { ascending: false }),
    supabase
      .from("warehouse_hubs")
      .select("id, code, name")
      .eq("is_active", true),
  ]);
  if (inventoryError) throw inventoryError;
  if (hubsError) throw hubsError;
  return { inventory: inventory ?? [], hubs: hubs ?? [] };
}
