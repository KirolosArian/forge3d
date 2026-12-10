"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  User,
  Coins,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  XCircle,
} from "lucide-react";
import { AnimatedNumber, MaskHeading } from "@/components/effects/AnimatedText";
import type { ProviderStatus } from "@/lib/providers";
import type { ServerAccountState } from "@/lib/store";

export default function AccountPage() {
  const [account, setAccount] = useState<ServerAccountState | null>(null);
  const [providers, setProviders] = useState<ProviderStatus | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [emailInput, setEmailInput] = useState("");

  useEffect(() => {
    fetch("/api/account")
      .then((r) => r.json())
      .then((data) => {
        if (data.account) setAccount(data.account);
      })
      .catch(() => {});

    fetch("/api/health")
      .then((r) => r.json())
      .then((data) => {
        if (data.providers) setProviders(data.providers);
      })
      .catch(() => {});
  }, []);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthNotice(null);
    const res = await fetch("/api/account", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "signin", email: emailInput }),
    });
    const data = await res.json();
    setAuthNotice(data.error || "Sign-in provider ready.");
  };

  const providerRows = providers
    ? [
        { label: "3D Engine (Modal)", status: providers.engine },
        { label: "Authentication", status: providers.auth },
        { label: "Database (Postgres)", status: providers.database },
        { label: "Object Storage", status: providers.storage },
        { label: "Payments (Stripe)", status: providers.payments },
      ]
    : [];

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-4 sm:px-6 sm:py-6">
      <div className="studio-panel rounded-[24px] p-6 sm:p-8">
        <MaskHeading>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Account
          </h1>
        </MaskHeading>
        <p className="mt-1 text-sm text-[#8a8a93]">
          Sign in, server-side credit balance, and provider connection status.
        </p>
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-12">
        <div className="studio-panel rounded-[20px] p-6 lg:col-span-7">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.1] bg-white/[0.04] text-white">
              <User className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-white">
                {account?.signedIn ? account.email : "Guest Session"}
              </h2>
              <p className="text-xs text-[#8a8a93]">
                Plan:{" "}
                <span className="text-white">{account?.plan ?? "Free"}</span>
              </p>
            </div>
          </div>

          <form onSubmit={handleSignIn} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="account-email"
                className="mb-1.5 block text-xs text-[#8a8a93]"
              >
                Email address
              </label>
              <input
                id="account-email"
                type="email"
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="you@domain.com"
                required
                className="w-full rounded-xl border border-white/[0.1] bg-[#0a0a0c] px-3.5 py-2.5 text-sm text-white placeholder-[#5c5c64] outline-none focus:border-white/30"
              />
            </div>

            <button
              type="submit"
              className="w-full rounded-xl bg-white py-2.5 text-xs font-semibold text-[#0a0a0a] transition hover:bg-white/90"
            >
              Continue with Email
            </button>

            {authNotice && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                <span>{authNotice}</span>
              </div>
            )}
          </form>

          <div className="mt-5 flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#0a0a0c] p-3 text-xs text-[#8a8a93]">
            <ShieldCheck className="h-4 w-4 shrink-0 text-white" />
            <span>
              Credits are stored strictly server-side and never written to
              cookies.
            </span>
          </div>
        </div>

        <div className="studio-panel flex flex-col justify-between rounded-[20px] p-6 lg:col-span-5">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-[#8a8a93]">
                Server Credit Balance
              </span>
              <Coins className="h-4 w-4 text-amber-400" />
            </div>
            <p className="mt-4 text-5xl font-semibold text-white">
              <AnimatedNumber value={account ? account.credits : 0} />
            </p>
            <p className="mt-2 text-xs text-[#8a8a93]">
              Credits are granted only through verified server-side Stripe
              checkout webhooks.
            </p>
          </div>

          <Link
            href="/pricing"
            className="mt-6 inline-flex items-center justify-center rounded-xl bg-[#27272c] px-4 py-2.5 text-xs font-medium text-white hover:bg-[#323238]"
          >
            View Plans &amp; Top-Ups
          </Link>
        </div>
      </div>

      <div className="studio-panel mt-6 rounded-[20px] p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-white">
              Provider Keys Status
            </h2>
            <p className="mt-0.5 text-xs text-[#8a8a93]">
              Configured centrally via environment variables in{" "}
              <code className="text-white">lib/providers.ts</code>.
            </p>
          </div>
          <Link
            href="/docs"
            className="rounded-full bg-[#2a2a2f] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#34343a]"
          >
            Read Docs
          </Link>
        </div>

        <div className="mt-4 divide-y divide-white/[0.07]">
          {providerRows.map((row) => (
            <div
              key={row.label}
              className="flex flex-col justify-between gap-2 py-3 sm:flex-row sm:items-center"
            >
              <div className="flex items-center gap-2.5">
                {row.status.configured ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                ) : (
                  <XCircle className="h-4 w-4 text-amber-400" />
                )}
                <span className="text-sm font-medium text-white">
                  {row.label}
                </span>
              </div>
              <span className="font-mono text-xs text-[#8a8a93]">
                {row.status.configured
                  ? "Configured"
                  : `Missing: ${row.status.missing.join(", ")}`}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
