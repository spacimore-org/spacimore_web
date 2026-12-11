import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";

type JsonRecord = Record<string, unknown>;

type NotificationRow = {
  id: string;
  buyer_id: string;
  order_id: string;
  event_type: string;
  payload: JsonRecord;
};

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getEmailContent(eventType: string, payload: JsonRecord, orderId: string) {
  const orderCode = orderId.slice(0, 8).toUpperCase();

  if (eventType === "payment_status") {
    const paid = payload.status === "paid";
    return {
      subject: paid ? `Payment confirmed for order ${orderCode}` : `Payment update for order ${orderCode}`,
      message: paid
        ? `Your payment for order ${orderCode} has been confirmed.`
        : `The payment status for order ${orderCode} is now ${String(payload.status ?? "updated").replaceAll("_", " ")}.`,
    };
  }
  if (eventType === "order_status") {
    return {
      subject: `Order ${orderCode}: ${String(payload.status ?? "status updated").replaceAll("_", " ")}`,
      message: `The fulfillment status for order ${orderCode} is now ${String(payload.status ?? "updated").replaceAll("_", " ")}.`,
    };
  }
  if (eventType === "shipment_created") {
    return {
      subject: `Shipment created for order ${orderCode}`,
      message: `A seller shipment has been prepared for order ${orderCode}.`,
    };
  }
  if (eventType === "shipment_status") {
    return {
      subject: `Delivery update for order ${orderCode}`,
      message: `A shipment for order ${orderCode} is now ${String(payload.status ?? "updated").replaceAll("_", " ")}.`,
    };
  }
  if (eventType === "shipment_tracking") {
    return {
      subject: `Tracking details updated for order ${orderCode}`,
      message: `Carrier tracking details for order ${orderCode} have been updated. Open your order details to view them.`,
    };
  }
  if (eventType === "shipment_eta") {
    const date = typeof payload.estimated_delivery_date === "string"
      ? payload.estimated_delivery_date
      : "not currently available";
    return {
      subject: `Delivery estimate updated for order ${orderCode}`,
      message: `The current estimated delivery date for order ${orderCode} is ${date}.`,
    };
  }
  if (eventType === "order_request") {
    const requestType = payload.request_type === "return" ? "return" : "cancellation";
    const status = String(payload.status ?? "updated").replaceAll("_", " ");
    const message = status === "requested"
      ? `We received your ${requestType} request for order ${orderCode}. Our team will review it.`
      : status === "approved" || status === "refund_pending"
        ? `Your ${requestType} request for order ${orderCode} was approved. Refunds are handled manually through the original payment method; our team will update you when the refund is confirmed.`
        : status === "completed"
          ? `Your ${requestType} request for order ${orderCode} is complete.`
          : status === "rejected"
            ? `Your ${requestType} request for order ${orderCode} was not approved.`
            : `Your ${requestType} request for order ${orderCode} is now ${status}.`;
    return {
      subject: `Update on your ${requestType} request for order ${orderCode}`,
      message,
    };
  }

  return {
    subject: `Update for SpaciMore order ${orderCode}`,
    message: `There is a new update for order ${orderCode}.`,
  };
}

function getNotificationBody(eventType: string, payload: JsonRecord, orderId: string) {
  const content = getEmailContent(eventType, payload, orderId);
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/+$/, "");
  const orderLink = `${siteUrl}/dashboard/account/orders/${orderId}`;
  const note = typeof payload.resolution_note === "string" && payload.resolution_note.trim()
    ? `\n\nMessage from our team: ${payload.resolution_note.trim()}`
    : "";
  return `${content.message}${note}\n\nView your order: ${orderLink}\n\nSpaciMore Customer Care`;
}

export async function dispatchCustomerNotifications() {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.CUSTOMER_NOTIFICATION_FROM;
  if (!apiKey || !from) {
    throw new Error("Email notifications require RESEND_API_KEY and CUSTOMER_NOTIFICATION_FROM.");
  }

  const supabase = createAdminClient();
  const { data: rawRows, error: claimError } = await supabase.rpc("claim_customer_notification_batch", {
    p_limit: 20,
  });
  if (claimError) throw new Error(`Unable to claim customer notifications: ${claimError.message}`);
  if (!Array.isArray(rawRows)) throw new Error("Notification dispatch returned an invalid batch.");

  let processed = 0;
  let failed = 0;
  for (const rawRow of rawRows) {
    if (!isRecord(rawRow)
      || typeof rawRow.id !== "string"
      || typeof rawRow.buyer_id !== "string"
      || typeof rawRow.order_id !== "string"
      || typeof rawRow.event_type !== "string"
      || !isRecord(rawRow.payload)
    ) {
      console.error("Skipping an invalid customer notification row.");
      continue;
    }
    const row: NotificationRow = {
      id: rawRow.id,
      buyer_id: rawRow.buyer_id,
      order_id: rawRow.order_id,
      event_type: rawRow.event_type,
      payload: rawRow.payload,
    };

    let deliveryError: string | null = null;
    try {
      const { data: userResult, error: userError } = await supabase.auth.admin.getUserById(row.buyer_id);
      if (userError) throw new Error(`Unable to load the notification recipient: ${userError.message}`);
      const email = userResult.user?.email;
      if (!email) throw new Error("The notification recipient has no email address.");

      const content = getEmailContent(row.event_type, row.payload, row.order_id);
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "Idempotency-Key": row.id,
        },
        body: JSON.stringify({
          from,
          to: [email],
          subject: content.subject,
          text: getNotificationBody(row.event_type, row.payload, row.order_id),
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) {
        const detail = (await response.text()).slice(0, 300);
        throw new Error(`Email provider returned HTTP ${response.status}: ${detail}`);
      }
    } catch (error) {
      deliveryError = error instanceof Error ? error.message : "Email delivery failed.";
    }

    const { error: finishError } = await supabase.rpc("finish_customer_notification", {
      p_notification_id: row.id,
      p_error: deliveryError,
    });
    if (finishError) {
      console.error("Unable to record customer notification delivery.", finishError);
      failed += 1;
    } else if (deliveryError) {
      console.error("Customer email notification failed.", deliveryError);
      failed += 1;
    } else {
      processed += 1;
    }
  }

  return { processed, failed };
}
