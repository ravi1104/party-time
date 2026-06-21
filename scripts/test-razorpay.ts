#!/usr/bin/env node

/**
 * Test Razorpay credentials by attempting to create a test order.
 * Run with: npx ts-node scripts/test-razorpay.ts
 */

import Razorpay from "razorpay";

const keyId = process.env.RAZORPAY_KEY_ID;
const keySecret = process.env.RAZORPAY_KEY_SECRET;

console.log("🔍 Razorpay Credential Test\n");

if (!keyId) {
  console.error("❌ RAZORPAY_KEY_ID is not set");
  process.exit(1);
}

if (!keySecret) {
  console.error("❌ RAZORPAY_KEY_SECRET is not set");
  process.exit(1);
}

console.log("✓ RAZORPAY_KEY_ID:", keyId.substring(0, 10) + "...");
console.log("✓ RAZORPAY_KEY_SECRET: [hidden]\n");

async function test() {
  try {
    console.log("📡 Connecting to Razorpay API...");
    const razorpay = new Razorpay({ key_id: keyId, key_secret: keySecret });

    console.log("📝 Creating test order...");
    const order = await razorpay.orders.create({
      amount: 100,
      currency: "INR",
      receipt: `test_${Date.now()}`,
      payment_capture: true,
    });

    console.log("\n✅ SUCCESS! Razorpay credentials are valid.\n");
    console.log("Order created:", {
      order_id: order.id,
      amount: order.amount,
      currency: order.currency,
    });
  } catch (error: unknown) {
    const err = error as {
      statusCode?: number;
      error_description?: string;
      error?: string;
      code?: string;
      message?: string;
    };

    console.error("\n❌ FAILED! Razorpay test failed.\n");
    console.error("Error details:", {
      statusCode: err.statusCode,
      code: err.code,
      message: err.message,
      error: err.error,
      error_description: err.error_description,
    });

    if (err.statusCode === 401) {
      console.error("\n💡 Troubleshooting 401 errors:");
      console.error("  1. Verify KEY_ID and KEY_SECRET are from Razorpay dashboard");
      console.error("  2. Check they match your Razorpay account");
      console.error("  3. Confirm the account is active (not suspended)");
      console.error("  4. Try regenerating API keys in Razorpay dashboard");
    }

    process.exit(1);
  }
}

test().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
