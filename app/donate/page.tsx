"use client";

import { useEffect, useState } from "react";

interface RazorpayPaymentSuccessPayload {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

interface RazorpayCheckoutOptions {
  key: string;
  amount: number;
  currency: string;
  order_id: string;
  name: string;
  description: string;
  image?: string;
  handler: (payload: RazorpayPaymentSuccessPayload) => void;
  modal: { ondismiss: () => void };
  theme: { color: string };
}

interface RazorpayWindow extends Window {
  Razorpay?: new (options: RazorpayCheckoutOptions) => {
    open: () => void;
    on: (event: string, callback: (payload: unknown) => void) => void;
  };
}

const CHECKOUT_SRC = "https://checkout.razorpay.com/v1/checkout.js";

export default function DonatePage() {
  const AMOUNTS = [100, 200]; // rupees
  const [loadingAmount, setLoadingAmount] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;

    if ((window as RazorpayWindow).Razorpay) return;

    const existingScript = document.querySelector<HTMLScriptElement>(`script[src="${CHECKOUT_SRC}"]`);
    if (existingScript) {
      existingScript.addEventListener("load", () => undefined);
      existingScript.addEventListener("error", () => setError("Unable to load Razorpay checkout library."));
      return;
    }

    const script = document.createElement("script");
    script.src = CHECKOUT_SRC;
    script.async = true;
    script.onerror = () => setError("Unable to load Razorpay checkout library.");
    document.body.appendChild(script);
  }, []);

  async function handleDonate(amountRupees: number) {
    setError(null);
    setMessage(null);

    if (typeof window === "undefined" || !(window as RazorpayWindow).Razorpay) {
      setError("Payment library is still loading; please try again in a moment.");
      return;
    }

    const amountInPaise = Math.round(amountRupees * 100);
    setLoadingAmount(amountRupees);

    try {
      const createRes = await fetch("/api/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: amountInPaise, currency: "INR", receipt: `donation_fixed_${amountRupees}_${Date.now()}` }),
      });

      const createData = await createRes.json();
      if (!createRes.ok) {
        const errorMessage = typeof createData?.error === "string" ? createData.error : "Unable to create donation order.";
        throw new Error(errorMessage);
      }

      const orderResult = createData as { order_id: string; amount: number; currency: string };
      const keyId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
      if (!keyId) throw new Error("Payment configuration is not available.");

      const options: RazorpayCheckoutOptions = {
        key: keyId,
        amount: orderResult.amount,
        currency: orderResult.currency,
        order_id: orderResult.order_id,
        name: "Party Time",
        description: `Donation (₹${amountRupees})`,
        image: "/icon-192.png",
        handler: async (payload: RazorpayPaymentSuccessPayload) => {
          setLoadingAmount(amountRupees);
          setError(null);
          setMessage(null);
          try {
            const verifyRes = await fetch("/api/verify-payment", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(payload),
            });

            const verifyData = (await verifyRes.json()) as { success?: boolean; error?: string };
            if (!verifyRes.ok || !verifyData.success) throw new Error(verifyData.error ?? "Payment verification failed.");

            setMessage("Thank you — your donation was successful.");
          } catch (verifyError) {
            setError(verifyError instanceof Error ? verifyError.message : "Payment verification failed.");
          } finally {
            setLoadingAmount(null);
          }
        },
        modal: { ondismiss: () => setMessage("Donation cancelled.") },
        theme: { color: "#8b5cf6" },
      };

      const razorpayClass = (window as RazorpayWindow).Razorpay;
      if (!razorpayClass) throw new Error("Razorpay checkout is not available.");

      const razorpay = new razorpayClass(options);
      razorpay.on("payment.failed", (failure: unknown) => {
        setLoadingAmount(null);
        const failurePayload = failure as { error?: { description?: string } };
        setError(failurePayload.error?.description ?? "Payment failed. Please try again.");
      });

      razorpay.open();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to start the donation flow.");
      setLoadingAmount(null);
    }
  }

  return (
    <main className="mx-auto max-w-2xl p-6">
      <section className="rounded-3xl border border-white/10 bg-white/5 p-6 shadow-2xl shadow-black/20 backdrop-blur-xl">
        <div className="mb-5">
          <p className="text-sm font-semibold uppercase tracking-[0.24em] text-violet-300">Quick Donate</p>
          <h1 className="mt-2 text-2xl font-bold text-white">Donate</h1>
        </div>

        <p className="mb-6 text-sm leading-6 text-white/70">Choose an amount below to open the secure Razorpay checkout.</p>

        <div className="mb-6 flex gap-4">
          {AMOUNTS.map((amt) => {
            const isBig = amt === 200;
            const loading = loadingAmount === amt;
            return (
              <button
                key={amt}
                type="button"
                onClick={() => handleDonate(amt)}
                disabled={loadingAmount !== null && !loading}
                aria-label={`Donate ${amt} rupees`}
                className={`inline-flex items-center gap-3 rounded-2xl px-6 py-3 text-sm font-semibold transition focus:outline-none ${
                  isBig
                    ? "h-14 bg-gradient-to-r from-pink-500 to-violet-500 text-white shadow-lg hover:from-pink-600 hover:to-violet-600"
                    : "h-12 bg-violet-700/70 text-white hover:bg-violet-600"
                } disabled:cursor-not-allowed disabled:opacity-60`}
              >
                <span className="text-lg">😊</span>
                <span>{loading ? "Opening…" : `Donate ₹${amt}`}</span>
                {isBig ? <span className="ml-2 text-xs opacity-90">Popular</span> : null}
              </button>
            );
          })}
        </div>

        {error ? <p className="rounded-2xl bg-red-500/10 px-4 py-3 text-sm text-red-200">{error}</p> : null}
        {message ? <p className="rounded-2xl bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">{message}</p> : null}
      </section>
    </main>
  );
}
