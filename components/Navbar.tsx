"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Coins, Menu, Sparkles, User, X } from "lucide-react";
import { useAppShell } from "./AppShellContext";
import { SpatialSurface } from "./SpatialPrimitives";

const NAV_LINKS = [
  { href: "/", label: "Home" },
  { href: "/studio", label: "Studio" },
  { href: "/explore", label: "Explore" },
  { href: "/assets", label: "My Models" },
  { href: "/pricing", label: "Pricing" },
  { href: "/docs", label: "API & Docs" },
];

export default function Navbar() {
  const pathname = usePathname();
  const { account, services, setAuthModalOpen } = useAppShell();
  const [mobileOpen, setMobileOpen] = useState(false);

  const modalReady = Boolean(services?.modal.configured);

  return (
    <header className="sticky top-0 z-40 px-3 pt-3 sm:px-6 pointer-events-none">
      <div className="mx-auto max-w-[1560px] pointer-events-auto">
        <SpatialSurface
          tiltStrength={2.2}
          clickRipple={false}
          className="rounded-2xl px-4 py-2.5 flex items-center justify-between gap-3"
        >
          {/* Brand Mark */}
          <Link href="/" className="flex items-center gap-2.5 group z-layer-1">
            <div className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-[#f5b963]/50 bg-[#f5b963]/12 shadow-[0_0_24px_rgba(245,185,99,0.28)]">
              <svg
                viewBox="0 0 32 32"
                className="h-5 w-5 text-[#ffd89b] transition-transform duration-700 group-hover:rotate-90"
                fill="none"
                aria-hidden="true"
              >
                <circle
                  cx="16"
                  cy="16"
                  r="11.5"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeDasharray="5 3"
                />
                <polygon
                  points="16,6 24.5,16 16,26 7.5,16"
                  stroke="#67e8f9"
                  strokeWidth="1.6"
                />
                <circle cx="16" cy="16" r="2.6" fill="currentColor" />
              </svg>
            </div>
            <div>
              <span className="text-base font-bold tracking-tight text-white">
                Forge<span className="text-[#f5b963]">3D</span>
              </span>
              <span className="hidden xl:block text-[10px] text-[#94a3b8]">
                Spatial 3D Platform
              </span>
            </div>
          </Link>

          {/* Floating Navigation Dock (Desktop) */}
          <nav
            aria-label="Main navigation"
            className="hidden lg:flex items-center gap-1 rounded-full border border-white/10 bg-black/35 p-1 z-layer-1"
          >
            {NAV_LINKS.map((link) => {
              const active =
                link.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(link.href);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={active ? "page" : undefined}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-all ${
                    active
                      ? "bg-gradient-to-r from-[#f5b963]/28 to-[#67e8f9]/18 text-white border border-[#f5b963]/50 shadow-[0_0_22px_rgba(245,185,99,0.22)]"
                      : "text-[#94a3b8] hover:text-white border border-transparent"
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>

          {/* Right Controls */}
          <div className="flex items-center gap-2 z-layer-1">
            <Link
              href="/account?tab=connections"
              title="View Modal & service connections"
              className={`hidden sm:inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-mono transition-colors ${
                modalReady
                  ? "border-emerald-400/35 bg-emerald-950/40 text-emerald-200"
                  : "border-[#f5b963]/35 bg-[#f5b963]/10 text-[#ffd89b]"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  modalReady ? "bg-emerald-400 animate-beacon" : "bg-[#f5b963]"
                }`}
              />
              {modalReady ? "Engine Online" : "Engine Standby"}
            </Link>

            <Link
              href="/pricing"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/40 px-3 py-1.5 text-xs font-medium text-white hover:border-[#f5b963]/55 transition-colors"
              title="Available credits"
            >
              <Coins className="h-3.5 w-3.5 text-[#f5b963]" />
              <span>{account ? account.credits.toLocaleString() : "200"}</span>
              <span className="hidden sm:inline text-[#94a3b8]">credits</span>
            </Link>

            {account && !account.isGuest ? (
              <Link
                href="/account"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/40 px-3 py-1.5 text-xs font-medium text-white hover:border-white/35"
              >
                <User className="h-3.5 w-3.5 text-[#67e8f9]" />
                <span className="max-w-[96px] truncate">{account.name}</span>
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/40 px-3 py-1.5 text-xs font-medium text-white hover:border-white/35 cursor-pointer"
              >
                <User className="h-3.5 w-3.5 text-[#94a3b8]" />
                Sign In
              </button>
            )}

            <Link
              href="/studio"
              className="btn-future hidden md:inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#f5b963] to-[#ffd89b] px-3.5 py-1.5 text-xs font-bold text-[#05070e] shadow-[0_0_24px_rgba(245,185,99,0.32)]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Open Studio
            </Link>

            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="lg:hidden inline-flex items-center justify-center rounded-xl border border-white/15 bg-black/45 p-2 text-white cursor-pointer"
            >
              {mobileOpen ? (
                <X className="h-4 w-4" />
              ) : (
                <Menu className="h-4 w-4" />
              )}
            </button>
          </div>
        </SpatialSurface>

        {/* Mobile Menu Drawer */}
        {mobileOpen && (
          <SpatialSurface className="lg:hidden mt-2 rounded-2xl p-4 space-y-2 animate-shutter">
            <div className="grid grid-cols-2 gap-2">
              {NAV_LINKS.map((link) => {
                const active =
                  link.href === "/"
                    ? pathname === "/"
                    : pathname.startsWith(link.href);
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    onClick={() => setMobileOpen(false)}
                    className={`rounded-xl border px-3 py-2 text-xs font-medium ${
                      active
                        ? "border-[#f5b963]/45 bg-[#f5b963]/15 text-white"
                        : "border-white/10 bg-black/35 text-[#94a3b8]"
                    }`}
                  >
                    {link.label}
                  </Link>
                );
              })}
            </div>
            <div className="flex items-center gap-2 pt-2">
              <Link
                href="/account"
                onClick={() => setMobileOpen(false)}
                className="flex-1 rounded-xl border border-white/15 py-2 text-center text-xs text-white"
              >
                Account &amp; Credits
              </Link>
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  setAuthModalOpen(true);
                }}
                className="flex-1 rounded-xl bg-[#f5b963] py-2 text-center text-xs font-bold text-[#05070e] cursor-pointer"
              >
                {account && !account.isGuest ? "Switch Account" : "Sign In"}
              </button>
            </div>
          </SpatialSurface>
        )}
      </div>
    </header>
  );
}
