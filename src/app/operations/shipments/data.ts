type JsonRecord = Record<string, unknown>;

export type FulfillmentOrder = {
  id: string;
  status: string;
  total_kobo: number;
  delivery_fee_kobo: number;
  currency: string;
  created_at: string;
  item_count: number;
  vendor_count: number;
};

export type OperationsShipment = {
  id: string;
  order_id: string;
  vendor_name: string;
  tracking_number: string;
  delivery_method: string;
  delivery_partner_name: string | null;
  status: string;
  delivery_fee_kobo: number;
  created_at: string;
};

export type ShipmentPlan = {
  order: {
    id: string;
    status: string;
    payment_status: string;
    stock_conflict: boolean;
    subtotal_kobo: number;
    delivery_fee_kobo: number;
    total_kobo: number;
    currency: string;
    delivery_address: JsonRecord | null;
    can_create: boolean;
    created_at: string;
  };
  vendors: {
    vendor_id: string;
    vendor_name: string;
    item_count: number;
    items: { product_name: string; quantity: number }[];
    shipment_id: string | null;
    shipment_status: string | null;
  }[];
  delivery_partners: { id: string; company_name: string }[];
  unassigned_item_count: number;
};

export type ShipmentDetail = {
  id: string;
  order_id: string;
  vendor_name: string;
  order_status: string;
  payment_status: string;
  tracking_number: string;
  carrier_tracking_number: string | null;
  tracking_url: string | null;
  delivery_method: string;
  delivery_partner_id: string | null;
  delivery_partner_name: string | null;
  status: string;
  delivery_fee_kobo: number;
  pickup_address: JsonRecord | null;
  delivery_address: JsonRecord | null;
  estimated_delivery_date: string | null;
  created_at: string;
  updated_at: string;
  delivered_at: string | null;
  items: { product_name: string; quantity: number }[];
  events: { status: string; description: string; created_at: string }[];
};

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requiredString(record: JsonRecord, key: string) {
  const value = record[key];
  if (typeof value !== "string") throw new Error(`Invalid shipment data: ${key}.`);
  return value;
}

function optionalString(record: JsonRecord, key: string) {
  const value = record[key];
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") throw new Error(`Invalid shipment data: ${key}.`);
  return value;
}

function requiredNumber(record: JsonRecord, key: string) {
  const value = Number(record[key]);
  if (!Number.isSafeInteger(value) || value < 0) throw new Error(`Invalid shipment data: ${key}.`);
  return value;
}

function requiredBoolean(record: JsonRecord, key: string) {
  const value = record[key];
  if (typeof value !== "boolean") throw new Error(`Invalid shipment data: ${key}.`);
  return value;
}

function parseOrderRow(value: unknown): FulfillmentOrder {
  if (!isRecord(value)) throw new Error("Invalid fulfillment order.");
  return {
    id: requiredString(value, "id"),
    status: requiredString(value, "status"),
    total_kobo: requiredNumber(value, "total_kobo"),
    delivery_fee_kobo: requiredNumber(value, "delivery_fee_kobo"),
    currency: requiredString(value, "currency"),
    created_at: requiredString(value, "created_at"),
    item_count: requiredNumber(value, "item_count"),
    vendor_count: requiredNumber(value, "vendor_count"),
  };
}

export function parseFulfillmentOrders(value: unknown): FulfillmentOrder[] {
  if (!Array.isArray(value)) throw new Error("Fulfillment orders could not be read.");
  return value.map(parseOrderRow);
}

function parseShipmentRow(value: unknown): OperationsShipment {
  if (!isRecord(value)) throw new Error("Invalid shipment.");
  return {
    id: requiredString(value, "id"),
    order_id: requiredString(value, "order_id"),
    vendor_name: requiredString(value, "vendor_name"),
    tracking_number: requiredString(value, "tracking_number"),
    delivery_method: requiredString(value, "delivery_method"),
    delivery_partner_name: optionalString(value, "delivery_partner_name"),
    status: requiredString(value, "status"),
    delivery_fee_kobo: requiredNumber(value, "delivery_fee_kobo"),
    created_at: requiredString(value, "created_at"),
  };
}

export function parseOperationsShipments(value: unknown): OperationsShipment[] {
  if (!isRecord(value) || !Array.isArray(value.items)) {
    throw new Error("Shipment list could not be read.");
  }
  return value.items.map(parseShipmentRow);
}

function parsePlanVendor(value: unknown): ShipmentPlan["vendors"][number] {
  if (!isRecord(value) || !Array.isArray(value.items)) throw new Error("Invalid vendor shipment plan.");
  const items = value.items.map((item) => {
    if (!isRecord(item)) throw new Error("Invalid shipment item.");
    return {
      product_name: requiredString(item, "product_name"),
      quantity: requiredNumber(item, "quantity"),
    };
  });
  return {
    vendor_id: requiredString(value, "vendor_id"),
    vendor_name: requiredString(value, "vendor_name"),
    item_count: requiredNumber(value, "item_count"),
    items,
    shipment_id: optionalString(value, "shipment_id"),
    shipment_status: optionalString(value, "shipment_status"),
  };
}

export function parseShipmentPlan(value: unknown): ShipmentPlan {
  if (!isRecord(value) || !isRecord(value.order) || !Array.isArray(value.vendors) || !Array.isArray(value.delivery_partners)) {
    throw new Error("Shipment plan could not be read.");
  }
  const order = value.order;
  const vendors = value.vendors.map(parsePlanVendor);
  const partners = value.delivery_partners.map((partner) => {
    if (!isRecord(partner)) throw new Error("Invalid delivery partner.");
    return {
      id: requiredString(partner, "id"),
      company_name: requiredString(partner, "company_name"),
    };
  });

  return {
    order: {
      id: requiredString(order, "id"),
      status: requiredString(order, "status"),
      payment_status: requiredString(order, "payment_status"),
      stock_conflict: requiredBoolean(order, "stock_conflict"),
      subtotal_kobo: requiredNumber(order, "subtotal_kobo"),
      delivery_fee_kobo: requiredNumber(order, "delivery_fee_kobo"),
      total_kobo: requiredNumber(order, "total_kobo"),
      currency: requiredString(order, "currency"),
      delivery_address: isRecord(order.delivery_address) ? order.delivery_address : null,
      can_create: requiredBoolean(order, "can_create"),
      created_at: requiredString(order, "created_at"),
    },
    vendors,
    delivery_partners: partners,
    unassigned_item_count: requiredNumber(value, "unassigned_item_count"),
  };
}

export function parseShipmentDetail(value: unknown): ShipmentDetail {
  if (!isRecord(value) || !Array.isArray(value.items) || !Array.isArray(value.events)) {
    throw new Error("Shipment details could not be read.");
  }
  const items = value.items.map((item) => {
    if (!isRecord(item)) throw new Error("Invalid shipment item.");
    return {
      product_name: requiredString(item, "product_name"),
      quantity: requiredNumber(item, "quantity"),
    };
  });
  const events = value.events.map((event) => {
    if (!isRecord(event)) throw new Error("Invalid shipment event.");
    return {
      status: requiredString(event, "status"),
      description: requiredString(event, "description"),
      created_at: requiredString(event, "created_at"),
    };
  });

  return {
    id: requiredString(value, "id"),
    order_id: requiredString(value, "order_id"),
    vendor_name: requiredString(value, "vendor_name"),
    order_status: requiredString(value, "order_status"),
    payment_status: requiredString(value, "payment_status"),
    tracking_number: requiredString(value, "tracking_number"),
    carrier_tracking_number: optionalString(value, "carrier_tracking_number"),
    tracking_url: optionalString(value, "tracking_url"),
    delivery_method: requiredString(value, "delivery_method"),
    delivery_partner_id: optionalString(value, "delivery_partner_id"),
    delivery_partner_name: optionalString(value, "delivery_partner_name"),
    status: requiredString(value, "status"),
    delivery_fee_kobo: requiredNumber(value, "delivery_fee_kobo"),
    pickup_address: isRecord(value.pickup_address) ? value.pickup_address : null,
    delivery_address: isRecord(value.delivery_address) ? value.delivery_address : null,
    estimated_delivery_date: optionalString(value, "estimated_delivery_date"),
    created_at: requiredString(value, "created_at"),
    updated_at: requiredString(value, "updated_at"),
    delivered_at: optionalString(value, "delivered_at"),
    items,
    events,
  };
}

export function formatStatus(status: string) {
  return status.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function formatNaira(kobo: number) {
  return new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(kobo / 100);
}

export function formatAddress(address: JsonRecord | null) {
  if (!address) return "Address is not available for this account.";
  return [
    address.full_name,
    address.phone,
    address.address_line_1,
    address.address_line_2,
    address.city,
    address.state,
    address.country,
  ].filter((part): part is string => typeof part === "string" && Boolean(part.trim())).join(", ");
}
