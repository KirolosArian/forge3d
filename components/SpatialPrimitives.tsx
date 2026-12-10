"use client";

import React, { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useMotionTier } from "@/lib/motion-tier";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger);
}

interface SpatialSurfaceProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  tiltStrength?: number;
  levitate?: "a" | "b" | "none";
  clickRipple?: boolean;
}

/**
 * SpatialSurface
 * ---------------------------------------------------------------------------
 * Every card, console, and container lives in true 3D perspective space:
 * cursor-tracked tilt, dynamic caustic specular spotlight, and subtle
 * zero-gravity levitation on desktop (gracefully simplified on mobile/reduced).
 */
export function SpatialSurface({
  children,
  className = "",
  tiltStrength = 7,
  levitate = "none",
  clickRipple = true,
  onClick,
  ...rest
}: SpatialSurfaceProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const tier = useMotionTier();
  const [ripple, setRipple] = useState<{ x: number; y: number; key: number } | null>(
    null
  );

  useEffect(() => {
    const el = ref.current;
    if (!el || tier !== "full") return;

    let rx = 0;
    let ry = 0;
    let tx = 0;
    let ty = 0;
    let hovering = false;
    let rafId = 0;

    const tick = () => {
      rx += (tx - rx) * 0.12;
      ry += (ty - ry) * 0.12;
      const zLift = hovering ? 10 : 0;
      el.style.transform = `perspective(1400px) rotateX(${rx.toFixed(
        2
      )}deg) rotateY(${ry.toFixed(2)}deg) translateZ(${zLift}px)`;

      if (hovering || Math.abs(rx) > 0.03 || Math.abs(ry) > 0.03) {
        rafId = requestAnimationFrame(tick);
      } else {
        el.style.transform = "";
        rafId = 0;
      }
    };

    const onMove = (e: PointerEvent) => {
      const rect = el.getBoundingClientRect();
      const px = (e.clientX - rect.left) / Math.max(1, rect.width);
      const py = (e.clientY - rect.top) / Math.max(1, rect.height);
      el.style.setProperty("--mx", `${(px * 100).toFixed(1)}%`);
      el.style.setProperty("--my", `${(py * 100).toFixed(1)}%`);

      tx = (0.5 - py) * tiltStrength;
      ty = (px - 0.5) * tiltStrength;
      if (!hovering) {
        hovering = true;
        if (!rafId) rafId = requestAnimationFrame(tick);
      }
    };

    const onLeave = () => {
      hovering = false;
      tx = 0;
      ty = 0;
      if (!rafId) rafId = requestAnimationFrame(tick);
    };

    el.addEventListener("pointermove", onMove, { passive: true });
    el.addEventListener("pointerleave", onLeave);

    return () => {
      cancelAnimationFrame(rafId);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
      el.style.transform = "";
    };
  }, [tier, tiltStrength]);

  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (clickRipple && tier !== "reduced") {
      const rect = e.currentTarget.getBoundingClientRect();
      setRipple({
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        key: Date.now(),
      });
    }
    onClick?.(e);
  };

  const levitateClass =
    tier === "full"
      ? levitate === "a"
        ? "animate-levitate-a"
        : levitate === "b"
        ? "animate-levitate-b"
        : ""
      : "";

  return (
    <div
      ref={ref}
      onClick={handleClick}
      className={`spatial-surface ${levitateClass} ${className}`}
      {...rest}
    >
      {children}
      {ripple && (
        <span
          key={ripple.key}
          aria-hidden="true"
          className="pointer-events-none absolute h-24 w-24 rounded-full border border-[#f5b963]/55 bg-[#f5b963]/10 animate-click-ripple"
          style={{ left: ripple.x, top: ripple.y }}
        />
      )}
    </div>
  );
}

/**
 * SpatialStageSection
 * ---------------------------------------------------------------------------
 * GSAP + ScrollTrigger section wrapper that flies content forward out of Z-depth
 * into crisp focus as the user travels down the 3D world.
 */
export function SpatialStageSection({
  children,
  className = "",
  depth = 140,
}: {
  children: React.ReactNode;
  className?: string;
  depth?: number;
}) {
  const ref = useRef<HTMLElement | null>(null);
  const tier = useMotionTier();

  useEffect(() => {
    const el = ref.current;
    if (!el || tier === "reduced") return;

    const ctx = gsap.context(() => {
      const startRotX = tier === "full" ? 10 : 4;
      const startScale = tier === "full" ? 0.91 : 0.96;
      const startZ = tier === "full" ? -depth : -40;

      gsap.fromTo(
        el,
        {
          opacity: 0.15,
          y: 48,
          z: startZ,
          rotateX: startRotX,
          scale: startScale,
          transformPerspective: 1400,
        },
        {
          opacity: 1,
          y: 0,
          z: 0,
          rotateX: 0,
          scale: 1,
          ease: "power3.out",
          scrollTrigger: {
            trigger: el,
            start: "top 92%",
            end: "top 34%",
            scrub: tier === "full" ? 0.85 : false,
          },
        }
      );
    }, el);

    return () => ctx.revert();
  }, [tier, depth]);

  return (
    <section
      ref={ref}
      className={`spatial-perspective ${className}`}
      style={{ transformStyle: "preserve-3d" }}
    >
      {children}
    </section>
  );
}

/**
 * MagneticButton
 * ---------------------------------------------------------------------------
 * Pulls toward pointer within proximity with crisp 3D depth feedback.
 */
export function MagneticButton({
  children,
  className = "",
  strength = 0.24,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  strength?: number;
}) {
  const ref = useRef<HTMLButtonElement | null>(null);
  const tier = useMotionTier();

  useEffect(() => {
    const el = ref.current;
    if (!el || tier !== "full") return;

    const onMove = (e: PointerEvent) => {
      if (el.disabled) return;
      const rect = el.getBoundingClientRect();
      const dx = (e.clientX - (rect.left + rect.width / 2)) * strength;
      const dy = (e.clientY - (rect.top + rect.height / 2)) * strength;
      el.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(
        1
      )}px, 12px)`;
    };

    const onLeave = () => {
      el.style.transform = "";
    };

    el.addEventListener("pointermove", onMove, { passive: true });
    el.addEventListener("pointerleave", onLeave);
    return () => {
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
      el.style.transform = "";
    };
  }, [tier, strength]);

  return (
    <button ref={ref} className={`btn-future ${className}`} {...rest}>
      {children}
    </button>
  );
}
