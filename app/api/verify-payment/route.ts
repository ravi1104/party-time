import crypto from "crypto";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const keySecret = process.env.RAZORPAY_KEY_SECRET;

function badRequest(message: string) {
  return NextResponse.json({ error: message }, { status: 400 });
}

export async function POST(request: Request) {
  if (!keySecret) {
    return NextResponse.json(
      { error: "Razorpay secret is not configured on the server." },
      { status: 500 }
    );
  }

  const body = await request.json().catch(() => ({}));
  const razorpayPaymentId = typeof body?.razorpay_payment_id === "string" ? body.razorpay_payment_id : "";
  const razorpayOrderId = typeof body?.razorpay_order_id === "string" ? body.razorpay_order_id : "";
  const razorpaySignature = typeof body?.razorpay_signature === "string" ? body.razorpay_signature : "";

  if (!razorpayPaymentId || !razorpayOrderId || !razorpaySignature) {
    return badRequest("Missing payment verification fields.");
  }

  const expectedSignature = crypto
    .createHmac("sha256", keySecret)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest("hex");

  // Constant-time comparison to avoid timing attacks
  const expectedBuffer = Buffer.from(expectedSignature, "utf8");
  const actualBuffer = Buffer.from(razorpaySignature, "utf8");
  const match =
    expectedBuffer.length === actualBuffer.length &&
    crypto.timingSafeEqual(expectedBuffer, actualBuffer);

  if (!match) {
    return NextResponse.json({ error: "Signature mismatch. Payment is not verified." }, { status: 400 });
  }

  return NextResponse.json({ success: true, razorpay_order_id: razorpayOrderId, razorpay_payment_id: razorpayPaymentId });
}
