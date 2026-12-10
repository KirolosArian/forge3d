"use client";

import { useReducedMotion } from "@/hooks/useReducedMotion";
import { useDeviceTier } from "@/hooks/useDeviceTier";

/**
 * Animated ambient aurora glows (deep blue, violet, warm amber) + fine film grain
 * + soft radial vignette over the entire page for a luminous, cinematic atmosphere.
 */
export function CinematicBackdrop() {
  const reducedMotion = useReducedMotion();
  const { tier } = useDeviceTier();
  const animate = !reducedMotion && tier === "high";

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 overflow-hidden"
    >
      {/* Aurora glow layer (behind main panels & cards) */}
      <div className="fixed inset-0 -z-10">
        {/* Deep Blue glow top-left */}
        <div
          className={`absolute -top-[18%] left-[12%] h-[520px] w-[620px] rounded-full bg-[#2563eb]/20 blur-[140px] ${
            animate ? "animate-aurora-a" : ""
          }`}
        />
        {/* Violet glow top-right / center */}
        <div
          className={`absolute top-[10%] right-[6%] h-[480px] w-[560px] rounded-full bg-[#7c3aed]/18 blur-[150px] ${
            animate ? "animate-aurora-b" : ""
          }`}
        />
        {/* Warm Amber glow lower-center */}
        <div
          className={`absolute -bottom-[15%] left-[34%] h-[440px] w-[580px] rounded-full bg-[#f59e0b]/12 blur-[150px] ${
            animate ? "animate-aurora-c" : ""
          }`}
        />
      </div>

      {/* Subtle fine film grain */}
      {tier === "high" && (
        <div className="film-grain fixed inset-0 z-50 opacity-[0.032] mix-blend-overlay" />
      )}

      {/* Soft cinematic vignette */}
      <div className="fixed inset-0 z-40 bg-[radial-gradient(ellipse_at_center,transparent_58%,rgba(0,0,0,0.52)_100%)]" />
    </div>
  );
}
