import { NextResponse } from "next/server";
import { dispatchCustomerNotifications } from "@/lib/customer-notifications";

async function handleDispatch(request: Request) {
  const acceptedTokens = [
    process.env.CUSTOMER_NOTIFICATION_DISPATCH_TOKEN,
    process.env.CRON_SECRET,
  ].filter((value): value is string => Boolean(value));
  if (!acceptedTokens.length) {
    return NextResponse.json({ error: "Notification dispatch is not configured." }, { status: 503 });
  }
  if (!acceptedTokens.some((token) => request.headers.get("authorization") === `Bearer ${token}`)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  try {
    const result = await dispatchCustomerNotifications();
    if (result.failed) {
      return NextResponse.json(
        { error: "Some customer emails could not be delivered.", ...result },
        { status: 503 },
      );
    }
    return NextResponse.json(result);
  } catch (error) {
    console.error("Unable to dispatch customer email notifications.", error);
    return NextResponse.json({ error: "Notification dispatch failed." }, { status: 503 });
  }
}

export async function GET(request: Request) {
  return handleDispatch(request);
}

export async function POST(request: Request) {
  return handleDispatch(request);
}
