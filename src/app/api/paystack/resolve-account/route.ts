import { NextResponse } from "next/server";
import { PaystackApiError, resolvePaystackAccount } from "@/lib/payments/paystack";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Enter a valid bank account." }, { status: 400 });
  }

  if (
    !isRecord(body) ||
    typeof body.accountNumber !== "string" ||
    typeof body.bankCode !== "string" ||
    !/^\d{10}$/.test(body.accountNumber) ||
    !/^[A-Za-z0-9_-]{2,10}$/.test(body.bankCode)
  ) {
    return NextResponse.json(
      { error: "Enter a valid 10-digit account number and select a bank." },
      { status: 400 },
    );
  }

  try {
    const account = await resolvePaystackAccount(body.accountNumber, body.bankCode);
    return NextResponse.json({ accountName: account.accountName }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    if (error instanceof PaystackApiError && error.statusCode === 429) {
      return NextResponse.json(
        {
          error: "Paystack test mode has reached its daily bank lookup limit. Wait until the limit resets or configure a live Paystack key.",
        },
        { status: 429, headers: { "Cache-Control": "no-store" } },
      );
    }
    if (error instanceof PaystackApiError && error.definitive) {
      return NextResponse.json(
        { error: "We could not verify this account. Check the bank and account number." },
        { status: 422, headers: { "Cache-Control": "no-store" } },
      );
    }
    return NextResponse.json(
      { error: "Account verification is temporarily unavailable. Please try again." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
