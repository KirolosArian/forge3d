"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Box, Menu, X, Cpu, Coins } from "lucide-react";

const NAV_LINKS = [
  { href: "/", label: "Home" },
  { href: "/studio", label: "Studio" },
  { href: "/explore", label: "Explore" },
  { href: "/models", label: "My Models" },
  { href: "/pricing", label: "Pricing" },
  { href: "/docs", label: "Docs" },
];

export function Navbar() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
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

  return (
    <header className="fixed top-4 right-0 left-0 z-40 mx-auto max-w-7xl px-4 sm:px-6">
      <nav
        aria-label="Primary Navigation"
        className="glass-panel flex items-center justify-between rounded-2xl px-4 py-2.5 sm:px-5"
      >
        {/* Brand */}
        <Link
          href="/"
          className="group flex items-center gap-2.5 text-sm font-semibold tracking-tight text-[#f5f6f8]"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/15 bg-gradient-to-br from-[#36f0d8]/20 via-white/5 to-[#ff5d3a]/20 transition-transform duration-300 group-hover:scale-105">
            <Box className="h-4 w-4 text-[#36f0d8]" />
          </span>
          <span className="font-mono text-sm tracking-wider uppercase">
            Forge<span className="text-[#36f0d8]">3D</span>
          </span>
        </Link>

        {/* Desktop Links */}
        <div className="hidden items-center gap-1 md:flex">
          {NAV_LINKS.map((link) => {
            const active =
              link.href === "/"
                ? pathname === "/"
                : pathname.startsWith(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`rounded-xl px-3.5 py-1.5 text-sm font-medium transition-all duration-200 ${
                  active
                    ? "bg-white/12 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]"
                    : "text-[#9ba3b4] hover:bg-white/6 hover:text-white"
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </div>

        {/* Right Controls */}
        <div className="hidden items-center gap-2.5 md:flex">
          <div
            title={
              engineOnline
                ? "Modal GPU Engine connected"
                : "Modal GPU Engine not configured yet"
            }
            className="flex items-center gap-1.5 rounded-full border border-white/10 bg-black/30 px-3 py-1 text-xs text-[#9ba3b4]"
          >
            <Cpu className="h-3.5 w-3.5 text-[#9ba3b4]" />
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                engineOnline === null
                  ? "bg-zinc-500"
                  : engineOnline
                    ? "bg-[#36f0d8] shadow-[0_0_8px_#36f0d8]"
                    : "bg-[#ff5d3a]"
              }`}
            />
            <span>
              {engineOnline === null
                ? "Checking"
                : engineOnline
                  ? "Engine ready"
                  : "Engine offline"}
            </span>
          </div>

          <Link
            href="/account"
            className="flex items-center gap-1.5 rounded-xl border border-white/12 bg-white/5 px-3 py-1.5 text-xs font-medium text-[#f5f6f8] transition hover:border-white/25 hover:bg-white/10"
          >
            <Coins className="h-3.5 w-3.5 text-[#f5b73b]" />
            <span>{credits !== null ? `${credits} cr` : "Account"}</span>
          </Link>

          <Link
            href="/studio"
            className="rounded-xl bg-[#36f0d8] px-3.5 py-1.5 text-xs font-semibold text-[#050609] transition hover:bg-[#5ef7e3]"
          >
            Open Studio
          </Link>
        </div>

        {/* Mobile menu button */}
        <button
          type="button"
          aria-label={mobileOpen ? "Close menu" : "Open menu"}
          onClick={() => setMobileOpen((prev) => !prev)}
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-white md:hidden"
        >
          {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
        </button>
      </nav>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="glass-panel mt-2 rounded-2xl p-4 md:hidden">
          <div className="flex flex-col gap-1">
            {[...NAV_LINKS, { href: "/account", label: "Account" }].map(
              (link) => {
                const active =
                  link.href === "/"
                    ? pathname === "/"
                    : pathname.startsWith(link.href);
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    onClick={() => setMobileOpen(false)}
                    className={`rounded-xl px-3.5 py-2.5 text-sm font-medium ${
                      active
                        ? "bg-white/12 text-white"
                        : "text-[#9ba3b4] hover:bg-white/5 hover:text-white"
                    }`}
                  >
                    {link.label}
                  </Link>
                );
              }
            )}
          </div>
        </div>
      )}
    </header>
  );
}
