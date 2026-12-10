"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { X, ArrowUpRight, Move } from "lucide-react";
import type { ShowcaseItem } from "@/lib/showcase";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { useDeviceTier } from "@/hooks/useDeviceTier";
import { CenterCommandBar } from "@/components/home/CenterCommandBar";

interface WallCardNode {
  item: ShowcaseItem;
  baseX: number;
  baseY: number;
  depth: number; // 0.35 (far) -> 1.0 (near)
  width: number;
  height: number;
}

const WORLD_W = 2800;
const WORLD_H = 1850;

function wrapCoord(value: number, span: number): number {
  const half = span / 2;
  return ((((value + half) % span) + span) % span) - half;
}

function deterministicHash(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export function InfiniteDepthWall({ items }: { items: ShowcaseItem[] }) {
  const router = useRouter();
  const reducedMotion = useReducedMotion();
  const { tier } = useDeviceTier();

  const stageRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [selectedItem, setSelectedItem] = useState<ShowcaseItem | null>(null);

  // Build deterministic spatial field across 3 depth strata
  const nodes: WallCardNode[] = useMemo(() => {
    const count = tier === "lite" ? Math.min(26, items.length) : Math.min(48, items.length);
    const cols = tier === "lite" ? 6 : 8;
    const rows = Math.ceil(count / cols);
    const cellW = WORLD_W / cols;
    const cellH = WORLD_H / rows;

    return items.slice(0, count).map((item, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const jitterX = (deterministicHash(idx * 3 + 1) - 0.5) * cellW * 0.52;
      const jitterY = (deterministicHash(idx * 3 + 2) - 0.5) * cellH * 0.52;

      const baseX = (col - cols / 2 + 0.5) * cellW + jitterX;
      const baseY = (row - rows / 2 + 0.5) * cellH + jitterY;

      const depthBand = idx % 3;
      const depth =
        depthBand === 0
          ? 0.42 + deterministicHash(idx + 11) * 0.14
          : depthBand === 1
            ? 0.68 + deterministicHash(idx + 23) * 0.14
            : 0.92 + deterministicHash(idx + 37) * 0.14;

      const width = 180 + Math.round(deterministicHash(idx + 51) * 56);
      const height = Math.round(width * (0.85 + deterministicHash(idx + 67) * 0.35));

      return { item, baseX, baseY, depth, width, height };
    });
  }, [items, tier]);

  // Physics state stored in refs for 60fps zero-re-render dragging & inertia
  const physicsRef = useRef({
    offsetX: 0,
    offsetY: 0,
    velX: 0.45,
    velY: -0.22,
    isDragging: false,
    lastClientX: 0,
    lastClientY: 0,
    dragDistance: 0,
    tiltX: 0,
    tiltY: 0,
    targetTiltX: 0,
    targetTiltY: 0,
  });

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    let rafId = 0;

    const renderFrame = () => {
      const p = physicsRef.current;
      const vw = stage.clientWidth || window.innerWidth;
      const vh = stage.clientHeight || window.innerHeight;

      if (!reducedMotion && !p.isDragging) {
        p.offsetX += p.velX;
        p.offsetY += p.velY;

        // Smooth exponential damping back toward gentle autonomous drift
        const baseDriftX = 0.38;
        const baseDriftY = -0.18;
        p.velX = p.velX * 0.945 + baseDriftX * 0.055;
        p.velY = p.velY * 0.945 + baseDriftY * 0.055;
      }

      p.tiltX += (p.targetTiltX - p.tiltX) * 0.08;
      p.tiltY += (p.targetTiltY - p.tiltY) * 0.08;

      for (let i = 0; i < nodes.length; i++) {
        const el = cardRefs.current[i];
        if (!el) continue;
        const node = nodes[i];

        // Parallax drift scaled by depth
        const x = wrapCoord(node.baseX + p.offsetX * node.depth, WORLD_W);
        const y = wrapCoord(node.baseY + p.offsetY * node.depth, WORLD_H);

        // Distance from viewport center softens far/edge cards
        const distNorm = Math.hypot(x / (vw * 0.72), y / (vh * 0.72));
        const depthOpacity = Math.min(1, Math.max(0.14, node.depth * 1.05 - 0.15));
        const edgeFade = Math.max(0.08, 1 - Math.max(0, distNorm - 0.75) * 0.85);
        const opacity = depthOpacity * edgeFade;

        const scale = 0.58 + node.depth * 0.44;
        const screenX = vw / 2 + x + p.tiltX * node.depth * 18;
        const screenY = vh / 2 + y + p.tiltY * node.depth * 14;

        el.style.transform = `translate3d(${screenX.toFixed(1)}px, ${screenY.toFixed(1)}px, 0) translate(-50%, -50%) scale(${scale.toFixed(3)})`;
        el.style.opacity = opacity.toFixed(3);
        el.style.zIndex = String(Math.round(node.depth * 20));
      }

      if (!reducedMotion) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    renderFrame();
    return () => cancelAnimationFrame(rafId);
  }, [nodes, reducedMotion]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Ignore pointer down originating from the center command bar or modal
    if ((e.target as HTMLElement).closest("[data-wall-stop]")) return;

    const p = physicsRef.current;
    p.isDragging = true;
    p.lastClientX = e.clientX;
    p.lastClientY = e.clientY;
    p.dragDistance = 0;
    p.velX = 0;
    p.velY = 0;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = physicsRef.current;
    const vw = window.innerWidth || 1;
    const vh = window.innerHeight || 1;
    p.targetTiltX = (e.clientX / vw - 0.5) * -1.4;
    p.targetTiltY = (e.clientY / vh - 0.5) * -1.4;

    if (!p.isDragging) return;
    const dx = e.clientX - p.lastClientX;
    const dy = e.clientY - p.lastClientY;
    p.lastClientX = e.clientX;
    p.lastClientY = e.clientY;
    p.dragDistance += Math.hypot(dx, dy);

    p.offsetX += dx;
    p.offsetY += dy;
    p.velX = dx * 0.85;
    p.velY = dy * 0.85;
  };

  const handlePointerUp = () => {
    physicsRef.current.isDragging = false;
  };

  return (
    <section
      aria-label="Interactive 3D showcase wall"
      className="relative flex min-h-[94vh] w-full items-center justify-center overflow-hidden pt-20 pb-10 select-none"
    >
      {/* Draggable infinite wall canvas */}
      <div
        ref={stageRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="absolute inset-0 cursor-grab touch-pan-y active:cursor-grabbing"
      >
        {nodes.map((node, index) => (
          <button
            key={node.item.id}
            ref={(el) => {
              cardRefs.current[index] = el;
            }}
            type="button"
            onClick={() => {
              if (physicsRef.current.dragDistance > 8) return;
              setSelectedItem(node.item);
            }}
            style={{
              width: `${node.width}px`,
              height: `${node.height}px`,
            }}
            className="group absolute top-0 left-0 overflow-hidden rounded-2xl border border-white/12 bg-[#0c0f16]/85 shadow-[0_20px_50px_rgba(0,0,0,0.65)] transition-[border-color,box-shadow] duration-300 will-change-transform hover:z-30 hover:border-[#36f0d8]/60 hover:shadow-[0_0_32px_rgba(54,240,216,0.22)] focus-visible:outline-2 focus-visible:outline-[#36f0d8]"
          >
            <img
              src={node.item.image}
              alt={node.item.title}
              draggable={false}
              loading={index < 16 ? "eager" : "lazy"}
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
            />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent p-3 opacity-0 transition-opacity duration-300 group-hover:opacity-100">
              <p className="truncate text-left text-xs font-medium text-white">
                {node.item.title}
              </p>
              <p className="text-left font-mono text-[10px] text-[#36f0d8] uppercase">
                {node.item.category}
              </p>
            </div>
          </button>
        ))}
      </div>

      {/* Radial vignette to keep center bar crisp & readable */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 bg-[radial-gradient(circle_at_center,rgba(5,6,9,0.78)_0%,rgba(5,6,9,0.42)_42%,rgba(5,6,9,0.18)_100%)]"
      />

      {/* Drag Hint Badge */}
      <div className="pointer-events-none absolute bottom-5 left-6 z-20 hidden items-center gap-2 rounded-full border border-white/10 bg-black/50 px-3 py-1.5 font-mono text-[11px] text-[#9ba3b4] backdrop-blur-md sm:inline-flex">
        <Move className="h-3.5 w-3.5 text-[#36f0d8]" />
        <span>Drag wall with inertia</span>
      </div>

      {/* Center Frosted-Glass Command Bar */}
      <div data-wall-stop className="relative z-20 w-full">
        <CenterCommandBar />
      </div>

      {/* Quick Inspect Lightbox Modal (no author names shown) */}
      {selectedItem && (
        <div
          data-wall-stop
          role="dialog"
          aria-modal="true"
          aria-label={selectedItem.title}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
          onClick={() => setSelectedItem(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="glass-panel specular-border relative w-full max-w-lg overflow-hidden rounded-3xl p-5"
          >
            <button
              type="button"
              aria-label="Close preview"
              onClick={() => setSelectedItem(null)}
              className="absolute top-4 right-4 z-10 flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-black/60 text-white transition hover:bg-white/15"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#090b10]">
              <img
                src={selectedItem.image}
                alt={selectedItem.title}
                className="aspect-square w-full object-contain p-4"
              />
            </div>

            <div className="mt-4 flex items-center justify-between gap-4">
              <div>
                <span className="inline-block rounded-full border border-[#36f0d8]/30 bg-[#36f0d8]/10 px-2.5 py-0.5 font-mono text-[11px] text-[#36f0d8] uppercase">
                  {selectedItem.category}
                </span>
                <h3 className="mt-1.5 font-[family-name:var(--font-display)] text-xl font-semibold text-white">
                  {selectedItem.title}
                </h3>
              </div>

              <button
                type="button"
                onClick={() => {
                  const id = selectedItem.id;
                  setSelectedItem(null);
                  router.push(`/studio?example=${encodeURIComponent(id)}`);
                }}
                className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-[#36f0d8] px-4 py-2.5 text-xs font-semibold text-[#050609] transition hover:bg-[#5ef7e3]"
              >
                <span>Open in Studio</span>
                <ArrowUpRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
