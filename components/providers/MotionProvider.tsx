"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import Lenis from "lenis";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Flip } from "gsap/Flip";
import { CinemaProjectorOverlay } from "@/components/effects/CinemaProjectorOverlay";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { useDeviceTier } from "@/hooks/useDeviceTier";

gsap.registerPlugin(ScrollTrigger, Flip);

// In-memory per-document-load flag: plays on fresh page load/reload, skips on client route switches
let introPlayedThisLoad = false;

export function MotionProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const reducedMotion = useReducedMotion();
  const { tier } = useDeviceTier();

  const [showIntro, setShowIntro] = useState(
    () => !introPlayedThisLoad && pathname === "/"
  );
  const [countdownNum, setCountdownNum] = useState<3 | 2 | 1>(3);

  const topShutterRef = useRef<HTMLDivElement>(null);
  const bottomShutterRef = useRef<HTMLDivElement>(null);
  const leaderGroupRef = useRef<HTMLDivElement>(null);
  const sweepHandRef = useRef<HTMLDivElement>(null);
  const pageWrapRef = useRef<HTMLDivElement>(null);
  const isFirstRenderRef = useRef(true);

  // Lenis smooth scroll synced with GSAP ScrollTrigger
  useEffect(() => {
    if (reducedMotion || tier === "lite") {
      ScrollTrigger.refresh();
      return;
    }

    const lenis = new Lenis({
      duration: 1.05,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
    });

    lenis.on("scroll", ScrollTrigger.update);
    const update = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(update);
    gsap.ticker.lagSmoothing(0);

    return () => {
      gsap.ticker.remove(update);
      lenis.destroy();
    };
  }, [reducedMotion, tier]);

  // Old-film countdown leader (3 -> 2 -> 1) + shutter split intro on fresh load
  useEffect(() => {
    if (reducedMotion || introPlayedThisLoad || pathname !== "/") {
      const id = requestAnimationFrame(() => {
        introPlayedThisLoad = true;
        setShowIntro(false);
        window.dispatchEvent(new CustomEvent("forge3d:intro-open"));
      });
      return () => cancelAnimationFrame(id);
    }

    const tl = gsap.timeline({
      onComplete: () => {
        introPlayedThisLoad = true;
        setShowIntro(false);
      },
    });

    // 3 -> 2 -> 1 sweeping radar line
    const sweepCycle = (num: 3 | 2 | 1) => {
      tl.call(() => setCountdownNum(num))
        .fromTo(
          sweepHandRef.current,
          { rotation: 0 },
          { rotation: 360, duration: 0.38, ease: "none" }
        );
    };

    sweepCycle(3);
    sweepCycle(2);
    sweepCycle(1);

    tl.to(leaderGroupRef.current, {
      opacity: 0,
      scale: 1.12,
      duration: 0.22,
      ease: "power2.out",
      onStart: () => {
        window.dispatchEvent(new CustomEvent("forge3d:intro-open"));
      },
    })
      .to(
        topShutterRef.current,
        { yPercent: -100, duration: 0.72, ease: "expo.inOut" },
        "<0.05"
      )
      .to(
        bottomShutterRef.current,
        { yPercent: 100, duration: 0.72, ease: "expo.inOut" },
        "<"
      );

    return () => {
      tl.kill();
    };
  }, [reducedMotion, pathname]);

  // Smooth page transitions: crossfade + zoom-through between routes
  // (skipped when CinemaProjectorOverlay handles a continuous /models/[id] shot)
  useEffect(() => {
    ScrollTrigger.refresh();
    if (isFirstRenderRef.current) {
      isFirstRenderRef.current = false;
      return;
    }
    if (reducedMotion || !pageWrapRef.current) return;

    try {
      if (sessionStorage.getItem("forge3d_projector_handoff")) {
        return;
      }
    } catch {
      // Ignore storage read error
    }

    const tween = gsap.fromTo(
      pageWrapRef.current,
      {
        opacity: 0,
        scale: 0.975,
        filter: tier === "high" ? "blur(6px)" : "none",
      },
      {
        opacity: 1,
        scale: 1,
        filter: "blur(0px)",
        duration: 0.5,
        ease: "expo.out",
        clearProps: "filter,transform",
      }
    );

    return () => {
      tween.kill();
    };
  }, [pathname, reducedMotion, tier]);

  return (
    <>
      {!reducedMotion && showIntro && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-[100] overflow-hidden"
        >
          <div
            ref={topShutterRef}
            className="absolute top-0 right-0 left-0 h-1/2 bg-[#080706]"
          />
          <div
            ref={bottomShutterRef}
            className="absolute right-0 bottom-0 left-0 h-1/2 bg-[#080706]"
          />

          {/* Old-film countdown leader target circle */}
          <div
            ref={leaderGroupRef}
            className="animate-projector-flicker absolute inset-0 flex items-center justify-center"
          >
            {/* Crosshair lines */}
            <div className="absolute h-px w-full bg-amber-100/15" />
            <div className="absolute h-full w-px bg-amber-100/15" />

            <div className="relative flex h-44 w-44 items-center justify-center rounded-full border-2 border-amber-100/45 shadow-[0_0_60px_rgba(251,191,36,0.14)]">
              <div className="absolute inset-3 rounded-full border border-amber-100/30" />

              {/* Sweeping clock hand */}
              <div
                ref={sweepHandRef}
                className="absolute inset-0 flex justify-center"
              >
                <div className="h-1/2 w-[1.5px] origin-bottom bg-gradient-to-t from-amber-100/80 to-transparent" />
              </div>

              <span className="font-mono text-6xl font-bold tracking-tight text-amber-50/90 drop-shadow-[0_0_16px_rgba(251,191,36,0.35)]">
                {countdownNum}
              </span>
            </div>
          </div>
        </div>
      )}

      <CinemaProjectorOverlay />

      <div ref={pageWrapRef} className="will-change-transform">
        {children}
      </div>
    </>
  );
}
