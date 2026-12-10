"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Home,
  Box,
  Compass,
  FolderKanban,
  Plus,
  BookOpen,
  User,
  Sparkles,
  Lock,
} from "lucide-react";
import { ForgeBrandTitle } from "@/components/effects/ForgeBrandTitle";

const RAIL_ITEMS = [
  { href: "/", label: "Home", icon: Home },
  { href: "/studio", label: "Studio", icon: Box },
  { href: "/explore", label: "Explore", icon: Compass },
  { href: "/models", label: "My Models", icon: FolderKanban },
];

export function AppSidebar() {
  const pathname = usePathname();
  const [engineOnline, setEngineOnline] = useState<boolean | null>(null);
  const [credits, setCredits] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/health")
      .then((r) => r.json())
      .then((data) => {
        if (active) setEngineOnline(Boolean(data?.providers?.engine?.configured));
      })
      .catch(() => {
        if (active) setEngineOnline(false);
      });

    fetch("/api/account")
      .then((r) => r.json())
      .then((data) => {
        if (active && typeof data?.account?.credits === "number") {
          setCredits(data.account.credits);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [pathname]);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  return (
    <>
      {/* Desktop Fixed Left Sidebar (~260px) */}
      <aside
        aria-label="Workspace sidebar"
        className="fixed inset-y-0 left-0 z-40 hidden w-[260px] border-r border-white/[0.08] bg-[#0a0a0a] lg:flex"
      >
        {/* Far-left narrow icon rail */}
        <div className="flex w-[52px] shrink-0 flex-col items-center justify-between border-r border-white/[0.06] py-4">
          <div className="flex flex-col items-center gap-2.5">
            {RAIL_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  title={item.label}
                  aria-label={item.label}
                  className={`flex h-9 w-9 items-center justify-center rounded-xl transition ${
                    active
                      ? "bg-white/[0.14] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]"
                      : "bg-white/[0.04] text-[#8a8a93] hover:bg-white/[0.09] hover:text-white"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </Link>
              );
            })}
          </div>

          <div className="flex flex-col items-center gap-2.5">
            <Link
              href="/docs"
              title="Docs"
              aria-label="Documentation"
              className={`flex h-9 w-9 items-center justify-center rounded-xl transition ${
                isActive("/docs")
                  ? "bg-white/[0.14] text-white"
                  : "bg-white/[0.04] text-[#8a8a93] hover:bg-white/[0.09] hover:text-white"
              }`}
            >
              <BookOpen className="h-4 w-4" />
            </Link>
            <Link
              href="/account"
              title="Account"
              aria-label="Account"
              className={`flex h-9 w-9 items-center justify-center rounded-xl transition ${
                isActive("/account")
                  ? "bg-white/[0.14] text-white"
                  : "bg-white/[0.04] text-[#8a8a93] hover:bg-white/[0.09] hover:text-white"
              }`}
            >
              <User className="h-4 w-4" />
            </Link>
          </div>
        </div>

        {/* Sidebar content column */}
        <div className="flex flex-1 flex-col justify-between px-3.5 py-4">
          {/* Top section */}
          <div>
            <Link
              href="/"
              className="flex items-center gap-2.5 px-1 py-1 text-white"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-white/[0.06]">
                <Box className="h-3.5 w-3.5 text-white" />
              </span>
              <ForgeBrandTitle size="sm" />
            </Link>

            <Link
              href="/studio"
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-white/[0.1] bg-[#161619] px-3 py-2.5 text-sm font-medium text-white transition hover:border-white/[0.2] hover:bg-[#1e1e23]"
            >
              <Plus className="h-4 w-4" />
              <span>New model</span>
            </Link>

            {/* Primary Navigation List */}
            <nav className="mt-5 space-y-1">
              {RAIL_ITEMS.map((item) => {
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center justify-between rounded-lg px-2.5 py-2 text-[13px] font-medium transition ${
                      active
                        ? "bg-white/[0.09] text-white"
                        : "text-[#8a8a93] hover:bg-white/[0.04] hover:text-white"
                    }`}
                  >
                    <span>{item.label}</span>
                  </Link>
                );
              })}
              <Link
                href="/docs"
                className={`flex items-center justify-between rounded-lg px-2.5 py-2 text-[13px] font-medium transition ${
                  isActive("/docs")
                    ? "bg-white/[0.09] text-white"
                    : "text-[#8a8a93] hover:bg-white/[0.04] hover:text-white"
                }`}
              >
                <span>Docs</span>
              </Link>
            </nav>

            {/* Tools & Engine Status */}
            <div className="mt-5 rounded-xl border border-white/[0.06] bg-[#111113] p-3">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[#8a8a93]">Engine</span>
                <span className="inline-flex items-center gap-1.5 font-medium text-white">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      engineOnline === null
                        ? "bg-zinc-500"
                        : engineOnline
                          ? "bg-emerald-400"
                          : "bg-amber-500"
                    }`}
                  />
                  {engineOnline === null
                    ? "Checking"
                    : engineOnline
                      ? "Ready"
                      : "Offline"}
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between border-t border-white/[0.06] pt-2 text-[11px]">
                <span className="text-[#8a8a93]">Image to 3D</span>
                <span className="text-emerald-400">Live</span>
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#5c5c64]">
                <span className="inline-flex items-center gap-1">
                  <Lock className="h-2.5 w-2.5" />
                  Text, Texture, Rig
                </span>
                <span>Soon</span>
              </div>
            </div>
          </div>

          {/* Bottom section matching reference */}
          <div className="space-y-3 pt-4">
            {credits !== null && (
              <div className="flex items-center justify-between px-1 text-[11px] text-[#8a8a93]">
                <span>Credits</span>
                <span className="font-mono text-white">{credits}</span>
              </div>
            )}

            <Link
              href="/pricing"
              className="flex items-center justify-between rounded-xl bg-gradient-to-r from-[#3b82f6] via-[#6366f1] to-[#8b5cf6] px-3 py-2 text-xs font-semibold text-white shadow-[0_6px_24px_rgba(99,102,241,0.3)] transition hover:brightness-110"
            >
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5" />
                Pricing
              </span>
              <span className="rounded-md bg-white/20 px-1.5 py-0.5 text-[10px] font-medium">
                Plans
              </span>
            </Link>

            <div className="px-1">
              <Link
                href="/docs"
                className="text-xs text-[#8a8a93] transition hover:text-white"
              >
                Contact us
              </Link>
            </div>

            <Link
              href="/account"
              className="block w-full rounded-xl bg-white py-2.5 text-center text-xs font-semibold text-[#0a0a0a] transition hover:bg-white/90"
            >
              Sign up
            </Link>

            <p className="text-center text-[11px] text-[#8a8a93]">
              Already have an account?{" "}
              <Link
                href="/account"
                className="font-medium text-white underline decoration-white/30 underline-offset-2 hover:decoration-white"
              >
                Log in
              </Link>
            </p>
          </div>
        </div>
      </aside>

      {/* Mobile Compact Header + Bottom Bar */}
      <div className="flex items-center justify-between border-b border-white/[0.08] bg-[#0a0a0a] px-4 py-3 lg:hidden">
        <Link href="/" className="flex items-center gap-2 text-white">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-white/[0.06]">
            <Box className="h-3.5 w-3.5" />
          </span>
          <ForgeBrandTitle size="sm" />
        </Link>
        <div className="flex items-center gap-2">
          <Link
            href="/pricing"
            className="rounded-lg bg-gradient-to-r from-[#3b82f6] to-[#8b5cf6] px-2.5 py-1.5 text-[11px] font-semibold text-white"
          >
            Pricing
          </Link>
          <Link
            href="/studio"
            className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#0a0a0a]"
          >
            <Plus className="h-3.5 w-3.5" />
            New model
          </Link>
        </div>
      </div>

      <nav
        aria-label="Mobile navigation"
        className="fixed right-0 bottom-0 left-0 z-40 flex items-center justify-around border-t border-white/[0.08] bg-[#0a0a0a]/95 px-2 py-2 backdrop-blur-lg lg:hidden"
      >
        {RAIL_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center gap-1 rounded-lg px-3 py-1 text-[10px] font-medium ${
                active ? "text-white" : "text-[#8a8a93]"
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </Link>
          );
        })}
        <Link
          href="/account"
          className={`flex flex-col items-center gap-1 rounded-lg px-3 py-1 text-[10px] font-medium ${
            isActive("/account") ? "text-white" : "text-[#8a8a93]"
          }`}
        >
          <User className="h-4 w-4" />
          <span>Account</span>
        </Link>
      </nav>
    </>
  );
}
