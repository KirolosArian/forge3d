"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Upload, Sparkles, Lock, ArrowRight, Image as ImageIcon } from "lucide-react";

const COMING_SOON_MODES = [
  { id: "text-to-3d", label: "Text to 3D" },
  { id: "texturing", label: "Texturing" },
  { id: "remesh", label: "Remesh" },
  { id: "rigging", label: "Rigging" },
];

export function CenterCommandBar() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [draggingOver, setDraggingOver] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Please select a PNG, JPG, or WebP image.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError("Image must be under 10 MB.");
      return;
    }

    setError(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        try {
          sessionStorage.setItem(
            "forge3d_pending_upload",
            JSON.stringify({
              name: file.name,
              dataUrl: reader.result,
            })
          );
        } catch {
          // If sessionStorage quota is exceeded, still open studio
        }
        router.push("/studio?from=upload");
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="pointer-events-auto relative z-20 mx-auto w-full max-w-2xl px-4">
      <div className="mb-5 text-center">
        <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/50 px-3.5 py-1 text-xs font-medium text-[#36f0d8] backdrop-blur-md">
          <Sparkles className="h-3.5 w-3.5" />
          <span>Spatial Image-to-3D Forge</span>
        </div>
        <h1 className="font-[family-name:var(--font-display)] text-4xl font-semibold tracking-tight text-white drop-shadow-[0_6px_28px_rgba(0,0,0,0.85)] sm:text-6xl">
          One image.{" "}
          <span className="bg-gradient-to-r from-[#36f0d8] via-[#f5f6f8] to-[#ff5d3a] bg-clip-text text-transparent">
            Real 3D geometry.
          </span>
        </h1>
        <p className="mx-auto mt-3 max-w-lg text-sm text-[#c6ccd8] drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)] sm:text-base">
          Drop any object photo to reconstruct a watertight 3D mesh with orbit
          inspection and GLB, OBJ, or STL export.
        </p>
      </div>

      {/* Frosted-Glass Command Bar */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDraggingOver(true);
        }}
        onDragLeave={() => setDraggingOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDraggingOver(false);
          handleFile(e.dataTransfer.files?.[0]);
        }}
        className={`glass-panel specular-border rounded-3xl p-3 transition-all duration-300 sm:p-4 ${
          draggingOver
            ? "scale-[1.015] border-[#36f0d8]/60 shadow-[0_0_50px_rgba(54,240,216,0.25)]"
            : ""
        }`}
      >
        {/* Mode pills */}
        <div className="no-scrollbar mb-3 flex items-center gap-1.5 overflow-x-auto pb-1">
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#36f0d8] px-3 py-1.5 text-xs font-semibold text-[#050609]">
            <ImageIcon className="h-3.5 w-3.5" />
            Image to 3D
          </span>
          {COMING_SOON_MODES.map((mode) => (
            <button
              key={mode.id}
              type="button"
              disabled
              title={`${mode.label} — Coming soon`}
              className="inline-flex shrink-0 cursor-not-allowed items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs text-[#626b7d]"
            >
              <Lock className="h-3 w-3 opacity-70" />
              <span>{mode.label}</span>
              <span className="rounded bg-white/8 px-1.5 py-0.5 font-mono text-[10px] text-[#9ba3b4]">
                Soon
              </span>
            </button>
          ))}
        </div>

        {/* Upload Drop Action Row */}
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => handleFile(e.target.files?.[0])}
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="group flex flex-1 items-center gap-3 rounded-2xl border border-dashed border-white/20 bg-black/35 px-4 py-3.5 text-left transition hover:border-[#36f0d8]/60 hover:bg-black/50"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/8 text-[#36f0d8] transition group-hover:scale-105 group-hover:bg-[#36f0d8]/20">
              <Upload className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-white">
                {draggingOver
                  ? "Release to open in Studio"
                  : "Upload or drop an image (PNG, JPG, WebP)"}
              </span>
              <span className="block text-xs text-[#8e95a5]">
                Best with centered objects on a clean background
              </span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => router.push("/studio")}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#36f0d8] to-[#26c9b4] px-5 py-3.5 text-sm font-semibold text-[#050609] shadow-[0_8px_30px_rgba(54,240,216,0.28)] transition hover:brightness-110"
          >
            <span>Launch Studio</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <p className="mt-2 px-1 text-xs text-[#ff5d3a]" role="alert">
            {error}
          </p>
        )}
      </div>

      <p className="mt-3 text-center font-mono text-[11px] tracking-wider text-[#8e95a5]/90 uppercase drop-shadow">
        Drag anywhere around the wall to explore in 3D space
      </p>
    </div>
  );
}
