import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  ShipbubbleConfigurationError,
  verifyShipbubbleWebhookSignature,
} from "@/lib/shipbubble";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function boundedString(value: unknown, maxLength: number) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) || null : null;
}

function safeHttpsUrl(value: unknown) {
  const url = boundedString(value, 2048);
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" && parsed.hostname ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > 64 * 1024) {
    return NextResponse.json({ error: "Webhook payload is too large." }, { status: 413 });
  }

  const rawBody = await request.text();
  if (rawBody.length > 64 * 1024) {
    return NextResponse.json({ error: "Webhook payload is too large." }, { status: 413 });
  }

  let validSignature: boolean;
  try {
    validSignature = verifyShipbubbleWebhookSignature(
      rawBody,
      request.headers.get("x-ship-signature"),
    );
  } catch (error) {
    if (error instanceof ShipbubbleConfigurationError) {
      console.error("Shipbubble webhook is not configured.", error.message);
      return NextResponse.json({ error: "Webhook is not configured." }, { status: 503 });
    }
    throw error;
  }
  if (!validSignature) {
    return NextResponse.json({ error: "Invalid webhook signature." }, { status: 401 });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid webhook payload." }, { status: 400 });
  }
  if (!isRecord(payload)) {
    return NextResponse.json({ error: "Invalid webhook payload." }, { status: 400 });
  }

  const eventType = boundedString(payload.event, 80) ?? "";
  const shipbubbleOrderId = boundedString(payload.order_id, 120) ?? "";
  const status = boundedString(payload.status, 80) ?? "";
  if (!eventType.startsWith("shipment.") || !shipbubbleOrderId) {
    return NextResponse.json({ received: true });
  }
  if (!status) {
    return NextResponse.json({ received: true });
  }

  const courier = isRecord(payload.courier) ? payload.courier : {};
  const { data, error } = await createAdminClient().rpc("apply_shipbubble_webhook", {
    p_event_hash: createHash("sha256").update(rawBody).digest("hex"),
    p_event_type: eventType,
    p_shipbubble_order_id: shipbubbleOrderId,
    p_shipbubble_status: status,
    p_courier_tracking_number: boundedString(courier.tracking_code, 120),
    p_tracking_url: safeHttpsUrl(payload.tracking_url),
    p_waybill_url: safeHttpsUrl(payload.waybill_document),
    p_courier_name: boundedString(courier.name, 120),
  });
  if (error) {
    console.error("Unable to apply Shipbubble webhook.", error);
    return NextResponse.json({ error: "Webhook could not be processed." }, { status: 500 });
  }
  if (data === "missing") {
    return NextResponse.json({ error: "Shipment is not ready for webhook processing." }, { status: 503 });
  }
  if (data !== "applied" && data !== "duplicate") {
    console.error("Shipbubble webhook returned an unexpected result.", data);
    return NextResponse.json({ error: "Webhook could not be processed." }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}
