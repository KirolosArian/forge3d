"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, Lock, AlertTriangle, CreditCard } from "lucide-react";
import { MaskHeading } from "@/components/effects/AnimatedText";

const PLANS = [
  {
    id: "free",
    name: "Starter",
    price: "$0",
    cadence: "forever",
    description: "Try Image-to-3D generation and inspect exported meshes.",
    priceId: "",
    features: [
      "Image-to-3D generation (when Modal engine is active)",
      "Interactive 3D Orbit & Wireframe Viewer",
      "GLB, OBJ, and STL export",
    ],
  },
  {
    id: "pro",
    name: "Pro",
    price: "$19",
    cadence: "/ month",
    description: "For 3D artists and developers creating production assets.",
    priceId: "price_pro_monthly",
    highlighted: true,
    features: [
      "Higher monthly generation credits",
      "Priority Modal GPU queue",
      "60k polygon high-detail mesh targets",
      "Commercial asset usage rights",
    ],
  },
  {
    id: "studio",
    name: "Studio",
    price: "$59",
    cadence: "/ month",
    description: "For teams needing dedicated throughput and API access.",
    priceId: "price_studio_monthly",
    features: [
      "Team credit pool",
      "Dedicated Modal GPU concurrency",
      "Programmatic /api/jobs integration",
      "Priority support",
    ],
  },
];

const CREDIT_PACKS = [
  { id: "pack_100", credits: 100, price: "$9", priceId: "price_credits_100" },
  { id: "pack_500", credits: 500, price: "$39", priceId: "price_credits_500" },
  { id: "pack_2000", credits: 2000, price: "$129", priceId: "price_credits_2000" },
];

export default function PricingPage() {
  const [paymentsConfigured, setPaymentsConfigured] = useState<boolean | null>(
    null
  );
  const [checkoutNotice, setCheckoutNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/health")
      .then((r) => r.json())
      .then((data) =>
        setPaymentsConfigured(Boolean(data?.providers?.payments?.configured))
      )
      .catch(() => setPaymentsConfigured(false));
  }, []);

  const handleCheckout = async (
    priceId: string,
    mode: "subscription" | "payment"
  ) => {
    if (!priceId) return;
    setBusyId(priceId);
    setCheckoutNotice(null);

    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ priceId, mode }),
      });
      const data = await res.json();
      setCheckoutNotice(
        data.error ||
          data.message ||
          "Checkout unavailable without payment provider keys."
      );
    } catch {
      setCheckoutNotice("Failed to reach /api/checkout.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-4 sm:px-6 sm:py-6">
      <div className="studio-panel rounded-[24px] p-6 sm:p-8">
        <span className="inline-block rounded-full bg-gradient-to-r from-[#3b82f6] to-[#8b5cf6] px-3 py-1 text-[11px] font-semibold text-white">
          Pricing
        </span>
        <MaskHeading>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-white">
            Simple plans for Image to 3D
          </h1>
        </MaskHeading>
        <p className="mt-1.5 max-w-xl text-sm text-[#8a8a93]">
          All plans cover our live Image-to-3D pipeline. Text to 3D, Texturing,
          Remesh, and Rigging are coming soon.
        </p>
      </div>

      {paymentsConfigured === false && (
        <div className="mt-5 flex items-start gap-3 rounded-[20px] border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <div>
            <p className="font-semibold text-white">
              Payments offline (Stripe keys not configured)
            </p>
            <p className="mt-0.5 text-[#c7bfb2]">
              Set <code className="text-white">STRIPE_SECRET_KEY</code> and{" "}
              <code className="text-white">STRIPE_WEBHOOK_SECRET</code> to
              enable live checkout. Without a payment key, checkout never grants
              credits or upgrades.
            </p>
          </div>
        </div>
      )}

      {checkoutNotice && (
        <div
          role="status"
          className="studio-panel mt-4 rounded-2xl px-4 py-3 text-center text-xs text-amber-300"
        >
          {checkoutNotice}
        </div>
      )}

      <div className="mt-6 grid gap-5 lg:grid-cols-3">
        {PLANS.map((plan) => (
          <div
            key={plan.id}
            className={`studio-panel flex flex-col rounded-[20px] p-6 ${
              plan.highlighted ? "border-indigo-500/50" : ""
            }`}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-white">{plan.name}</h2>
              {plan.highlighted && (
                <span className="rounded-full bg-gradient-to-r from-[#3b82f6] to-[#8b5cf6] px-2.5 py-0.5 text-[10px] font-semibold text-white">
                  Popular
                </span>
              )}
            </div>

            <div className="mt-4 flex items-baseline gap-1.5">
              <span className="text-4xl font-semibold text-white">
                {plan.price}
              </span>
              <span className="text-xs text-[#8a8a93]">{plan.cadence}</span>
            </div>

            <p className="mt-2.5 text-xs leading-relaxed text-[#8a8a93]">
              {plan.description}
            </p>

            <ul className="mt-6 flex-1 space-y-2.5 border-t border-white/[0.08] pt-5">
              {plan.features.map((feat) => (
                <li
                  key={feat}
                  className="flex items-start gap-2 text-xs text-[#d2d2d9]"
                >
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-white" />
                  <span>{feat}</span>
                </li>
              ))}
            </ul>

            {plan.priceId ? (
              <button
                type="button"
                disabled={busyId === plan.priceId}
                onClick={() => handleCheckout(plan.priceId, "subscription")}
                className={`mt-7 inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-xs font-semibold transition ${
                  paymentsConfigured === false
                    ? "border border-white/[0.1] bg-[#1a1a1f] text-[#8a8a93] hover:text-white"
                    : "bg-white text-[#0a0a0a] hover:bg-white/90"
                }`}
              >
                {paymentsConfigured === false ? (
                  <Lock className="h-3.5 w-3.5" />
                ) : (
                  <CreditCard className="h-3.5 w-3.5" />
                )}
                <span>
                  {busyId === plan.priceId
                    ? "Checking..."
                    : paymentsConfigured === false
                      ? "Payments Offline"
                      : `Upgrade to ${plan.name}`}
                </span>
              </button>
            ) : (
              <Link
                href="/studio"
                className="mt-7 inline-flex w-full items-center justify-center rounded-xl bg-[#27272c] px-4 py-3 text-xs font-semibold text-white transition hover:bg-[#323238]"
              >
                Open Studio
              </Link>
            )}
          </div>
        ))}
      </div>

      <div className="mt-10">
        <h2 className="text-lg font-semibold text-white">Credit Top-Ups</h2>
        <p className="mt-1 text-xs text-[#8a8a93]">
          One-time credit packs stored server-side on your account.
        </p>

        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          {CREDIT_PACKS.map((pack) => (
            <div
              key={pack.id}
              className="studio-panel flex items-center justify-between rounded-[16px] p-5"
            >
              <div>
                <p className="text-base font-semibold text-white">
                  {pack.credits} Credits
                </p>
                <p className="text-xs text-[#8a8a93]">{pack.price} one-time</p>
              </div>
              <button
                type="button"
                disabled={busyId === pack.priceId}
                onClick={() => handleCheckout(pack.priceId, "payment")}
                className="rounded-full bg-[#2a2a2f] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#36363c]"
              >
                {paymentsConfigured === false ? "Offline" : "Buy"}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
