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
  if (!keyId) {
    return NextResponse.json(
      { error: "Razorpay is not configured. Set RAZORPAY_KEY_ID in your environment variables." },
      { status: 500 }
    );
  }
  if (!keySecret) {
    return NextResponse.json(
      { error: "Razorpay secret is not configured. Set RAZORPAY_KEY_SECRET in your environment variables." },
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
    // In this Razorpay SDK, payment_capture is typed as a boolean.
    const order = (await razorpay.orders.create({
      amount,
      currency,
      receipt,
      payment_capture: true,
      notes: { purpose: "donation" },
    })) as unknown as RazorpayOrderResponse;

    return NextResponse.json({
      order_id: order.id,
      amount: order.amount,
      currency: order.currency,
    });
  } catch (error: unknown) {
    const err = error as { statusCode?: number; error_description?: string; error?: string; code?: string };
    const status = err.statusCode === 401 ? 401 : 500;

    console.error("[razorpay] Error details:", {
      statusCode: err.statusCode,
      code: err.code,
      error: err.error,
      error_description: err.error_description,
      fullError: JSON.stringify(error),
    });

    if (err.statusCode === 401) {
      console.error("[razorpay] 401 Auth failed. Check: RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in env vars");
    }

    return NextResponse.json(
      { error: err.error_description ?? err.error ?? "Unable to create Razorpay order." },
      { status }
    );
  }
}
