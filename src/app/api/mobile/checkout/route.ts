import { randomUUID } from "node:crypto";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { initializePaystackTransaction, PaystackApiError } from "@/lib/payments/paystack";
import { getSupabaseEnv } from "@/lib/supabase/env";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readString(value: unknown, maxLength: number) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

export async function POST(request: Request) {
  const authorization = request.headers.get("authorization") ?? "";
  const token = authorization.startsWith("Bearer ")
    ? authorization.slice("Bearer ".length).trim()
    : "";
  if (!token) {
    return NextResponse.json({ error: "Sign in before checking out." }, { status: 401 });
  }

  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > 64 * 1024) {
    return NextResponse.json({ error: "Checkout request is too large." }, { status: 413 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid checkout request." }, { status: 400 });
  }
  if (!isRecord(body) || !Array.isArray(body.items) || !isRecord(body.address)) {
    return NextResponse.json({ error: "Cart and delivery address are required." }, { status: 400 });
  }
  if (body.items.length < 1 || body.items.length > 100) {
    return NextResponse.json({ error: "Your cart is empty or too large." }, { status: 400 });
  }

  const address = {
    full_name: readString(body.address.full_name, 120),
    phone: readString(body.address.phone, 24),
    address_line_1: readString(body.address.address_line_1, 160),
    address_line_2: readString(body.address.address_line_2, 160),
    city: readString(body.address.city, 100),
    state: readString(body.address.state, 100),
    country: "Nigeria",
  };
  if (
    address.full_name.length < 2 ||
    !/^[0-9]{11}$/.test(address.phone) ||
    address.address_line_1.length < 4 ||
    !address.city ||
    !address.state
  ) {
    return NextResponse.json({ error: "Enter a valid recipient and Nigerian delivery address." }, { status: 400 });
  }

  const quantities = new Map<
    string,
    { product_id: string; quantity: number; variant_id?: string; color?: string; size?: string }
  >();
  for (const item of body.items) {
    if (
      !isRecord(item) ||
      typeof item.product_id !== "string" ||
      !uuidPattern.test(item.product_id) ||
      !Number.isSafeInteger(item.quantity) ||
      (item.quantity as number) < 1 ||
      (item.quantity as number) > 100
    ) {
      return NextResponse.json({ error: "Your cart contains an invalid product or quantity." }, { status: 400 });
    }
    if (
      (item.color !== undefined && typeof item.color !== "string") ||
      (item.size !== undefined && typeof item.size !== "string") ||
      (item.variant_id !== undefined && (typeof item.variant_id !== "string" || !uuidPattern.test(item.variant_id)))
    ) {
      return NextResponse.json({ error: "Your cart contains invalid product options." }, { status: 400 });
    }
    const color = readString(item.color, 80);
    const size = readString(item.size, 80);
    const variantId = typeof item.variant_id === "string" ? item.variant_id : "";
    if (variantId && (color || size)) {
      return NextResponse.json({ error: "Choose either a product variant or legacy options, not both." }, { status: 400 });
    }
    const lineKey = JSON.stringify([item.product_id, variantId, color, size]);
    const existing = quantities.get(lineKey);
    const quantity = (existing?.quantity ?? 0) + (item.quantity as number);
    if (quantity > 100) {
      return NextResponse.json({ error: "A product quantity cannot exceed 100." }, { status: 400 });
    }
    quantities.set(lineKey, {
      product_id: item.product_id,
      quantity,
      ...(variantId ? { variant_id: variantId } : {}),
      ...(color ? { color } : {}),
      ...(size ? { size } : {}),
    });
  }

  const { url, publishableKey } = getSupabaseEnv();
  const supabase = createSupabaseClient(url, publishableKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: authData, error: authError } = await supabase.auth.getUser(token);
  const user = authData.user;
  if (authError || !user) {
    return NextResponse.json({ error: "Your session expired. Sign in again." }, { status: 401 });
  }
  if (
    user.user_metadata.account_role !== "buyer" ||
    user.user_metadata.account_verified !== true ||
    !user.email_confirmed_at ||
    !user.email
  ) {
    return NextResponse.json({ error: "A verified shopper account is required." }, { status: 403 });
  }

  const reference = `spm_${randomUUID().replaceAll("-", "")}`;
  const { data: orderId, error: createError } = await supabase.rpc("create_checkout_order", {
    p_items: [...quantities.values()],
    p_delivery_address: address,
    p_paystack_reference: reference,
  });
  if (createError || typeof orderId !== "string") {
    console.error("Unable to create mobile checkout order.", createError);
    return NextResponse.json({ error: "Your order could not be prepared. Check product availability and try again." }, { status: 409 });
  }

  const { data: order, error: orderError } = await supabase
    .from("orders")
    .select("total_kobo,currency")
    .eq("id", orderId)
    .eq("buyer_id", user.id)
    .maybeSingle();
  const amountKobo = Number(order?.total_kobo);
  if (
    orderError ||
    !order ||
    order.currency !== "NGN" ||
    !Number.isSafeInteger(amountKobo) ||
    amountKobo < 1
  ) {
    console.error("Unable to read the mobile checkout order total.", orderError);
    const { error } = await supabase.rpc("fail_checkout_payment", {
      p_reference: reference,
      p_reason: "Checkout could not be prepared.",
    });
    if (error) console.error("Unable to close mobile checkout order.", error);
    return NextResponse.json(
      { error: "Your order total could not be verified. Check My orders before retrying.", reference, orderId },
      { status: 500 },
    );
  }

  try {
    const authorizationUrl = await initializePaystackTransaction({
      email: user.email,
      amountKobo,
      reference,
      orderId,
      mobile: true,
    });
    return NextResponse.json({ authorizationUrl, reference, orderId });
  } catch (error) {
    console.error("Unable to initialize mobile Paystack checkout.", error);
    if (error instanceof PaystackApiError && (error.definitive || error.configurationError)) {
      const { error: failError } = await supabase.rpc("fail_checkout_payment", {
        p_reference: reference,
        p_reason: "Paystack could not initialize payment.",
      });
      if (failError) {
        console.error("Unable to close failed mobile checkout.", failError);
        return NextResponse.json(
          { error: "Checkout status is uncertain. Check My orders before retrying.", reference, orderId },
          { status: 503 },
        );
      }
      return NextResponse.json(
        { error: "Payment could not be started. Check the order status before retrying.", reference, orderId },
        { status: error.configurationError ? 503 : 502 },
      );
    }
    return NextResponse.json(
      { error: "Checkout may have started. Check the payment status before retrying.", reference, orderId },
      { status: 502 },
    );
  }
}
