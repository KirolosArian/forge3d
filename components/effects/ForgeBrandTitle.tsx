"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { useDeviceTier } from "@/hooks/useDeviceTier";

const LETTERS = ["F", "o", "r", "g", "e", "3", "D"];

export function ForgeBrandTitle({
  size = "lg",
  waitForShutter = false,
  className = "",
}: {
  size?: "sm" | "lg";
  waitForShutter?: boolean;
  className?: string;
}) {
  const reducedMotion = useReducedMotion();
  const { tier } = useDeviceTier();

  const wrapRef = useRef<HTMLDivElement>(null);
  const wordRef = useRef<HTMLSpanElement>(null);
  const letterRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const mouseReflectRef = useRef<HTMLSpanElement>(null);
  const sparkCanvasRef = useRef<HTMLCanvasElement>(null);

  const [hovered, setHovered] = useState(false);
  const [forgingActive, setForgingActive] = useState(false);

  // Forging animation: white-hot orange with sparks -> cools into polished metallic white-silver
  useEffect(() => {
    if (reducedMotion) return;

    const triggerForge = () => {
      const els = letterRefs.current.filter(Boolean) as HTMLSpanElement[];
      if (els.length === 0) return;

      setForgingActive(true);
      const tl = gsap.timeline({
        onComplete: () => setForgingActive(false),
      });

      tl.fromTo(
        els,
        {
          opacity: 0,
          y: size === "lg" ? -18 : -6,
          scale: 1.28,
          color: "#fff7ed",
          textShadow:
            "0 0 26px rgba(255, 115, 29, 1), 0 0 54px rgba(251, 191, 36, 0.85)",
        },
        {
          opacity: 1,
          y: 0,
          scale: 1,
          color: "#ff7a18",
          duration: 0.36,
          stagger: 0.06,
          ease: "expo.out",
        }
      ).to(
        els,
        {
          color: "#f4f6fb",
          textShadow: "0 0 0px rgba(255, 115, 29, 0)",
          duration: 0.78,
          stagger: 0.06,
          ease: "power2.out",
        },
        "-=0.3"
      );

      // Sparks burst as each hot letter cools
      if (
        size === "lg" &&
        tier === "high" &&
        sparkCanvasRef.current &&
        wrapRef.current
      ) {
        const canvas = sparkCanvasRef.current;
        const rect = wrapRef.current.getBoundingClientRect();
        canvas.width = Math.max(rect.width + 120, 320);
        canvas.height = Math.max(rect.height + 90, 140);
        const ctx = canvas.getContext("2d");

        if (ctx) {
          const sparks: Array<{
            x: number;
            y: number;
            vx: number;
            vy: number;
            alpha: number;
            size: number;
            color: string;
          }> = [];

          els.forEach((el, idx) => {
            setTimeout(() => {
              const r = el.getBoundingClientRect();
              const wr = wrapRef.current?.getBoundingClientRect();
              if (!wr) return;
              const cx = r.left - wr.left + r.width / 2 + 60;
              const cy = r.top - wr.top + r.height / 2 + 45;
              for (let s = 0; s < 7; s++) {
                const ang = -Math.PI + Math.random() * Math.PI * 2;
                const spd = 1.2 + Math.random() * 3.4;
                sparks.push({
                  x: cx,
                  y: cy,
                  vx: Math.cos(ang) * spd,
                  vy: Math.sin(ang) * spd - 1.1,
                  alpha: 1,
                  size: 1.0 + Math.random() * 1.6,
                  color:
                    s % 3 === 0
                      ? "#fff7ed"
                      : s % 3 === 1
                        ? "#fbbf24"
                        : "#ff6b2b",
                });
              }
            }, idx * 60);
          });

          let active = true;
          const renderSparks = () => {
            if (!active) return;
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            let remaining = false;
            for (const sp of sparks) {
              sp.x += sp.vx;
              sp.y += sp.vy;
              sp.vy += 0.09;
              sp.alpha -= 0.025;
              if (sp.alpha > 0) {
                remaining = true;
                ctx.globalAlpha = sp.alpha;
                ctx.fillStyle = sp.color;
                ctx.beginPath();
                ctx.arc(sp.x, sp.y, sp.size, 0, Math.PI * 2);
                ctx.fill();
              }
            }
            ctx.globalAlpha = 1;
            if (remaining || sparks.length < 40) {
              requestAnimationFrame(renderSparks);
            }
          };
          requestAnimationFrame(renderSparks);
          setTimeout(() => {
            active = false;
          }, 2000);
        }
      }
    };

    if (!waitForShutter) {
      triggerForge();
      return;
    }

    const onOpen = () => triggerForge();
    window.addEventListener("forge3d:intro-open", onOpen, { once: true });
    return () => window.removeEventListener("forge3d:intro-open", onOpen);
  }, [reducedMotion, size, tier, waitForShutter]);

  // Global mouse follow on hero large title so letters tilt & specular highlight tracks cursor
  useEffect(() => {
    if (size !== "lg" || reducedMotion || tier === "lite") return;

    const onMove = (e: PointerEvent) => {
      const wrap = wrapRef.current;
      const word = wordRef.current;
      if (!wrap || !word) return;

      const rect = wrap.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;

      const dx = Math.max(-1, Math.min(1, (e.clientX - cx) / 360));
      const dy = Math.max(-1, Math.min(1, (e.clientY - cy) / 220));

      word.style.transform = `perspective(700px) rotateX(${(
        -dy * 9
      ).toFixed(2)}deg) rotateY(${(dx * 11).toFixed(2)}deg)`;

      if (mouseReflectRef.current) {
        const px = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 100;
        const py = ((e.clientY - rect.top) / Math.max(rect.height, 1)) * 100;
        mouseReflectRef.current.style.backgroundImage = `radial-gradient(circle 90px at ${px.toFixed(
          1
        )}% ${py.toFixed(
          1
        )}%, rgba(255,255,255,0.98) 0%, rgba(255,255,255,0.35) 38%, transparent 72%)`;
      }
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, [size, reducedMotion, tier]);

  // Generous line-height + vertical padding on every layer ensures descenders like "g" are NEVER clipped
  const textBoxClass =
    size === "lg"
      ? "text-5xl sm:text-6xl font-extrabold tracking-tight leading-[1.35] px-2 pt-[0.06em] pb-[0.22em]"
      : "text-sm font-bold tracking-tight leading-[1.45] px-0.5 pt-[0.04em] pb-[0.18em]";

  return (
    <div
      ref={wrapRef}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={`relative inline-flex items-center overflow-visible select-none ${className}`}
    >
      {size === "lg" && tier === "high" && !reducedMotion && (
        <canvas
          ref={sparkCanvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute -inset-x-[60px] -inset-y-[45px] z-30"
        />
      )}

      <span
        ref={wordRef}
        className="relative inline-flex items-center overflow-visible transition-transform duration-300 ease-out"
      >
        {/* Subtle cycling iridescent edge glow (matching exact box & padding) */}
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 overflow-visible transition-opacity duration-300 ${textBoxClass} ${
            reducedMotion ? "opacity-30" : "forge-iridescent-glow"
          } ${hovered ? "opacity-90" : "opacity-50"}`}
        >
          Forge3D
        </span>

        {/* Base polished metallic chrome layer (owns the layout box with descender padding) */}
        <span
          className={`forge-metallic-text pointer-events-none relative z-10 inline-block overflow-visible transition-opacity duration-500 ${textBoxClass} ${
            forgingActive ? "opacity-0" : "opacity-100"
          }`}
        >
          Forge3D
        </span>

        {/* Animated forging letters overlay (identical padding so letters align pixel-for-pixel) */}
        <span
          aria-hidden={!forgingActive}
          className={`pointer-events-none absolute inset-0 z-10 inline-flex items-baseline overflow-visible transition-opacity duration-300 ${textBoxClass} ${
            forgingActive ? "opacity-100" : "opacity-0"
          }`}
        >
          {LETTERS.map((char, idx) => (
            <span
              key={`${char}-${idx}`}
              ref={(el) => {
                letterRefs.current[idx] = el;
              }}
              className="inline-block will-change-transform"
            >
              {char}
            </span>
          ))}
        </span>

        {/* Mouse-following specular metal reflection */}
        {size === "lg" && !reducedMotion && !forgingActive && (
          <span
            ref={mouseReflectRef}
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 z-20 overflow-visible bg-clip-text text-transparent ${textBoxClass}`}
          >
            Forge3D
          </span>
        )}

        {/* Periodic sweeping reflection */}
        {!reducedMotion && (
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 z-20 overflow-visible ${textBoxClass} ${
              size === "lg" || hovered ? "forge-shimmer-text" : "opacity-0"
            }`}
          >
            Forge3D
          </span>
        )}
      </span>
    </div>
  );
}
