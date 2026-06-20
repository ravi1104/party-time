import { NextResponse } from "next/server";
import Razorpay from "razorpay";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const keyId = process.env.RAZORPAY_KEY_ID;
const keySecret = process.env.RAZORPAY_KEY_SECRET;

interface RazorpayOrderResponse {
  id: string;
  amount: number;
  currency: string;
}

function badRequest(message: string) {
  return NextResponse.json({ error: message }, { status: 400 });
}

export async function POST(request: Request) {
  if (!keyId || !keySecret) {
    return NextResponse.json(
      { error: "Razorpay is not configured. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET." },
      { status: 500 }
    );
  }

  const body = await request.json().catch(() => ({}));
  const amount = Number(body?.amount);
  const currency = String(body?.currency ?? "INR").toUpperCase();
  const receipt = typeof body?.receipt === "string" && body.receipt.trim() ? body.receipt.trim() : `donation_${Date.now()}`;

  if (!Number.isFinite(amount) || amount < 100) {
    return badRequest("Donation amount must be at least 100 paise.");
  }

  if (!currency) {
    return badRequest("Currency is required.");
  }

  const razorpay = new Razorpay({ key_id: keyId, key_secret: keySecret });

  try {
    // Razorpay expects payment_capture as 1/0 in some SDK/runtime environments.
    const order = (await razorpay.orders.create({
      amount,
      currency,
      receipt,
      payment_capture: 1,
      notes: { purpose: "donation" },
    })) as unknown as RazorpayOrderResponse;

    return NextResponse.json({
      order_id: order.id,
      amount: order.amount,
      currency: order.currency,
    });
  } catch (error: unknown) {
    const err = error as { statusCode?: number; error_description?: string; error?: string };
    const status = err.statusCode === 401 ? 401 : 500;
    return NextResponse.json(
      { error: err.error_description ?? err.error ?? "Unable to create Razorpay order." },
      { status }
    );
  }
}
