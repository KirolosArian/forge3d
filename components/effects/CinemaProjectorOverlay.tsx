"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import gsap from "gsap";
import type { ShowcaseItem } from "@/lib/showcase";
import { getCategoryGradient } from "@/lib/card-gradients";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { useDeviceTier } from "@/hooks/useDeviceTier";

export interface ProjectorLaunchPayload {
  item: ShowcaseItem;
  startX: number;
  startY: number;
}

function playSoftProjectorSound(durationSec: number) {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return () => {};

    const ctx = new AudioCtx();
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.001, ctx.currentTime);
    master.gain.linearRampToValueAtTime(0.04, ctx.currentTime + 0.15);
    master.gain.linearRampToValueAtTime(0.001, ctx.currentTime + durationSec);
    master.connect(ctx.destination);

    // Warm mechanical motor whirr
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(68, ctx.currentTime);
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(190, ctx.currentTime);
    osc.connect(filter);
    filter.connect(master);
    osc.start();
    osc.stop(ctx.currentTime + durationSec);

    // Soft 24fps shutter click pulses
    const bufferSize = Math.floor(ctx.sampleRate * 0.012);
    const noiseBuf = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.28));
    }

    const clickInterval = setInterval(() => {
      if (ctx.state === "closed") return;
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const g = ctx.createGain();
      g.gain.value = 0.22;
      src.connect(g);
      g.connect(master);
      src.start();
    }, 42); // ~24fps

    const stopTimeout = setTimeout(() => {
      clearInterval(clickInterval);
      ctx.close().catch(() => {});
    }, durationSec * 1000 + 80);

    return () => {
      clearInterval(clickInterval);
      clearTimeout(stopTimeout);
      ctx.close().catch(() => {});
    };
  } catch {
    return () => {};
  }
}

export function CinemaProjectorOverlay() {
  const router = useRouter();
  const reducedMotion = useReducedMotion();
  const { tier } = useDeviceTier();

  const [session, setSession] = useState<ProjectorLaunchPayload | null>(null);
  const [phase, setPhase] = useState<
    "lights" | "beam" | "countdown" | "projecting" | "lifting"
  >("lights");
  const [countNum, setCountNum] = useState<3 | 2 | 1>(3);

  const darkVeilRef = useRef<HTMLDivElement>(null);
  const beamCanvasRef = useRef<HTMLCanvasElement>(null);
  const screenBoxRef = useRef<HTMLDivElement>(null);
  const sweepHandRef = useRef<HTMLDivElement>(null);
  const projectedImgWrapRef = useRef<HTMLDivElement>(null);
  const grainOverlayRef = useRef<HTMLDivElement>(null);
  const lightLeakRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOpen = (e: Event) => {
      const detail = (e as CustomEvent<ProjectorLaunchPayload>).detail;
      if (!detail?.item) return;
      setPhase("lights");
      setCountNum(3);
      setSession(detail);
    };

    window.addEventListener("forge3d:projector-open", onOpen);
    return () => window.removeEventListener("forge3d:projector-open", onOpen);
  }, []);

  useEffect(() => {
    if (!session) return;

    // Respect prefers-reduced-motion: simple clean fade
    if (reducedMotion) {
      try {
        sessionStorage.setItem("forge3d_projector_handoff", session.item.id);
      } catch {}
      router.push(`/models/${encodeURIComponent(session.item.id)}`);
      const t = setTimeout(() => setSession(null), 220);
      return () => clearTimeout(t);
    }

    const audioEnabled =
      typeof window !== "undefined" &&
      localStorage.getItem("forge3d_audio_enabled") === "1";
    const stopAudio = audioEnabled
      ? playSoftProjectorSound(tier === "lite" ? 0.95 : 1.7)
      : () => {};

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const isDesktop = vw >= 1024;
    // Match where #model-hero-frame naturally sits on desktop (lg:pl-[260px]) & mobile
    const sidebarOffset = isDesktop ? 260 : 0;
    const availW = Math.min(1440, vw - sidebarOffset) - (vw >= 640 ? 48 : 32);
    const estW = isDesktop ? Math.round(availW * 0.64) : availW;
    const estH = Math.round(estW * 0.625);
    const targetLeft =
      sidebarOffset + (vw - sidebarOffset - (isDesktop ? availW : availW)) / 2 + 24;
    const targetTop = Math.max(76, Math.round((vh - estH) * 0.36));

    // Volumetric Projector Beam + Dust Particles Canvas (60fps)
    const canvas = beamCanvasRef.current;
    const ctx = canvas ? canvas.getContext("2d") : null;
    if (canvas) {
      canvas.width = vw;
      canvas.height = vh;
    }

    const dust = Array.from({ length: tier === "lite" ? 28 : 75 }, () => ({
      t: Math.random(),
      spread: (Math.random() - 0.5) * 0.85,
      speed: 0.0025 + Math.random() * 0.005,
      size: 0.9 + Math.random() * 1.9,
      alpha: 0.25 + Math.random() * 0.55,
    }));

    const beamState = { intensity: 0, active: true };
    const startTime = performance.now();
    let rafId = 0;

    const renderBeam = () => {
      if (!beamState.active) return;
      rafId = requestAnimationFrame(renderBeam);

      if (!ctx || !canvas) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const elapsed = (performance.now() - startTime) / 1000;
      // 24fps stepped subtle mechanical projector flicker
      const tick24 = Math.floor(elapsed * 24);
      const flick = 0.91 + 0.09 * Math.abs(Math.sin(tick24 * 12.9898));

      const screenEl = screenBoxRef.current;
      const rect = screenEl?.getBoundingClientRect();
      const destX = rect ? rect.left + rect.width * 0.5 : targetLeft + estW * 0.5;
      const destY = rect ? rect.top + rect.height * 0.5 : targetTop + estH * 0.5;
      const halfSpanW = rect ? rect.width * 0.46 : estW * 0.46;
      const halfSpanH = rect ? rect.height * 0.42 : estH * 0.42;

      if (beamState.intensity > 0.01) {
        const sx = session.startX;
        const sy = session.startY;
        const grad = ctx.createLinearGradient(sx, sy, destX, destY);
        const a = beamState.intensity * flick;
        grad.addColorStop(0, `rgba(255, 240, 200, ${(0.52 * a).toFixed(3)})`);
        grad.addColorStop(0.45, `rgba(255, 232, 185, ${(0.22 * a).toFixed(3)})`);
        grad.addColorStop(1, `rgba(255, 248, 230, ${(0.08 * a).toFixed(3)})`);

        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.fillStyle = grad;

        // Beam cone edges shooting from clicked frame to projection screen corners
        const angle = Math.atan2(destY - sy, destX - sx);
        const perpX = -Math.sin(angle);
        const perpY = Math.cos(angle);
        const endSpread = Math.max(halfSpanW, halfSpanH) * 0.72;

        ctx.beginPath();
        ctx.moveTo(sx - perpX * 16, sy - perpY * 16);
        ctx.lineTo(sx + perpX * 16, sy + perpY * 16);
        ctx.lineTo(destX + perpX * endSpread, destY + perpY * endSpread);
        ctx.lineTo(destX - perpX * endSpread, destY - perpY * endSpread);
        ctx.closePath();
        ctx.fill();

        // Floating dust particles inside the projector cone
        for (const p of dust) {
          p.t += p.speed;
          if (p.t > 1) p.t = 0.04;
          const px =
            sx + (destX - sx) * p.t + perpX * p.spread * endSpread * p.t;
          const py =
            sy +
            (destY - sy) * p.t +
            perpY * p.spread * endSpread * p.t +
            Math.sin(elapsed * 1.4 + p.t * 8) * 4;
          ctx.fillStyle = `rgba(255, 242, 208, ${(
            p.alpha *
            a *
            Math.sin(p.t * Math.PI)
          ).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(px, py, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Continuous bounding-rect sync once /models/[id] mounts #model-hero-frame
      const targetFrame = document.getElementById("model-hero-frame");
      if (targetFrame && screenBoxRef.current) {
        const tr = targetFrame.getBoundingClientRect();
        if (tr.width > 50 && tr.height > 50) {
          screenBoxRef.current.style.left = `${tr.left}px`;
          screenBoxRef.current.style.top = `${tr.top}px`;
          screenBoxRef.current.style.width = `${tr.width}px`;
          screenBoxRef.current.style.height = `${tr.height}px`;
        }
      }
    };
    renderBeam();

    const tl = gsap.timeline({
      onComplete: () => {
        beamState.active = false;
        stopAudio();
        setSession(null);
      },
    });

    if (tier === "lite") {
      // Mobile shorter version (skips countdown) ~0.95s total
      tl.fromTo(
        darkVeilRef.current,
        { opacity: 0 },
        { opacity: 1, duration: 0.25, ease: "power2.out" },
        0
      )
        .to(beamState, { intensity: 1, duration: 0.25, ease: "power2.out" }, 0.2)
        .call(() => {
          setPhase("projecting");
          try {
            sessionStorage.setItem(
              "forge3d_projector_handoff",
              session.item.id
            );
          } catch {}
          router.push(`/models/${encodeURIComponent(session.item.id)}`);
        }, [], 0.48)
        .fromTo(
          projectedImgWrapRef.current,
          { opacity: 0, scale: 0.96 },
          { opacity: 1, scale: 1, duration: 0.28, ease: "expo.out" },
          0.5
        )
        .to(beamState, { intensity: 0, duration: 0.24 }, 0.72)
        .to(
          darkVeilRef.current,
          { opacity: 0, duration: 0.28, ease: "power2.out" },
          0.74
        )
        .to(
          screenBoxRef.current,
          { opacity: 0, duration: 0.2 },
          0.84
        );

      return () => {
        cancelAnimationFrame(rafId);
        tl.kill();
        stopAudio();
      };
    }

    // Desktop Full ~1.8s Cinema Projector Timeline
    // 1. Lights down (0.00 - 0.30s)
    tl.fromTo(
      darkVeilRef.current,
      { opacity: 0 },
      { opacity: 1, duration: 0.3, ease: "power2.out" },
      0
    )
      // 2. Projector beam shoots from clicked frame to center screen (0.30 - 0.70s)
      .call(() => setPhase("beam"), [], 0.3)
      .to(
        beamState,
        { intensity: 1, duration: 0.36, ease: "power2.out" },
        0.3
      )
      .fromTo(
        screenBoxRef.current,
        { opacity: 0, scale: 0.94 },
        { opacity: 1, scale: 1, duration: 0.26, ease: "expo.out" },
        0.48
      )
      // 3. Countdown leader 3 -> 2 -> 1 (0.70 - 1.30s, fast 0.2s per digit)
      .call(() => {
        setPhase("countdown");
        setCountNum(3);
      }, [], 0.7)
      .fromTo(
        sweepHandRef.current,
        { rotation: 0 },
        { rotation: 360, duration: 0.2, ease: "none" },
        0.7
      )
      .call(() => setCountNum(2), [], 0.9)
      .fromTo(
        sweepHandRef.current,
        { rotation: 0 },
        { rotation: 360, duration: 0.2, ease: "none" },
        0.9
      )
      .call(() => setCountNum(1), [], 1.1)
      .fromTo(
        sweepHandRef.current,
        { rotation: 0 },
        { rotation: 360, duration: 0.2, ease: "none" },
        1.1
      )
      // Subtle amber light-leak flash during countdown
      .fromTo(
        lightLeakRef.current,
        { opacity: 0 },
        { opacity: 0.55, duration: 0.08, yoyo: true, repeat: 3 },
        0.78
      )
      // 4. Projection (1.30 - 1.80s): model image flickers in, stabilizes sharp, route mounts seamlessly underneath
      .call(
        () => {
          setPhase("projecting");
          try {
            sessionStorage.setItem(
              "forge3d_projector_handoff",
              session.item.id
            );
          } catch {}
          router.push(`/models/${encodeURIComponent(session.item.id)}`);
        },
        [],
        1.3
      )
      // Flicker in like old film (1.30 - 1.50s)
      .fromTo(
        projectedImgWrapRef.current,
        { opacity: 0.15, filter: "brightness(1.35) contrast(1.15) blur(3px)" },
        { opacity: 0.92, duration: 0.05 },
        1.31
      )
      .to(projectedImgWrapRef.current, { opacity: 0.45, duration: 0.04 }, 1.36)
      .to(projectedImgWrapRef.current, { opacity: 1, duration: 0.05 }, 1.4)
      // Stabilizes crisp & clean (1.45 - 1.58s)
      .to(
        projectedImgWrapRef.current,
        {
          filter: "brightness(1) contrast(1) blur(0px)",
          duration: 0.16,
          ease: "power2.out",
        },
        1.45
      )
      .to(grainOverlayRef.current, { opacity: 0, duration: 0.18 }, 1.46)
      // 5. Dark overlay & beam lift while ModelDetailView builds around the image (1.56 - 1.84s)
      .call(() => setPhase("lifting"), [], 1.56)
      .to(beamState, { intensity: 0, duration: 0.24, ease: "power2.out" }, 1.56)
      .to(
        darkVeilRef.current,
        { opacity: 0, duration: 0.28, ease: "power2.out" },
        1.58
      )
      // Crossfade projected screen cleanly off once #model-hero-frame is already sharp underneath
      .to(screenBoxRef.current, { opacity: 0, duration: 0.14 }, 1.72);

    return () => {
      cancelAnimationFrame(rafId);
      tl.kill();
      stopAudio();
    };
  }, [session, reducedMotion, tier, router]);

  if (!session) return null;

  if (reducedMotion) {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[120] bg-[#0a0a0a]/85"
      />
    );
  }

  const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
  const vh = typeof window !== "undefined" ? window.innerHeight : 800;
  const isDesktop = vw >= 1024;
  const sidebarOffset = isDesktop ? 260 : 0;
  const availW = Math.min(1440, vw - sidebarOffset) - (vw >= 640 ? 48 : 32);
  const initW = isDesktop ? Math.round(availW * 0.64) : availW;
  const initH = Math.round(initW * 0.625);
  const initLeft =
    sidebarOffset + (vw - sidebarOffset - availW) / 2 + 24;
  const initTop = Math.max(76, Math.round((vh - initH) * 0.34));

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[120] overflow-hidden"
    >
      {/* 1. Cinema darkroom veil with warm spotlight cutout over clicked frame */}
      <div
        ref={darkVeilRef}
        style={{
          background: `radial-gradient(circle 115px at ${session.startX}px ${session.startY}px, rgba(255,220,160,0.06) 0%, rgba(5,5,7,0.92) 48%, rgba(4,4,6,0.97) 100%)`,
        }}
        className="fixed inset-0 opacity-0"
      />

      {/* 2. Volumetric projector cone + 24fps flicker + dust particles */}
      <canvas ref={beamCanvasRef} className="fixed inset-0 z-10" />

      {/* 3 & 4. Large Center Cinema Screen (Countdown -> Stabilized Projected Image) */}
      <div
        ref={screenBoxRef}
        style={{
          left: initLeft,
          top: initTop,
          width: initW,
          height: initH,
        }}
        className="fixed z-20 overflow-hidden rounded-[20px] border border-white/[0.12] bg-[#0c0b0a] opacity-0 shadow-[0_32px_90px_rgba(0,0,0,0.9)]"
      >
        {/* Countdown Leader */}
        {(phase === "beam" || phase === "countdown") && (
          <div className="animate-projector-flicker relative flex h-full w-full items-center justify-center bg-[#151310]">
            {/* Crosshairs & scratches */}
            <div className="absolute h-px w-full bg-amber-100/20" />
            <div className="absolute h-full w-px bg-amber-100/20" />
            <div className="film-scratches absolute inset-0 opacity-75" />

            <div className="relative flex h-44 w-44 items-center justify-center rounded-full border-2 border-amber-100/55 shadow-[0_0_50px_rgba(251,191,36,0.2)]">
              <div className="absolute inset-3 rounded-full border border-amber-100/35" />
              <div
                ref={sweepHandRef}
                className="absolute inset-0 flex justify-center"
              >
                <div className="h-1/2 w-[2px] origin-bottom bg-gradient-to-t from-amber-50/90 to-transparent" />
              </div>
              <span className="font-mono text-6xl font-bold text-amber-50">
                {countNum}
              </span>
            </div>
          </div>
        )}

        {/* Projected Model Image (identical framing to #model-hero-frame) */}
        <div
          ref={projectedImgWrapRef}
          className={`absolute inset-0 flex items-center justify-center ${
            phase === "projecting" || phase === "lifting"
              ? "opacity-100"
              : "opacity-0"
          } ${getCategoryGradient(session.item.category)}`}
        >
          <img
            src={session.item.image}
            alt={session.item.title}
            className="h-full w-full object-contain p-8 drop-shadow-[0_28px_42px_rgba(0,0,0,0.48)]"
          />
        </div>

        {/* Film grain & light-leak flash layer over screen */}
        <div
          ref={grainOverlayRef}
          className="film-grain pointer-events-none absolute inset-0 z-10 opacity-[0.14] mix-blend-overlay"
        />
        <div
          ref={lightLeakRef}
          className="pointer-events-none absolute inset-0 z-10 bg-[radial-gradient(circle_at_15%_20%,rgba(255,145,55,0.55),transparent_55%)] opacity-0"
        />
      </div>
    </div>
  );
}
