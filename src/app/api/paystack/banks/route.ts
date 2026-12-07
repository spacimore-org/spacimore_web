import { NextResponse } from "next/server";
import { getPaystackBanks } from "@/lib/payments/paystack";

export async function GET() {
  try {
    const banks = await getPaystackBanks();
    return NextResponse.json({ banks }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return NextResponse.json(
      { error: "Bank list is temporarily unavailable. Please try again." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
