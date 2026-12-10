"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import gsap from "gsap";
import { Paperclip, Plus, Volume2, VolumeX } from "lucide-react";
import type { ShowcaseItem } from "@/lib/showcase";
import { ForgeBrandTitle } from "@/components/effects/ForgeBrandTitle";
import {
  CinemaFilmReels3D,
  type ProjectorClickTarget,
} from "@/components/home/CinemaFilmReels3D";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { useDeviceTier } from "@/hooks/useDeviceTier";

export function HomeWallPanel({ items }: { items: ShowcaseItem[] }) {
  const router = useRouter();
  const reducedMotion = useReducedMotion();
  const { tier } = useDeviceTier();

  const panelRef = useRef<HTMLDivElement>(null);
  const reelsLayerRef = useRef<HTMLDivElement>(null);
  const inputShellRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const burstCanvasRef = useRef<HTMLCanvasElement>(null);
  const flyThumbRef = useRef<HTMLImageElement>(null);

  const [promptText, setPromptText] = useState("");
  const [draggingOver, setDraggingOver] = useState(false);
  const [inputFocused, setInputFocused] = useState(false);
  const [launchingThumb, setLaunchingThumb] = useState<string | null>(null);
  const [hintMessage, setHintMessage] = useState<string | null>(null);
  const [clickedTarget, setClickedTarget] =
    useState<ProjectorClickTarget | null>(null);
  const [audioEnabled, setAudioEnabled] = useState<boolean>(false);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      try {
        setAudioEnabled(localStorage.getItem("forge3d_audio_enabled") === "1");
      } catch {}
    });
    return () => cancelAnimationFrame(id);
  }, []);

  const toggleAudio = () => {
    const next = !audioEnabled;
    setAudioEnabled(next);
    try {
      localStorage.setItem("forge3d_audio_enabled", next ? "1" : "0");
    } catch {}
  };

  // Sync entrance with countdown shutter
  useEffect(() => {
    if (reducedMotion) return;

    const runEntrance = () => {
      gsap.fromTo(
        reelsLayerRef.current,
        { opacity: 0, scale: 0.96 },
        { opacity: 1, scale: 1, duration: 0.9, ease: "expo.out" }
      );

      gsap.fromTo(
        inputShellRef.current,
        {
          opacity: 0,
          y: 22,
          filter: tier === "high" ? "blur(10px)" : "none",
        },
        {
          opacity: 1,
          y: 0,
          filter: "blur(0px)",
          duration: 0.85,
          delay: 0.28,
          ease: "expo.out",
          clearProps: "filter",
        }
      );
    };

    const onOpen = () => runEntrance();
    window.addEventListener("forge3d:intro-open", onOpen, { once: true });
    return () => window.removeEventListener("forge3d:intro-open", onOpen);
  }, [reducedMotion, tier]);

  const handleSelectFrame = (target: ProjectorClickTarget) => {
    setClickedTarget(target);
    window.dispatchEvent(
      new CustomEvent("forge3d:projector-open", {
        detail: {
          item: target.item,
          startX: target.clientX,
          startY: target.clientY,
        },
      })
    );
  };

  // Particle burst transition when dropping or choosing an image
  const triggerDropTransition = (name: string, dataUrl: string) => {
    try {
      sessionStorage.setItem(
        "forge3d_pending_upload",
        JSON.stringify({ name, dataUrl })
      );
    } catch {
      // Ignore quota error
    }

    if (reducedMotion || tier === "lite") {
      router.push("/studio?from=upload");
      return;
    }

    setLaunchingThumb(dataUrl);

    gsap.to(reelsLayerRef.current, {
      scale: 0.92,
      opacity: 0.16,
      filter: "blur(8px)",
      duration: 0.55,
      ease: "expo.out",
    });

    requestAnimationFrame(() => {
      if (flyThumbRef.current) {
        gsap.fromTo(
          flyThumbRef.current,
          { scale: 1.45, y: -36, opacity: 0 },
          { scale: 1, y: 0, opacity: 1, duration: 0.45, ease: "expo.out" }
        );
      }
    });

    const canvas = burstCanvasRef.current;
    if (canvas && panelRef.current) {
      const rect = panelRef.current.getBoundingClientRect();
      canvas.width = rect.width;
      canvas.height = rect.height;
      const ctx = canvas.getContext("2d");

      if (ctx) {
        const cx = rect.width / 2;
        const cy = rect.height / 2 + 28;
        const particles = Array.from({ length: 54 }, (_, idx) => {
          const angle = (idx / 54) * Math.PI * 2 + Math.random() * 0.25;
          const speed = 2.6 + Math.random() * 7.2;
          const colors = ["#fbbf24", "#60a5fa", "#a78bfa", "#ffffff"];
          return {
            x: cx,
            y: cy,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            r: 1.5 + Math.random() * 2.4,
            alpha: 1,
            color: colors[idx % colors.length],
          };
        });

        const drawBurst = () => {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          let alive = false;
          for (const pt of particles) {
            pt.x += pt.vx;
            pt.y += pt.vy;
            pt.vx *= 0.96;
            pt.vy *= 0.96;
            pt.alpha -= 0.024;
            if (pt.alpha > 0) {
              alive = true;
              ctx.globalAlpha = pt.alpha;
              ctx.fillStyle = pt.color;
              ctx.beginPath();
              ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
              ctx.fill();
            }
          }
          ctx.globalAlpha = 1;
          if (alive) requestAnimationFrame(drawBurst);
        };
        drawBurst();
      }
    }

    setTimeout(() => {
      router.push("/studio?from=upload");
    }, 620);
  };

  const handleImageFile = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setHintMessage("Please choose a PNG, JPG, or WebP image file.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setHintMessage("Image must be under 10 MB.");
      return;
    }

    setHintMessage(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        triggerDropTransition(file.name, reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleBoxAction = () => {
    if (promptText.trim()) {
      setHintMessage(
        "Text to 3D is coming soon — drop or attach an image to generate a 3D model now."
      );
      return;
    }
    fileInputRef.current?.click();
  };

  return (
    <section
      ref={panelRef}
      aria-label="3D Cinema Film Reels Showcase"
      className="relative h-[470px] w-full overflow-hidden rounded-[24px] border border-white/[0.09] bg-[radial-gradient(ellipse_at_50%_45%,#1a1f32_0%,#0e1018_55%,#09090c_100%)] select-none"
    >
      {/* 3D Curved 35mm Film Ribbons */}
      <div
        ref={reelsLayerRef}
        className={`absolute inset-0 transition-[filter] duration-500 ${
          inputFocused || draggingOver ? "blur-[6px] brightness-75" : ""
        }`}
      >
        <CinemaFilmReels3D
          items={items}
          clickedTarget={clickedTarget}
          onSelectModel={handleSelectFrame}
        />
      </div>

      {/* Soft edge & center readability vignette */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 bg-[radial-gradient(ellipse_at_center,rgba(10,10,14,0.48)_0%,rgba(10,10,14,0.16)_52%,rgba(8,7,6,0.78)_100%)]"
      />

      {/* Optional Projector Sound Mute Toggle (OFF by default) */}
      <button
        type="button"
        onClick={toggleAudio}
        title={
          audioEnabled
            ? "Mute cinema projector sound"
            : "Enable cinema projector click-whirr sound"
        }
        aria-label={
          audioEnabled ? "Mute projector sound" : "Enable projector sound"
        }
        className="absolute top-3.5 right-3.5 z-30 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/55 px-2.5 py-1 text-[11px] text-[#c8c8d2] backdrop-blur-md transition hover:border-white/30 hover:text-white"
      >
        {audioEnabled ? (
          <Volume2 className="h-3.5 w-3.5 text-amber-300" />
        ) : (
          <VolumeX className="h-3.5 w-3.5 text-[#8a8a93]" />
        )}
        <span className="hidden sm:inline">
          {audioEnabled ? "Sound on" : "Sound off"}
        </span>
      </button>

      {/* Particle Burst Canvas */}
      <canvas
        ref={burstCanvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-30"
      />

      {/* Projected Large Hero Name + Centered Frosted-Glass Input Box */}
      <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center px-4">
        <div className="pointer-events-auto mb-4 text-center drop-shadow-[0_10px_36px_rgba(0,0,0,0.9)]">
          <ForgeBrandTitle size="lg" waitForShutter />
        </div>

        <div
          ref={inputShellRef}
          data-center-box
          onDragOver={(e) => {
            e.preventDefault();
            setDraggingOver(true);
          }}
          onDragLeave={() => setDraggingOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDraggingOver(false);
            handleImageFile(e.dataTransfer.files?.[0]);
          }}
          className={`frosted-input-shell pointer-events-auto w-full max-w-[540px] transition-transform duration-300 ease-out ${
            draggingOver
              ? "scale-[1.045]"
              : inputFocused
                ? "scale-[1.03]"
                : "scale-100"
          }`}
        >
          <div className="frosted-input-box flex flex-col justify-between p-3.5">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => handleImageFile(e.target.files?.[0])}
            />

            {launchingThumb ? (
              <div className="flex items-center justify-center gap-3 py-3">
                <img
                  ref={flyThumbRef}
                  src={launchingThumb}
                  alt="Launching in Studio"
                  className="h-14 w-14 rounded-xl border border-white/25 bg-black/40 object-contain p-1"
                />
                <span className="text-xs font-medium text-white">
                  Opening Studio...
                </span>
              </div>
            ) : (
              <>
                <textarea
                  rows={inputFocused ? 3 : 2}
                  value={promptText}
                  onFocus={() => setInputFocused(true)}
                  onBlur={() => setInputFocused(false)}
                  onChange={(e) => {
                    setPromptText(e.target.value);
                    if (hintMessage) setHintMessage(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      handleBoxAction();
                    }
                  }}
                  placeholder="Drop an image, or describe the object you want in 3D..."
                  aria-label="Drop an image or describe the object you want in 3D"
                  className="w-full resize-none bg-transparent px-1.5 pt-0.5 text-sm text-white placeholder-[#c2c2cc]/85 outline-none transition-all duration-200"
                />

                <div className="mt-2 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      title="Upload image"
                      aria-label="Upload image"
                      className="flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.09] text-[#e4e4ec] transition hover:scale-105 hover:bg-white/[0.18] hover:text-white"
                    >
                      <Paperclip className="h-4 w-4" />
                    </button>
                    <span className="text-[11px] text-[#c2c2cc]">
                      {draggingOver
                        ? "Release to launch in Studio"
                        : "Image to 3D"}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={handleBoxAction}
                    title="Add image in Studio"
                    aria-label="Add image in Studio"
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#0a0a0a] shadow-[0_0_18px_rgba(255,255,255,0.35)] transition hover:scale-105 hover:bg-white/90"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        {hintMessage && (
          <div
            data-center-box
            className="pointer-events-auto mt-2.5 rounded-full border border-white/15 bg-[#141418]/90 px-3.5 py-1.5 text-xs text-[#e0e0e8] backdrop-blur-md"
          >
            {hintMessage}
          </div>
        )}
      </div>
    </section>
  );
}
