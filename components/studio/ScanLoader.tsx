"use client";

/**
 * Lightweight generation loader: the input photo with a scanning beam.
 * Pure CSS transforms/opacity (GPU-composited), no WebGL, so it never stutters.
 */
export function ScanLoader({ imageUrl }: { imageUrl: string | null }) {
  return (
    <div className="absolute inset-0 flex items-center justify-center overflow-hidden">
      <div className="relative h-[62%] aspect-square">
        <div className="absolute -inset-10 rounded-full bg-[radial-gradient(circle,rgba(99,102,241,0.25),transparent_65%)] f3d-breathe" />
        <div className="relative h-full w-full overflow-hidden rounded-3xl border border-white/10 bg-[#0d0d12]">
          {imageUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={imageUrl} alt="" className="h-full w-full object-contain p-6 opacity-90" />
          )}
          <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.04)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.04)_1px,transparent_1px)] bg-[size:24px_24px]" />
          <div className="pointer-events-none absolute inset-x-0 top-0 h-1/3 f3d-scan">
            <div className="h-full w-full bg-gradient-to-b from-transparent via-cyan-300/15 to-cyan-300/35" />
            <div className="h-[2px] w-full bg-cyan-300 shadow-[0_0_18px_4px_rgba(103,232,249,0.7)]" />
          </div>
        </div>
      </div>
      <style>{`
        @keyframes f3dScan { 0% { transform: translateY(-100%); } 100% { transform: translateY(300%); } }
        @keyframes f3dBreathe { 0%,100% { opacity: .55; transform: scale(.96); } 50% { opacity: 1; transform: scale(1.04); } }
        .f3d-scan { animation: f3dScan 2.4s cubic-bezier(.45,0,.55,1) infinite; will-change: transform; }
        .f3d-breathe { animation: f3dBreathe 3.2s ease-in-out infinite; will-change: transform, opacity; }
        @media (prefers-reduced-motion: reduce) { .f3d-scan, .f3d-breathe { animation: none; } }
      `}</style>
    </div>
  );
}
