"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import gsap from "gsap";
import { ArrowRight } from "lucide-react";
import type { ShowcaseItem } from "@/lib/showcase";
import { getCardStudioTheme } from "@/lib/card-gradients";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { useDeviceTier } from "@/hooks/useDeviceTier";

/**
 * Product-studio 16:10 showcase card with clearly visible, tactile 60fps hover motion:
 * - Card lifts -12px, scales to 1.04, tilts up to ~10deg toward cursor (expo.out)
 * - Model pops out of the card frame (scale 1.15, -10px Y, ~6deg rotation + gentle bob)
 * - Bright glossy cursor reflection, colored glowing border & strong colored shadow
 * - Title slides right & brightens; arrow slides right & turns into card accent color
 * - Touch devices get a lightweight tap lift; respects prefers-reduced-motion
 */
export function ShowcaseCard({
  item,
  index = 0,
}: {
  item: ShowcaseItem;
  index?: number;
}) {
  const reducedMotion = useReducedMotion();
  const { tier } = useDeviceTier();
  const frameRef = useRef<HTMLDivElement>(null);
  const sheenRef = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState(false);

  const theme = getCardStudioTheme(item.category);
  const sweepDelay = `-${((index * 0.85) % 5.2).toFixed(2)}s`;
  const interactiveTilt = !reducedMotion && tier === "high";

  const handleMouseEnter = (e: React.MouseEvent<HTMLAnchorElement>) => {
    setHovered(true);
    if (!interactiveTilt || !frameRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / Math.max(rect.width, 1);
    const ny = (e.clientY - rect.top) / Math.max(rect.height, 1);
    const rotY = (nx - 0.5) * 20;
    const rotX = (0.5 - ny) * 20;

    gsap.to(frameRef.current, {
      transformPerspective: 900,
      rotateX: rotX,
      rotateY: rotY,
      y: -12,
      scale: 1.04,
      duration: 0.35,
      ease: "expo.out",
      overwrite: "auto",
    });
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!interactiveTilt || !frameRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / Math.max(rect.width, 1);
    const ny = (e.clientY - rect.top) / Math.max(rect.height, 1);

    // Up to ±10° 3D tilt following cursor in real time
    const rotY = (nx - 0.5) * 20;
    const rotX = (0.5 - ny) * 20;

    gsap.to(frameRef.current, {
      transformPerspective: 900,
      rotateX: rotX,
      rotateY: rotY,
      y: -12,
      scale: 1.04,
      duration: 0.28,
      ease: "quart.out",
      overwrite: "auto",
    });

    if (sheenRef.current) {
      sheenRef.current.style.opacity = "1";
      sheenRef.current.style.background = `radial-gradient(circle 240px at ${(
        nx * 100
      ).toFixed(1)}% ${(ny * 100).toFixed(
        1
      )}%, rgba(255,255,255,0.42) 0%, rgba(255,255,255,0.14) 42%, transparent 72%)`;
    }
  };

  const handleMouseLeave = () => {
    setHovered(false);
    if (frameRef.current && interactiveTilt) {
      gsap.to(frameRef.current, {
        transformPerspective: 900,
        rotateX: 0,
        rotateY: 0,
        y: 0,
        scale: 1,
        duration: 0.42,
        ease: "expo.out",
        overwrite: "auto",
      });
    }
    if (sheenRef.current) {
      sheenRef.current.style.opacity = "0";
    }
  };

  return (
    <Link
      href={`/studio?example=${encodeURIComponent(item.id)}`}
      data-flip-id={item.id}
      onMouseEnter={handleMouseEnter}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className="showcase-card-item group relative block transition-opacity duration-300 ease-out hover:z-30 active:-translate-y-1.5 active:scale-[1.02] lg:active:translate-y-0 lg:active:scale-100"
    >
      {/* Card wrapper (overflow-visible so the popped-out 3D model isn't clipped) */}
      <div
        ref={frameRef}
        style={
          {
            borderColor: hovered
              ? theme.hoverBorderColor
              : "rgba(255, 255, 255, 0.14)",
            boxShadow: hovered
              ? `${theme.hoverOuterGlow}, inset 0 1px 0 rgba(255,255,255,0.38)`
              : "0 14px 30px rgba(0, 0, 0, 0.48), inset 0 1px 0 rgba(255,255,255,0.22)",
            "--sweep-delay": sweepDelay,
          } as React.CSSProperties
        }
        className="relative aspect-[16/10] w-full rounded-[16px] border transition-[box-shadow,border-color] duration-300 ease-out will-change-transform"
      >
        {/* Inner Clipped Studio Backdrop + Grain + Sweep + Gloss Reflection */}
        <div
          style={{ background: theme.backdropStyle }}
          className={`absolute inset-0 overflow-hidden rounded-[15px] ${
            tier === "high" && !reducedMotion ? "card-light-sweep" : ""
          }`}
        >
          {/* Subtle noise/grain texture */}
          <div
            aria-hidden="true"
            className="film-grain pointer-events-none absolute inset-0 z-[1] opacity-[0.065] mix-blend-overlay"
          />

          {/* Thin glossy glass top-edge highlight */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-4 top-0 z-20 h-px bg-gradient-to-r from-transparent via-white/50 to-transparent"
          />

          {/* Bright glossy reflection following cursor */}
          <div
            ref={sheenRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10 opacity-0 transition-opacity duration-300"
          />
        </div>

        {/* Stronger colored floor shadow beneath the lifted model */}
        <div
          aria-hidden="true"
          style={{
            background: `radial-gradient(ellipse at center, ${theme.floorShadowColor} 0%, transparent 72%)`,
          }}
          className={`pointer-events-none absolute bottom-[9%] left-1/2 z-[12] h-[18%] -translate-x-1/2 rounded-full blur-[14px] transition-all duration-300 ease-out ${
            hovered ? "w-[68%] scale-110 opacity-100" : "w-[54%] opacity-80"
          }`}
        />

        {/* Pop-out Model Layer (unclipped so model rises above card border on hover) */}
        <div
          className={`pointer-events-none relative z-20 h-full w-full transition-transform duration-[350ms] ease-[cubic-bezier(0.16,1,0.3,1)] ${
            !reducedMotion && hovered && tier === "high"
              ? "-translate-y-[10px] scale-[1.15] rotate-[6deg]"
              : "translate-y-0 scale-100 rotate-0"
          }`}
        >
          <div
            className={`h-full w-full ${
              !reducedMotion && hovered && tier === "high"
                ? "animate-model-bob"
                : ""
            }`}
          >
            <img
              src={item.image}
              alt={item.title}
              loading="lazy"
              style={{
                filter: hovered
                  ? `drop-shadow(0 0 18px ${theme.rimGlowColor}) drop-shadow(0 22px 28px ${theme.floorShadowColor})`
                  : `drop-shadow(0 0 12px ${theme.rimGlowColor}) drop-shadow(0 16px 22px rgba(0,0,0,0.48))`,
              }}
              className="h-full w-full object-contain p-5 transition-[filter] duration-300"
            />
          </div>
        </div>
      </div>

      {/* Metadata below card: title slides right & brightens; arrow slides right & turns card color */}
      <div className="mt-3 flex items-center justify-between gap-3 px-0.5">
        <div className="flex min-w-0 items-baseline gap-2.5 transition-transform duration-[350ms] ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-1.5">
          <h2 className="truncate text-sm font-semibold text-zinc-200 transition-colors duration-300 group-hover:text-white">
            {item.title}
          </h2>
          <span className="shrink-0 text-xs text-[#8a8a93] transition-colors duration-300 group-hover:text-zinc-300">
            {item.category}
          </span>
        </div>
        <ArrowRight
          style={{ color: hovered ? theme.accentColor : "#8a8a93" }}
          className="h-4 w-4 shrink-0 transition-all duration-[350ms] ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-2"
        />
      </div>
    </Link>
  );
}
