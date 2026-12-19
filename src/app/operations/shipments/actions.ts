"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { dispatchCustomerNotifications } from "@/lib/customer-notifications";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireOperationsPermission } from "@/lib/operations-access";
import {
  createShipbubbleLabel,
  fetchShipbubbleRates,
  getShipbubbleCategoryId,
  ShipbubbleApiError,
  ShipbubbleConfigurationError,
  signShipbubbleQuote,
  validateShipbubbleAddress,
  verifyShipbubbleQuote,
} from "@/lib/shipbubble";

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

export type ShipbubbleRateOption = {
  courierId: string;
  courierName: string;
  serviceCode: string;
  feeKobo: number;
  deliveryEta: string | null;
};

export type ShipbubbleRatesState = {
  error?: string;
  quoteToken?: string;
  packageWeightKg?: number;
  rates?: ShipbubbleRateOption[];
};

export type ShipbubbleBookingState = {
  error?: string;
  done?: string;
};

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

function positiveMeasurement(value: string, label: string) {
  if (!/^\d{1,6}(?:\.\d{1,3})?$/.test(value)) {
    throw new Error(`Enter a valid ${label} with at most three decimal places.`);
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 100000) {
    throw new Error(`Enter a valid ${label}.`);
  }
  return parsed;
}

function isValidPickupDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const requested = Date.parse(`${value}T00:00:00.000Z`);
  if (Number.isNaN(requested) || new Date(requested).toISOString().slice(0, 10) !== value) return false;
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const daysAhead = (requested - Date.parse(`${today}T00:00:00.000Z`)) / 86_400_000;
  return daysAhead >= 0 && daysAhead <= 7;
}

function normalizeNigerianPhone(value: string) {
  const digits = value.replace(/\D/g, "");
  if (/^0[0-9]{10}$/.test(digits)) return `+234${digits.slice(1)}`;
  if (/^234[0-9]{10}$/.test(digits)) return `+${digits}`;
  return null;
}

function requiredShipbubbleAddressCode(value: unknown, label: string) {
  if (!isRecord(value) || !isRecord(value.data)) {
    throw new ShipbubbleApiError(`Shipbubble could not verify the ${label} address.`, true);
  }
  const code = Number(value.data.address_code);
  if (!Number.isSafeInteger(code) || code < 1) {
    throw new ShipbubbleApiError(`Shipbubble returned an invalid ${label} address code.`, true);
  }
  return code;
}

function shipmentAddressText(value: JsonRecord) {
  return [
    value.address_line_1,
    value.address_line_2,
    value.city,
    value.state,
    value.country ?? "Nigeria",
  ].filter((part): part is string => typeof part === "string" && Boolean(part.trim())).join(", ");
}

async function getShipbubbleShipmentData(shipmentId: string) {
  const supabase = await requireOperationsPermission("shipments.manage");
  const { data: canReadAddress, error: permissionError } = await supabase.rpc("admin_has_permission", {
    p_permission: "shipments.address.read",
  });
  if (permissionError) throw permissionError;
  if (canReadAddress !== true) throw new Error("You need shipment address access to book a courier.");

  const { data: protectedShipment, error: shipmentReadError } = await supabase.rpc("admin_get_shipment", {
    p_shipment_id: shipmentId,
  });
  if (shipmentReadError) throw shipmentReadError;
  if (!isRecord(protectedShipment) || !isRecord(protectedShipment.delivery_address)) {
    throw new Error("Shipment address details are unavailable.");
  }
  const vendorId = protectedShipment.vendor_id;
  const orderId = protectedShipment.order_id;
  if (typeof vendorId !== "string" || typeof orderId !== "string") {
    throw new Error("Shipment vendor or order details are unavailable.");
  }

  const admin = createAdminClient();
  const [
    { data: shipment, error: shipmentError },
    { data: vendor, error: vendorError },
    { data: order, error: orderError },
    { data: shipmentItems, error: itemsError },
  ] = await Promise.all([
    admin.from("shipments")
      .select("id,order_id,vendor_id,status,delivery_address,pickup_address,shipbubble_booking_state,shipbubble_order_id")
      .eq("id", shipmentId)
      .maybeSingle(),
    admin.from("vendor_profiles")
      .select("legal_full_name,contact_email,contact_phone,business_address,business_contact_name,business_contact_email,business_contact_phone")
      .eq("user_id", vendorId)
      .maybeSingle(),
    admin.from("orders")
      .select("buyer_id,payment_status")
      .eq("id", orderId)
      .maybeSingle(),
    admin.from("shipment_items")
      .select("quantity,order_items(product_name,unit_price_kobo,unit_weight_kg,unit_length_cm,unit_width_cm,unit_height_cm,selected_options)")
      .eq("shipment_id", shipmentId),
  ]);
  if (shipmentError) throw shipmentError;
  if (vendorError) throw vendorError;
  if (orderError) throw orderError;
  if (itemsError) throw itemsError;
  if (!shipment || !vendor || !order || !shipmentItems?.length) {
    throw new Error("Shipment booking information is incomplete.");
  }
  if (order.payment_status !== "paid") throw new Error("Only paid orders can be booked with Shipbubble.");
  if (!vendor.business_address?.trim()) {
    throw new Error("Add a seller business address before booking this shipment.");
  }

  const buyerResult = await admin.auth.admin.getUserById(order.buyer_id);
  if (buyerResult.error) throw buyerResult.error;
  const buyerEmail = buyerResult.data.user.email;
  if (!buyerEmail) throw new Error("The customer email address is unavailable.");

  const address = shipment.delivery_address;
  if (!isRecord(address)) throw new Error("The customer delivery address is unavailable.");
  const recipientPhone = normalizeNigerianPhone(String(address.phone ?? ""));
  const senderPhone = normalizeNigerianPhone(
    vendor.business_contact_phone ?? vendor.contact_phone ?? "",
  );
  if (!recipientPhone || !senderPhone) {
    throw new Error("A valid Nigerian phone number is required for the sender and recipient.");
  }

  const items = shipmentItems.map((row) => {
    const item = isRecord(row.order_items) ? row.order_items : null;
    if (!item) throw new Error("A shipment product could not be read.");
    const quantity = Number(row.quantity);
    const weight = Number(item.unit_weight_kg);
    const length = Number(item.unit_length_cm);
    const width = Number(item.unit_width_cm);
    const height = Number(item.unit_height_cm);
    const amountKobo = Number(item.unit_price_kobo);
    if (
      !Number.isSafeInteger(quantity) || quantity < 1 ||
      !Number.isFinite(weight) || weight <= 0 ||
      !Number.isFinite(length) || length <= 0 ||
      !Number.isFinite(width) || width <= 0 ||
      !Number.isFinite(height) || height <= 0 ||
      !Number.isSafeInteger(amountKobo) || amountKobo < 0 ||
      typeof item.product_name !== "string"
    ) {
      throw new Error(`Shipping measurements are missing for ${typeof item.product_name === "string" ? item.product_name : "a product"}. Update the product listing and place a new order.`);
    }

    const options = isRecord(item.selected_options)
      ? Object.entries(item.selected_options).map(([key, value]) => `${key}: ${String(value)}`).join(", ")
      : "";
    return {
      quantity,
      weight,
      length,
      width,
      height,
      productName: item.product_name,
      amountNaira: amountKobo / 100,
      description: [
        options,
        `Unit dimensions: ${length} x ${width} x ${height} cm`,
      ].filter(Boolean).join("; "),
    };
  });

  return {
    supabase,
    shipment,
    vendor,
    order,
    buyerEmail,
    recipientPhone,
    senderPhone,
    recipientAddress: address,
    items,
  };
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

export async function getShipbubbleRatesAction(
  _previousState: ShipbubbleRatesState,
  formData: FormData,
): Promise<ShipbubbleRatesState> {
  const shipmentId = readString(formData, "shipmentId");
  if (!uuidPattern.test(shipmentId)) return { error: "Invalid shipment." };
  const pickupDate = readString(formData, "pickup_date");
  if (!isValidPickupDate(pickupDate)) {
    return { error: "Choose a pickup date from today through the next seven days." };
  }

  let packageDimension: { length: number; width: number; height: number };
  try {
    packageDimension = {
      length: positiveMeasurement(readString(formData, "length_cm"), "parcel length"),
      width: positiveMeasurement(readString(formData, "width_cm"), "parcel width"),
      height: positiveMeasurement(readString(formData, "height_cm"), "parcel height"),
    };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Enter valid parcel dimensions." };
  }

  const configuredCategoryId = (() => {
    try {
      return getShipbubbleCategoryId();
    } catch (error) {
      if (error instanceof ShipbubbleConfigurationError) return null;
      throw error;
    }
  })();
  if (configuredCategoryId === null) {
    return { error: "Shipbubble package category is not configured. Set SHIPBUBBLE_PACKAGE_CATEGORY_ID on the web server." };
  }

  const data = await getShipbubbleShipmentData(shipmentId);
  if (
    data.shipment.shipbubble_booking_state === "booking" ||
    data.shipment.shipbubble_booking_state === "booked" ||
    data.shipment.shipbubble_booking_state === "uncertain" ||
    data.shipment.shipbubble_order_id
  ) {
    return { error: "This shipment already has a Shipbubble booking or an unresolved booking attempt." };
  }

  const pickupAddress = readString(formData, "pickup_address") || data.vendor.business_address.trim();
  if (pickupAddress.length < 5 || pickupAddress.length > 1000) {
    return { error: "Enter a valid seller pickup address." };
  }
  const address = data.recipientAddress;
  const senderName = data.vendor.business_contact_name?.trim() || data.vendor.legal_full_name;
  const senderEmail = data.vendor.business_contact_email?.trim() || data.vendor.contact_email;
  const receiverName = String(address.full_name ?? "").trim();
  const receiverAddress = shipmentAddressText(address);
  if (!senderName || !senderEmail || !receiverName || receiverAddress.length < 8) {
    return { error: "Sender or recipient contact details are incomplete." };
  }

  const packageWeightKg = data.items.reduce((weight, item) => weight + item.weight * item.quantity, 0);
  if (!Number.isFinite(packageWeightKg) || packageWeightKg <= 0 || packageWeightKg > 100000) {
    return { error: "The total parcel weight is outside the supported range." };
  }

  try {
    const [senderValidation, recipientValidation] = await Promise.all([
      validateShipbubbleAddress({
        name: senderName,
        email: senderEmail,
        phone: data.senderPhone,
        address: pickupAddress,
      }),
      validateShipbubbleAddress({
        name: receiverName,
        email: data.buyerEmail,
        phone: data.recipientPhone,
        address: receiverAddress,
      }),
    ]);
    const senderAddressCode = requiredShipbubbleAddressCode(senderValidation, "seller pickup");
    const recipientAddressCode = requiredShipbubbleAddressCode(recipientValidation, "customer delivery");
    const ratesResult = await fetchShipbubbleRates({
      sender_address_code: senderAddressCode,
      reciever_address_code: recipientAddressCode,
      pickup_date: pickupDate,
      category_id: configuredCategoryId,
      package_items: data.items.map((item) => ({
        name: item.productName,
        description: item.description || item.productName,
        unit_weight: item.weight.toString(),
        unit_amount: item.amountNaira.toFixed(2),
        quantity: String(item.quantity),
      })),
      package_dimension: packageDimension,
    });
    const ratesData = isRecord(ratesResult.data) ? ratesResult.data : null;
    const courierRows = ratesData?.couriers;
    if (!Array.isArray(courierRows)) {
      return { error: "Shipbubble did not return any courier rates for this shipment." };
    }
    const rates = courierRows.flatMap((value): ShipbubbleRateOption[] => {
      if (!isRecord(value)) return [];
      const courierId = value.courier_id;
      const serviceCode = value.service_code;
      const courierName = value.courier_name;
      const amount = Number(value.total);
      const feeKobo = Math.round(amount * 100);
      if (
        (typeof courierId !== "string" && typeof courierId !== "number") ||
        typeof serviceCode !== "string" ||
        typeof courierName !== "string" ||
        !Number.isFinite(amount) ||
        amount <= 0 ||
        !Number.isSafeInteger(feeKobo)
      ) {
        return [];
      }
      return [{
        courierId: String(courierId),
        courierName: courierName.slice(0, 120),
        serviceCode: serviceCode.slice(0, 120),
        feeKobo,
        deliveryEta: typeof value.delivery_eta === "string" ? value.delivery_eta.slice(0, 120) : null,
      }];
    }).slice(0, 20);
    const requestToken = ratesData?.request_token;
    if (!rates.length || typeof requestToken !== "string" || !requestToken) {
      return { error: "Shipbubble did not return valid courier options. Check the addresses and package details." };
    }

    return {
      packageWeightKg,
      rates,
      quoteToken: signShipbubbleQuote({
        shipment_id: shipmentId,
        request_token: requestToken,
        sender_address_code: senderAddressCode,
        recipient_address_code: recipientAddressCode,
        pickup_date: pickupDate,
        category_id: configuredCategoryId,
        pickup_address: pickupAddress,
        package_dimension: packageDimension,
        rates,
        expires_at: Date.now() + 10 * 60 * 1000,
      }),
    };
  } catch (error) {
    if (error instanceof ShipbubbleApiError || error instanceof ShipbubbleConfigurationError) {
      return { error: error.message };
    }
    throw error;
  }
}

export async function bookShipbubbleRateAction(
  _previousState: ShipbubbleBookingState,
  formData: FormData,
): Promise<ShipbubbleBookingState> {
  const shipmentId = readString(formData, "shipmentId");
  const signedQuote = readString(formData, "quote");
  const rateIndex = Number(readString(formData, "rateIndex"));
  if (!uuidPattern.test(shipmentId) || !signedQuote || !Number.isSafeInteger(rateIndex) || rateIndex < 0) {
    return { error: "The selected courier quote is invalid. Request current rates and try again." };
  }

  let quote: JsonRecord | null;
  try {
    quote = verifyShipbubbleQuote(signedQuote);
  } catch (error) {
    if (error instanceof ShipbubbleConfigurationError) return { error: error.message };
    throw error;
  }
  if (
    !quote ||
    quote.shipment_id !== shipmentId ||
    typeof quote.expires_at !== "number" ||
    quote.expires_at <= Date.now() ||
    typeof quote.request_token !== "string" ||
    typeof quote.pickup_address !== "string" ||
    !Number.isSafeInteger(quote.category_id) ||
    !Number.isSafeInteger(quote.sender_address_code) ||
    !Number.isSafeInteger(quote.recipient_address_code) ||
    !isRecord(quote.package_dimension) ||
    !Array.isArray(quote.rates)
  ) {
    return { error: "This courier quote has expired or is invalid. Request current rates and try again." };
  }
  const rawRate = quote.rates[rateIndex];
  if (!isRecord(rawRate)) return { error: "The selected courier option is unavailable." };
  const courierId = rawRate.courierId;
  const courierName = rawRate.courierName;
  const serviceCode = rawRate.serviceCode;
  const feeKobo = rawRate.feeKobo;
  if (
    typeof courierId !== "string" ||
    typeof courierName !== "string" ||
    typeof serviceCode !== "string" ||
    !Number.isSafeInteger(feeKobo) ||
    (feeKobo as number) < 1
  ) {
    return { error: "The selected courier option is invalid." };
  }

  const supabase = await requireOperationsPermission("shipments.manage");
  const { data: canReadAddress, error: addressPermissionError } = await supabase.rpc("admin_has_permission", {
    p_permission: "shipments.address.read",
  });
  if (addressPermissionError) throw addressPermissionError;
  if (canReadAddress !== true) throw new Error("You need shipment address access to book a courier.");

  const { data: claimed, error: claimError } = await supabase.rpc("admin_claim_shipbubble_booking", {
    p_shipment_id: shipmentId,
  });
  if (claimError) throw claimError;
  if (claimed !== true) {
    return { error: "This shipment cannot be booked again. Check its current Shipbubble status." };
  }

  let labelResult: JsonRecord;
  try {
    labelResult = await createShipbubbleLabel({
      request_token: quote.request_token,
      service_code: serviceCode,
      courier_id: courierId,
    });
  } catch (error) {
    if (!(error instanceof ShipbubbleApiError)) throw error;
    const { error: recordError } = await supabase.rpc("admin_record_shipbubble_booking", {
      p_shipment_id: shipmentId,
      p_booking_state: error.definitive ? "failed" : "uncertain",
      p_failure_reason: error.message.slice(0, 500),
    });
    if (recordError) {
      console.error("Unable to record the Shipbubble booking failure state.", recordError);
      throw new Error("Shipbubble did not confirm the booking and its status could not be saved. Do not retry until operations checks Shipbubble.");
    }
    return {
      error: error.definitive
        ? `Shipbubble could not create the label: ${error.message}`
        : "Shipbubble may have created the label, but the response was uncertain. Do not retry until operations checks Shipbubble.",
    };
  }

  const label = isRecord(labelResult.data) ? labelResult.data : null;
  const courier = isRecord(label?.courier) ? label.courier : null;
  const payment = isRecord(label?.payment) ? label.payment : null;
  const shipbubbleOrderId = label?.order_id;
  if (typeof shipbubbleOrderId !== "string" || !shipbubbleOrderId.trim()) {
    const { error: recordError } = await supabase.rpc("admin_record_shipbubble_booking", {
      p_shipment_id: shipmentId,
      p_booking_state: "uncertain",
      p_failure_reason: "Shipbubble accepted the request without returning a label ID.",
    });
    if (recordError) console.error("Unable to record an uncertain Shipbubble label response.", recordError);
    return { error: "Shipbubble may have created the label, but did not return its reference. Do not retry until operations checks Shipbubble." };
  }

  const rawFee = payment?.shipping_fee;
  const actualFeeKobo = rawFee === undefined || rawFee === null
    ? feeKobo as number
    : Math.round(Number(rawFee) * 100);
  if (!Number.isSafeInteger(actualFeeKobo) || actualFeeKobo < 0) {
    const { error: recordError } = await supabase.rpc("admin_record_shipbubble_booking", {
      p_shipment_id: shipmentId,
      p_booking_state: "uncertain",
      p_failure_reason: "Shipbubble returned an invalid label cost.",
    });
    if (recordError) console.error("Unable to record an invalid Shipbubble label response.", recordError);
    return { error: "Shipbubble may have created the label, but returned an invalid cost. Do not retry until operations checks Shipbubble." };
  }

  const providerTrackingUrl = typeof label?.tracking_url === "string" ? label.tracking_url : "";
  const trackingUrl = (() => {
    try {
      const parsed = new URL(providerTrackingUrl);
      return parsed.protocol === "https:" ? parsed.toString() : null;
    } catch {
      return null;
    }
  })();
  const waybillUrl = typeof label?.waybill_document === "string" ? label.waybill_document : "";
  const safeWaybillUrl = (() => {
    try {
      const parsed = new URL(waybillUrl);
      return parsed.protocol === "https:" ? parsed.toString() : null;
    } catch {
      return null;
    }
  })();
  const carrierTrackingNumber = typeof courier?.tracking_code === "string"
    ? courier.tracking_code.slice(0, 120)
    : null;
  const providerStatus = typeof label?.status === "string" ? label.status.slice(0, 80) : "pending";
  const providerCourierName = typeof courier?.name === "string" ? courier.name.slice(0, 120) : courierName;

  const { error: saveError } = await supabase.rpc("admin_record_shipbubble_booking", {
    p_shipment_id: shipmentId,
    p_booking_state: "booked",
    p_shipbubble_order_id: shipbubbleOrderId.slice(0, 120),
    p_shipbubble_status: providerStatus,
    p_shipbubble_courier_id: courierId.slice(0, 120),
    p_shipbubble_courier_name: providerCourierName,
    p_shipbubble_service_code: serviceCode.slice(0, 120),
    p_carrier_tracking_number: carrierTrackingNumber,
    p_tracking_url: trackingUrl,
    p_waybill_url: safeWaybillUrl,
    p_delivery_fee_kobo: actualFeeKobo,
    p_pickup_address: quote.pickup_address,
    p_estimated_delivery_date: null,
    p_package_dimension: quote.package_dimension,
    p_category_id: quote.category_id,
    p_failure_reason: null,
  });
  if (saveError) {
    console.error("Shipbubble created a label, but SpaciMore could not save its details.", saveError);
    return { error: "Shipbubble created a label, but SpaciMore could not save it. Do not retry; contact operations to reconcile the shipment." };
  }

  await dispatchQueuedCustomerNotifications();
  revalidatePath("/operations/shipments");
  revalidatePath(`/operations/shipments/${shipmentId}`);
  revalidatePath("/dashboard/account/orders/[id]", "page");
  return { done: `Shipbubble label created for ${providerCourierName}.` };
}
