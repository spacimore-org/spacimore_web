import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

type JsonRecord = Record<string, unknown>;

export class ShipbubbleConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ShipbubbleConfigurationError";
  }
}

export class ShipbubbleApiError extends Error {
  constructor(
    message: string,
    readonly definitive: boolean,
  ) {
    super(message);
    this.name = "ShipbubbleApiError";
  }
}

function getApiKey() {
  const key = process.env.SHIPBUBBLE_API_KEY?.trim();
  if (!key) throw new ShipbubbleConfigurationError("Shipbubble is not configured. Set SHIPBUBBLE_API_KEY on the web server.");
  return key;
}

async function post(path: string, body: JsonRecord) {
  const apiKey = getApiKey();
  let response: Response;
  try {
    response = await fetch(`https://api.shipbubble.com/v1/shipping/${path}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
  } catch (error) {
    throw new ShipbubbleApiError(
      error instanceof Error ? error.message : "Shipbubble request failed.",
      false,
    );
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new ShipbubbleApiError(
      "Shipbubble returned an unreadable response.",
      !response.ok && response.status < 500,
    );
  }

  if (
    !response.ok ||
    typeof payload !== "object" ||
    payload === null ||
    Array.isArray(payload) ||
    (payload as JsonRecord).status !== "success"
  ) {
    const record = typeof payload === "object" && payload !== null && !Array.isArray(payload)
      ? payload as JsonRecord
      : null;
    const message = typeof record?.message === "string"
      ? record.message.slice(0, 300)
      : `Shipbubble request failed with status ${response.status}.`;
    throw new ShipbubbleApiError(
      message,
      (!response.ok && response.status < 500) || (response.ok && record?.status === "failed"),
    );
  }

  return payload as JsonRecord;
}

export function getShipbubbleCategoryId() {
  const value = Number(process.env.SHIPBUBBLE_PACKAGE_CATEGORY_ID);
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new ShipbubbleConfigurationError("Shipbubble package category is not configured. Set SHIPBUBBLE_PACKAGE_CATEGORY_ID on the web server.");
  }
  return value;
}

export async function validateShipbubbleAddress(input: {
  name: string;
  email: string;
  phone: string;
  address: string;
}) {
  return post("address/validate", input);
}

export async function fetchShipbubbleRates(input: {
  sender_address_code: number;
  reciever_address_code: number;
  pickup_date: string;
  category_id: number;
  package_items: JsonRecord[];
  package_dimension: { length: number; width: number; height: number };
}) {
  return post("fetch_rates", input);
}

export async function createShipbubbleLabel(input: {
  request_token: string;
  service_code: string;
  courier_id: string;
}) {
  return post("labels", input);
}

export function signShipbubbleQuote(value: JsonRecord) {
  const payload = Buffer.from(JSON.stringify(value)).toString("base64url");
  const signature = createHmac("sha256", getApiKey()).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

export function verifyShipbubbleQuote(value: string): JsonRecord | null {
  const [payload, signature, extra] = value.split(".");
  if (!payload || !signature || extra !== undefined) return null;

  const expected = createHmac("sha256", getApiKey()).update(payload).digest();
  let received: Buffer;
  try {
    received = Buffer.from(signature, "base64url");
  } catch {
    return null;
  }
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) return null;

  try {
    const parsed: unknown = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)
      ? parsed as JsonRecord
      : null;
  } catch {
    return null;
  }
}

export function verifyShipbubbleWebhookSignature(rawBody: string, signature: string | null) {
  if (!signature) return false;
  const expected = createHmac("sha512", getApiKey()).update(rawBody).digest();
  let received: Buffer;
  try {
    received = Buffer.from(signature, "hex");
  } catch {
    return false;
  }
  return received.length === expected.length && timingSafeEqual(received, expected);
}
