"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardPaste,
  Cpu,
  FileImage,
  Loader2,
  Play,
  RefreshCw,
  ScanLine,
  SlidersHorizontal,
  Sparkles,
  Upload,
  X,
  XCircle,
} from "lucide-react";
import { generateSampleImageDataUrl, SPECIMEN_PRESETS } from "@/lib/samples";
import type {
  EngineErrorPayload,
  EngineHealthResult,
  OutputFormat,
  PipelineStage,
  SymmetryHint,
  SynthesisOptions,
  TextureResolution,
  TopologyDetail,
} from "@/lib/types";

interface UploadDeckProps {
  imageDataUrl: string | null;
  imageName: string;
  imageMime: string;
  imageDimensions: { width: number; height: number } | null;
  imageBytes: number;
  options: SynthesisOptions;
  onOptionsChange: (next: SynthesisOptions) => void;
  onImageSelected: (payload: {
    dataUrl: string;
    name: string;
    mimeType: string;
    width: number;
    height: number;
    bytes: number;
  }) => void;
  onClearImage: () => void;
  onSubmitSynthesis: (simulation: boolean) => void;
  onCancelSynthesis: () => void;
  isSubmitting: boolean;
  isSynthesizing: boolean;
  progress: number;
  stage: PipelineStage;
  stageLabel: string;
  elapsedSeconds: number;
  error: EngineErrorPayload | null;
  onDismissError: () => void;
  health: EngineHealthResult | null;
  onOpenEngineTab: () => void;
}

const MAX_BYTES = 15 * 1024 * 1024;
const VALID_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
]);

const PIPELINE_STEPS: { id: PipelineStage; label: string; threshold: number }[] =
  [
    {
      id: "photonic_normalization",
      label: "Photonic Normalization",
      threshold: 0,
    },
    { id: "depth_tomography", label: "Depth Tomography", threshold: 20 },
    { id: "implicit_sdf", label: "Implicit Neural SDF", threshold: 45 },
    { id: "mesh_extraction", label: "Marching Tetrahedra", threshold: 70 },
    { id: "pbr_baking", label: "PBR UV & Albedo Bake", threshold: 88 },
  ];

export default function UploadDeck({
  imageDataUrl,
  imageName,
  imageDimensions,
  imageBytes,
  options,
  onOptionsChange,
  onImageSelected,
  onClearImage,
  onSubmitSynthesis,
  onCancelSynthesis,
  isSubmitting,
  isSynthesizing,
  progress,
  stageLabel,
  elapsedSeconds,
  error,
  onDismissError,
  health,
  onOpenEngineTab,
}: UploadDeckProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const processFile = useCallback(
    (file: File) => {
      setValidationError(null);
      onDismissError();

      const mime = file.type.toLowerCase();
      if (!VALID_MIMES.has(mime)) {
        setValidationError(
          `Unsupported format "${file.type || "unknown"}". Please drop a PNG, JPEG, or WebP image.`
        );
        return;
      }

      if (file.size > MAX_BYTES) {
        setValidationError(
          `Image is ${(file.size / (1024 * 1024)).toFixed(1)} MB. Maximum supported size is 15 MB.`
        );
        return;
      }

      const reader = new FileReader();
      reader.onload = () => {
        const rawUrl = String(reader.result ?? "");
        const img = new Image();
        img.onload = () => {
          // Optimize oversized images (> 2.8 MB base64) so Vercel serverless
          // requests stay safely under the 4.5 MB payload limit while preserving alpha.
          const MAX_PAYLOAD_CHARS = 2_900_000;
          if (rawUrl.length <= MAX_PAYLOAD_CHARS) {
            onImageSelected({
              dataUrl: rawUrl,
              name: file.name,
              mimeType: mime,
              width: img.naturalWidth,
              height: img.naturalHeight,
              bytes: file.size,
            });
            return;
          }

          const maxEdge = 1600;
          const scale = Math.min(
            1,
            maxEdge / Math.max(img.naturalWidth, img.naturalHeight)
          );
          const targetW = Math.max(1, Math.round(img.naturalWidth * scale));
          const targetH = Math.max(1, Math.round(img.naturalHeight * scale));
          const canvas = document.createElement("canvas");
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            setValidationError(
              "Unable to optimize large image for upload. Please resize below 3 MB."
            );
            return;
          }
          ctx.drawImage(img, 0, 0, targetW, targetH);
          const optimizedUrl = canvas.toDataURL("image/webp", 0.92);
          onImageSelected({
            dataUrl: optimizedUrl,
            name: file.name,
            mimeType: "image/webp",
            width: targetW,
            height: targetH,
            bytes: Math.round((optimizedUrl.length * 3) / 4),
          });
        };
        img.onerror = () => {
          setValidationError(
            "Could not decode this image file. It may be corrupted."
          );
        };
        img.src = rawUrl;
      };
      reader.onerror = () => {
        setValidationError("Failed to read file from disk.");
      };
      reader.readAsDataURL(file);
    },
    [onDismissError, onImageSelected]
  );

  // Support global Ctrl+V image paste while in the Chamber
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (isSynthesizing) return;
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            processFile(file);
            break;
          }
        }
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [isSynthesizing, processFile]);

  const handleLoadSample = (presetId: (typeof SPECIMEN_PRESETS)[number]["id"]) => {
    setValidationError(null);
    onDismissError();
    const dataUrl = generateSampleImageDataUrl(presetId);
    const preset = SPECIMEN_PRESETS.find((p) => p.id === presetId);
    onImageSelected({
      dataUrl,
      name: `${preset?.title ?? presetId}.png`,
      mimeType: "image/png",
      width: 512,
      height: 512,
      bytes: Math.round((dataUrl.length * 3) / 4),
    });
  };

  const isModalStandby = health ? !health.configured : false;

  return (
    <aside
      aria-label="Synthesis Control Deck"
      className="flex flex-col gap-3.5 w-full"
    >
      {/* Optical Aperture Upload / Preview Card */}
      <div className="optical-panel reticle-corners rounded-2xl p-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <ScanLine className="h-4 w-4 text-[#f5b963]" />
            <h1 className="text-xs font-mono uppercase tracking-[0.2em] text-white/90">
              01 // Source Tomography
            </h1>
          </div>
          {imageDataUrl && !isSynthesizing && (
            <button
              type="button"
              onClick={() => {
                setValidationError(null);
                onClearImage();
              }}
              className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-mono text-[#8b98ad] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="h-3 w-3" />
              Clear
            </button>
          )}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) processFile(file);
            e.target.value = "";
          }}
        />

        {!imageDataUrl ? (
          <div
            role="button"
            tabIndex={0}
            aria-label="Upload an image by clicking, dragging and dropping, or pasting from clipboard"
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              const file = e.dataTransfer.files?.[0];
              if (file) processFile(file);
            }}
            className={`group relative flex flex-col items-center justify-center rounded-xl border border-dashed px-4 py-7 text-center transition-all cursor-pointer ${
              isDragging
                ? "border-[#f5b963] bg-[#f5b963]/10 shadow-[0_0_32px_rgba(245,185,99,0.2)]"
                : "border-white/15 bg-white/[0.02] hover:border-[#f5b963]/55 hover:bg-white/[0.04]"
            }`}
          >
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-[#f5b963]/35 bg-[#f5b963]/10 text-[#ffd89b] transition-transform duration-300 group-hover:scale-110">
              <Upload className="h-5 w-5" />
            </div>
            <p className="text-sm font-medium text-white">
              Drop reference image into aperture
            </p>
            <p className="mt-1 text-xs text-[#8b98ad]">
              PNG, JPEG, WebP up to 15 MB · Click or{" "}
              <span className="inline-flex items-center gap-0.5 font-mono text-white/80">
                <ClipboardPaste className="h-3 w-3" /> Ctrl+V
              </span>
            </p>
          </div>
        ) : (
          <div className="relative overflow-hidden rounded-xl border border-white/15 bg-black/50">
            <div className="relative aspect-[16/10] w-full flex items-center justify-center overflow-hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imageDataUrl}
                alt={`Uploaded reference: ${imageName}`}
                className="h-full w-full object-contain p-2"
              />
              {/* Animated Laser Tomography Scanline during active synthesis */}
              {isSynthesizing && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-8 bg-gradient-to-b from-transparent via-[#67e8f9]/45 to-transparent border-b border-[#67e8f9] animate-tomography"
                />
              )}
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-white/10 bg-black/60 px-3 py-2 text-[11px] font-mono text-[#8b98ad]">
              <span className="inline-flex items-center gap-1.5 truncate text-white/90">
                <FileImage className="h-3.5 w-3.5 text-[#f5b963] shrink-0" />
                <span className="truncate">{imageName}</span>
              </span>
              <span className="shrink-0">
                {imageDimensions
                  ? `${imageDimensions.width}×${imageDimensions.height}`
                  : ""}{" "}
                · {(imageBytes / 1024).toFixed(0)} KB
              </span>
            </div>
          </div>
        )}

        {/* Quick Sample Loaders */}
        {!isSynthesizing && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-mono text-[#8b98ad] mr-1">
              SAMPLES:
            </span>
            {SPECIMEN_PRESETS.map((sample) => (
              <button
                key={sample.id}
                type="button"
                onClick={() => handleLoadSample(sample.id)}
                className="rounded-md border border-white/10 bg-white/[0.03] px-2 py-1 text-[11px] text-[#cbd5e1] hover:border-[#f5b963]/50 hover:text-[#ffd89b] transition-colors cursor-pointer"
              >
                {sample.title.split(" ")[0]}
              </button>
            ))}
          </div>
        )}

        {/* Validation Error */}
        {validationError && (
          <div
            role="alert"
            className="mt-3 flex items-start gap-2 rounded-xl border border-rose-400/40 bg-rose-950/50 p-3 text-xs text-rose-200 animate-shutter"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
            <span>{validationError}</span>
          </div>
        )}
      </div>

      {/* Active Pipeline Telemetry OR Synthesis Parameters */}
      {isSynthesizing ? (
        <div
          className="optical-panel rounded-2xl p-4 animate-shutter"
          aria-live="polite"
        >
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin text-[#67e8f9]" />
              <span className="font-mono text-xs uppercase tracking-[0.16em] text-[#67e8f9]">
                Synthesis Telemetry
              </span>
            </div>
            <span className="font-mono text-xs text-white/80">
              {elapsedSeconds.toFixed(1)}s
            </span>
          </div>

          <div className="space-y-2 mb-4">
            {PIPELINE_STEPS.map((step, index) => {
              const done =
                progress >=
                (PIPELINE_STEPS[index + 1]?.threshold ?? 100);
              const active = !done && progress >= step.threshold;
              return (
                <div
                  key={step.id}
                  className={`flex items-center justify-between rounded-lg border px-3 py-2 text-xs transition-colors ${
                    active
                      ? "border-[#67e8f9]/45 bg-[#67e8f9]/10 text-white"
                      : done
                      ? "border-emerald-400/25 bg-emerald-500/5 text-emerald-200"
                      : "border-white/5 bg-white/[0.015] text-[#8b98ad]"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    {done ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                    ) : active ? (
                      <span className="h-2 w-2 rounded-full bg-[#67e8f9] animate-ping" />
                    ) : (
                      <span className="h-1.5 w-1.5 rounded-full bg-white/25" />
                    )}
                    {step.label}
                  </span>
                  <span className="font-mono text-[10px] opacity-75">
                    {done ? "OK" : active ? `${progress}%` : "WAIT"}
                  </span>
                </div>
              );
            })}
          </div>

          <p className="text-[11px] font-mono text-[#8b98ad] mb-3">
            STAGE: {stageLabel}
          </p>

          <button
            type="button"
            onClick={onCancelSynthesis}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-400/35 bg-rose-950/40 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-rose-200 hover:bg-rose-900/50 transition-colors cursor-pointer"
          >
            <XCircle className="h-4 w-4" />
            Abort Synthesis
          </button>
        </div>
      ) : (
        <div className="optical-panel rounded-2xl p-4">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-[#f5b963]" />
              <h2 className="text-xs font-mono uppercase tracking-[0.2em] text-white/90">
                02 // Reconstruction Rig
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="text-[11px] font-mono text-[#8b98ad] hover:text-[#ffd89b] transition-colors cursor-pointer"
            >
              {showAdvanced ? "Compact" : "Advanced"}
            </button>
          </div>

          {/* Output Format */}
          <div className="mb-3">
            <label className="block text-[11px] font-mono uppercase tracking-wider text-[#8b98ad] mb-1.5">
              Output Format
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {(["glb", "obj", "stl"] as OutputFormat[]).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => onOptionsChange({ ...options, format: fmt })}
                  className={`rounded-lg border py-1.5 text-xs font-mono uppercase transition-all cursor-pointer ${
                    options.format === fmt
                      ? "border-[#f5b963]/65 bg-[#f5b963]/15 text-[#ffd89b]"
                      : "border-white/10 bg-white/[0.02] text-[#8b98ad] hover:text-white"
                  }`}
                >
                  .{fmt}
                </button>
              ))}
            </div>
          </div>

          {/* Topology Density */}
          <div className="mb-3">
            <label className="block text-[11px] font-mono uppercase tracking-wider text-[#8b98ad] mb-1.5">
              Topology Resolution
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: "draft", label: "Draft" },
                  { id: "balanced", label: "Balanced" },
                  { id: "ultra", label: "Ultra" },
                ] as { id: TopologyDetail; label: string }[]
              ).map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => onOptionsChange({ ...options, detail: d.id })}
                  className={`rounded-lg border py-1.5 text-xs font-medium transition-all cursor-pointer ${
                    options.detail === d.id
                      ? "border-[#67e8f9]/60 bg-[#67e8f9]/12 text-[#a5f3fc]"
                      : "border-white/10 bg-white/[0.02] text-[#8b98ad] hover:text-white"
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>

          {/* Advanced Parameters */}
          {showAdvanced && (
            <div className="space-y-3 pt-2 pb-3 border-t border-white/10 animate-shutter">
              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-[#8b98ad] mb-1.5">
                  PBR Texture Map
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {([1024, 2048, 4096] as TextureResolution[]).map((res) => (
                    <button
                      key={res}
                      type="button"
                      onClick={() =>
                        onOptionsChange({ ...options, textureResolution: res })
                      }
                      className={`rounded-lg border py-1 text-[11px] font-mono cursor-pointer ${
                        options.textureResolution === res
                          ? "border-[#f5b963]/60 bg-[#f5b963]/15 text-[#ffd89b]"
                          : "border-white/10 bg-white/[0.02] text-[#8b98ad]"
                      }`}
                    >
                      {res / 1024}K
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-[#8b98ad] mb-1.5">
                  Symmetry Prior
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(["auto", "bilateral", "none"] as SymmetryHint[]).map(
                    (sym) => (
                      <button
                        key={sym}
                        type="button"
                        onClick={() =>
                          onOptionsChange({ ...options, symmetryHint: sym })
                        }
                        className={`rounded-lg border py-1 text-[11px] capitalize cursor-pointer ${
                          options.symmetryHint === sym
                            ? "border-[#67e8f9]/60 bg-[#67e8f9]/12 text-[#a5f3fc]"
                            : "border-white/10 bg-white/[0.02] text-[#8b98ad]"
                        }`}
                      >
                        {sym}
                      </button>
                    )
                  )}
                </div>
              </div>

              <label className="flex items-center justify-between rounded-lg border border-white/10 bg-white/[0.02] px-3 py-2 cursor-pointer">
                <span className="text-xs text-white/90">
                  Isolate Subject Alpha
                </span>
                <input
                  type="checkbox"
                  checked={options.removeBackground}
                  onChange={(e) =>
                    onOptionsChange({
                      ...options,
                      removeBackground: e.target.checked,
                    })
                  }
                  className="h-4 w-4 accent-[#f5b963]"
                />
              </label>
            </div>
          )}

          {/* Engine Error Diagnostic */}
          {error && (
            <div
              role="alert"
              className="mb-3 rounded-xl border border-amber-400/40 bg-amber-950/35 p-3 text-xs animate-shutter"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-[#f5b963] mt-0.5" />
                  <div>
                    <p className="font-mono text-[11px] uppercase tracking-wider text-[#ffd89b]">
                      {error.code}
                    </p>
                    <p className="mt-1 text-white/85 leading-relaxed">
                      {error.message}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onDismissError}
                  aria-label="Dismiss error"
                  className="text-white/50 hover:text-white cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="mt-2.5 flex flex-wrap gap-2">
                {error.code === "MODAL_NOT_CONFIGURED" ? (
                  <>
                    <button
                      type="button"
                      onClick={() => onSubmitSynthesis(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#67e8f9]/20 border border-[#67e8f9]/45 px-2.5 py-1.5 text-[11px] font-semibold text-[#a5f3fc] hover:bg-[#67e8f9]/30 transition-colors cursor-pointer"
                    >
                      <Play className="h-3 w-3" />
                      Run Chamber Simulation
                    </button>
                    <button
                      type="button"
                      onClick={onOpenEngineTab}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-2.5 py-1.5 text-[11px] text-white/80 hover:text-white cursor-pointer"
                    >
                      <Cpu className="h-3 w-3" />
                      Modal Setup
                    </button>
                  </>
                ) : error.retryable ? (
                  <button
                    type="button"
                    onClick={() => onSubmitSynthesis(false)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#f5b963]/20 border border-[#f5b963]/45 px-2.5 py-1.5 text-[11px] font-semibold text-[#ffd89b] hover:bg-[#f5b963]/30 cursor-pointer"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Retry Request
                  </button>
                ) : null}
              </div>
            </div>
          )}

          {/* Primary Synthesis Action */}
          <div className="space-y-2">
            <button
              type="button"
              disabled={!imageDataUrl || isSubmitting}
              onClick={() => onSubmitSynthesis(false)}
              className="btn-photonic w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#f5b963] via-[#ffd89b] to-[#f5b963] px-4 py-3 text-sm font-bold text-[#05070e] shadow-[0_10px_35px_-8px_rgba(245,185,99,0.55)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Submitting to Engine...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Initiate 3D Synthesis
                </>
              )}
            </button>

            {isModalStandby && (
              <button
                type="button"
                disabled={!imageDataUrl || isSubmitting}
                onClick={() => onSubmitSynthesis(true)}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#67e8f9]/30 bg-[#67e8f9]/[0.06] px-3 py-2 text-xs font-medium text-[#a5f3fc] hover:bg-[#67e8f9]/[0.14] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <Play className="h-3.5 w-3.5" />
                Preview Chamber Simulation (Modal Standby)
              </button>
            )}
          </div>
        </div>
      )}
    </aside>
  );
}
