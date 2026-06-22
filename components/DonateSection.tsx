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
  modal: {
    ondismiss: () => void;
  };
  theme: {
    color: string;
  };
}

interface RazorpayWindow extends Window {
  Razorpay?: new (options: RazorpayCheckoutOptions) => {
    open: () => void;
    on: (event: string, callback: (payload: unknown) => void) => void;
  };
}

const CHECKOUT_SRC = "https://checkout.razorpay.com/v1/checkout.js";

export default function DonateSection() {
  const [amount, setAmount] = useState("10.00");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    if ((window as RazorpayWindow).Razorpay) {
      return;
    }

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

  async function handleDonate() {
    setError(null);
    setMessage(null);

    const value = Number(amount);
    if (!Number.isFinite(value) || value < 1) {
      setError("Please enter a donation amount of at least ₹1.00.");
      return;
    }

    if (typeof window === "undefined" || !(window as RazorpayWindow).Razorpay) {
      setError("Payment library is still loading; please try again in a moment.");
      return;
    }

    const amountInPaise = Math.round(value * 100);
    setLoading(true);

    try {
      const createRes = await fetch("/api/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: amountInPaise,
          currency: "INR",
          receipt: `donation_${Date.now()}`,
        }),
      });

      const createData = await createRes.json();

      if (!createRes.ok) {
        const errorMessage = typeof createData?.error === "string" ? createData.error : "Unable to create donation order.";
        throw new Error(errorMessage);
      }

      const orderResult = createData as { order_id: string; amount: number; currency: string };
      const keyId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
      if (!keyId) {
        throw new Error("Payment configuration is not available.");
      }

      const options: RazorpayCheckoutOptions = {
        key: keyId,
        amount: orderResult.amount,
        currency: orderResult.currency,
        order_id: orderResult.order_id,
        name: "Party Time",
        description: "Donation to Party Time",
        image: "/icon-192.png",
        handler: async (payload: RazorpayPaymentSuccessPayload) => {
          setLoading(true);
          setError(null);
          setMessage(null);

          try {
            const verifyRes = await fetch("/api/verify-payment", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(payload),
            });

            const verifyData = (await verifyRes.json()) as { success?: boolean; error?: string };
            if (!verifyRes.ok || !verifyData.success) {
              throw new Error(verifyData.error ?? "Payment verification failed.");
            }

            setMessage("Thank you! Your donation was successful.");
          } catch (verifyError) {
            setError(verifyError instanceof Error ? verifyError.message : "Payment verification failed.");
          } finally {
            setLoading(false);
          }
        },
        modal: {
          ondismiss: () => {
            setLoading(false);
            setMessage("Donation cancelled.");
          },
        },
        theme: { color: "#8b5cf6" },
      };

      const razorpayClass = (window as RazorpayWindow).Razorpay;
      if (!razorpayClass) {
        throw new Error("Razorpay checkout is not available.");
      }

      const razorpay = new razorpayClass(options);
      razorpay.on("payment.failed", (failure: unknown) => {
        setLoading(false);
        const failurePayload = failure as { error?: { description?: string } };
        setError(failurePayload.error?.description ?? "Payment failed. Please try again.");
      });

      razorpay.open();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to start the donation flow.");
      setLoading(false);
    }
  }

  return (
    <section className="rounded-3xl border border-white/10 bg-white/5 p-6 shadow-2xl shadow-black/20 backdrop-blur-xl">
      <div className="mb-5 flex items-center justify-between gap-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.24em] text-violet-300">Support the app</p>
          <h2 className="mt-2 text-2xl font-bold text-white">Donate to Party Time</h2>
        </div>
        <span className="rounded-2xl bg-violet-500/10 px-3 py-1 text-xs font-semibold uppercase text-violet-200 ring-1 ring-violet-200/10">
          Razorpay
        </span>
      </div>

      <p className="mb-6 text-sm leading-6 text-white/70">
        Keep Party Time running and add new features. Enter an amount in rupees and click Donate to open the secure Razorpay checkout.
      </p>

      <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_auto]">
        <label className="block text-sm font-medium text-white/80">
          Donation amount (₹)
          <input
            type="number"
            min="1"
            step="0.5"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            className="mt-2 w-full rounded-2xl border border-white/10 bg-slate-950/80 px-4 py-3 text-white outline-none transition focus:border-violet-400 focus:ring-2 focus:ring-violet-500/20"
          />
        </label>
        <button
          type="button"
          onClick={handleDonate}
          disabled={loading}
          className="inline-flex h-14 items-center justify-center rounded-2xl bg-violet-500 px-6 text-sm font-semibold text-white transition hover:bg-violet-400 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? "Opening checkout…" : "Donate now"}
        </button>
      </div>

      {error ? <p className="rounded-2xl bg-red-500/10 px-4 py-3 text-sm text-red-200">{error}</p> : null}
      {message ? <p className="rounded-2xl bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">{message}</p> : null}
    </section>
  );
}
