"use client";

import React, { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import gsap from "gsap";
import { useAppShell } from "./AppShellContext";
import { useMotionTier } from "@/lib/motion-tier";

/**
 * SpatialTransitions
 * ---------------------------------------------------------------------------
 * Handles:
 *  1. Initial page load optical iris convergence
 *  2. Dimensional warp pulse when navigating between pages (/ -> /studio -> /explore)
 */
export default function SpatialTransitions({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const tier = useMotionTier();
  const { isWarping, triggerWarp } = useAppShell();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const prevPathRef = useRef(pathname);
  const [bootDone, setBootDone] = useState(false);

  // Brief non-blocking initial boot shutter
  useEffect(() => {
    const timer = setTimeout(() => setBootDone(true), 520);
    return () => clearTimeout(timer);
  }, []);

  // Animate page entrance & trigger global WebGL warp on route change
  useEffect(() => {
    const isRouteSwitch = prevPathRef.current !== pathname;
    prevPathRef.current = pathname;

    if (tier === "reduced") return;

    if (isRouteSwitch) {
      triggerWarp();
    }

    const el = containerRef.current;
    if (!el) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        el,
        {
          opacity: 0,
          y: 20,
          z: tier === "full" ? -90 : -20,
          scale: tier === "full" ? 0.97 : 0.99,
          transformPerspective: 1400,
        },
        {
          opacity: 1,
          y: 0,
          z: 0,
          scale: 1,
          duration: isRouteSwitch ? 0.62 : 0.72,
          ease: "expo.out",
          clearProps: "transform",
        }
      );
    }, el);

    return () => ctx.revert();
  }, [pathname, tier, triggerWarp]);

  return (
    <>
      {/* Optical Boot Veil on initial load */}
      {!bootDone && tier !== "reduced" && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-[#020307] transition-opacity duration-500"
          style={{ opacity: bootDone ? 0 : 0.85 }}
        >
          <div className="h-24 w-24 rounded-full border border-[#f5b963]/50 shadow-[0_0_60px_rgba(245,185,99,0.4)] animate-ping" />
        </div>
      )}

      {/* Dimensional Route Warp Ring */}
      {isWarping && tier !== "reduced" && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center animate-warp-flash"
          style={{
            background:
              "radial-gradient(circle at center, rgba(103,232,249,0.16) 0%, rgba(245,185,99,0.08) 38%, transparent 72%)",
          }}
        />
      )}

      <div ref={containerRef} className="relative z-10 flex-1">
        {children}
      </div>
    </>
  );
}
