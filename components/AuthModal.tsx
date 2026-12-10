"use client";

import React, { useState } from "react";
import { Loader2, Mail, Sparkles, X } from "lucide-react";
import { useAppShell } from "./AppShellContext";
import { MagneticButton, SpatialSurface } from "./SpatialPrimitives";
import type { UserAccount } from "@/lib/types";

export default function AuthModal() {
  const { authModalOpen, setAuthModalOpen, setAccount, showToast } =
    useAppShell();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!authModalOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: mode, email, name }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? "Sign-in failed.");
        return;
      }
      setAccount(data.account as UserAccount);
      setAuthModalOpen(false);
      showToast(
        mode === "signup"
          ? `Welcome to Forge3D, ${(data.account as UserAccount).name}!`
          : `Signed in as ${(data.account as UserAccount).email}`
      );
    } catch {
      setError("Network error while signing in.");
    } finally {
      setBusy(false);
    }
  };

  const handleOAuth = async (provider: "google" | "github") => {
    setError(null);
    try {
      const res = await fetch(`/api/auth?oauth=${provider}`);
      const data = await res.json();
      if (data.configured && data.url) {
        window.location.assign(data.url);
        return;
      }
      setError(
        data.message ??
          `${provider} login is ready to connect once OAuth keys are added to .env.local.`
      );
    } catch {
      setError("Could not start OAuth login.");
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sign in to Forge3D"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
    >
      <SpatialSurface
        tiltStrength={4}
        clickRipple={false}
        className="w-full max-w-md rounded-3xl p-6 animate-shutter"
      >
        <div className="flex items-center justify-between mb-4 z-layer-1">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#f5b963]" />
            <h2 className="text-lg font-bold text-white">
              {mode === "signin" ? "Sign in to Forge3D" : "Create your account"}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setAuthModalOpen(false)}
            aria-label="Close sign in dialog"
            className="rounded-lg p-1.5 text-[#94a3b8] hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="text-xs text-[#94a3b8] mb-5 z-layer-1">
          Save your 3D models, manage your credits, and generate API keys.
        </p>

        <div className="grid grid-cols-2 gap-2.5 mb-4 z-layer-1">
          <button
            type="button"
            onClick={() => handleOAuth("google")}
            className="rounded-xl border border-white/15 bg-black/40 py-2 text-xs font-medium text-white hover:border-white/35 cursor-pointer"
          >
            Continue with Google
          </button>
          <button
            type="button"
            onClick={() => handleOAuth("github")}
            className="rounded-xl border border-white/15 bg-black/40 py-2 text-xs font-medium text-white hover:border-white/35 cursor-pointer"
          >
            Continue with GitHub
          </button>
        </div>

        <div className="relative my-4 flex items-center justify-center">
          <span className="border-t border-white/10 w-full" />
          <span className="bg-[#060912] px-3 text-[11px] text-[#94a3b8] uppercase">
            or with email
          </span>
          <span className="border-t border-white/10 w-full" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 z-layer-1">
          {mode === "signup" && (
            <div>
              <label className="block text-xs text-[#cbd5e1] mb-1">
                Your Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Alex Morgan"
                className="w-full rounded-xl border border-white/15 bg-black/45 px-3 py-2 text-sm text-white placeholder:text-white/30"
              />
            </div>
          )}

          <div>
            <label className="block text-xs text-[#cbd5e1] mb-1">
              Email Address
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@studio.com"
              className="w-full rounded-xl border border-white/15 bg-black/45 px-3 py-2 text-sm text-white placeholder:text-white/30"
            />
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-xl border border-amber-400/40 bg-amber-950/40 px-3 py-2 text-xs text-[#ffd89b]"
            >
              {error}
            </p>
          )}

          <MagneticButton
            type="submit"
            disabled={busy}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#f5b963] to-[#ffd89b] py-2.5 text-sm font-bold text-[#05070e] cursor-pointer disabled:opacity-50"
          >
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Mail className="h-4 w-4" />
            )}
            {mode === "signin" ? "Sign In" : "Create Free Account"}
          </MagneticButton>
        </form>

        <p className="mt-4 text-center text-xs text-[#94a3b8]">
          {mode === "signin" ? (
            <>
              New to Forge3D?{" "}
              <button
                type="button"
                onClick={() => setMode("signup")}
                className="text-[#f5b963] hover:underline cursor-pointer"
              >
                Create an account
              </button>
            </>
          ) : (
            <>
              Already have an account?{" "}
              <button
                type="button"
                onClick={() => setMode("signin")}
                className="text-[#f5b963] hover:underline cursor-pointer"
              >
                Sign in
              </button>
            </>
          )}
        </p>
      </SpatialSurface>
    </div>
  );
}
