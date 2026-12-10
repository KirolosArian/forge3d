"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Archive, Box, Cpu, Loader2, Sparkles } from "lucide-react";
import UploadDeck from "./UploadDeck";
import ChronoVault from "./ChronoVault";
import EngineDiagnostics from "./EngineDiagnostics";
import {
  clearAllHistoryRecords,
  deleteHistoryRecord,
  listHistoryRecords,
  saveHistoryRecord,
} from "@/lib/history-store";
import { SPECIMEN_PRESETS, type SpecimenPreset } from "@/lib/samples";
import type {
  EngineErrorPayload,
  EngineHealthResult,
  EngineStatusResult,
  EngineSubmitResult,
  HistoryRecord,
  ModelStats,
  OutputFormat,
  PipelineStage,
  SynthesisOptions,
} from "@/lib/types";

const SynthesisChamber = dynamic(() => import("./SynthesisChamber"), {
  ssr: false,
  loading: () => (
    <div className="optical-panel reticle-corners flex min-h-[440px] lg:min-h-[640px] w-full flex-col items-center justify-center rounded-2xl p-8 text-center">
      <Loader2 className="h-8 w-8 animate-spin text-[#f5b963] mb-3" />
      <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#8b98ad]">
        Calibrating Spatial Optics...
      </p>
    </div>
  ),
});

type WorkspaceTab = "chamber" | "archive" | "engine";

const DEFAULT_OPTIONS: SynthesisOptions = {
  format: "glb",
  detail: "balanced",
  textureResolution: 2048,
  removeBackground: true,
  symmetryHint: "auto",
};

export default function ForgeWorkspace() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("chamber");
  const [health, setHealth] = useState<EngineHealthResult | null>(null);
  const [isCheckingHealth, setIsCheckingHealth] = useState(false);

  // Selected source image state
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [imageName, setImageName] = useState<string>("");
  const [imageMime, setImageMime] = useState<string>("image/png");
  const [imageDimensions, setImageDimensions] = useState<{
    width: number;
    height: number;
  } | null>(null);
  const [imageBytes, setImageBytes] = useState<number>(0);
  const [options, setOptions] = useState<SynthesisOptions>(DEFAULT_OPTIONS);

  // Active synthesis job state
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSynthesizing, setIsSynthesizing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [stage, setStage] = useState<PipelineStage>("photonic_normalization");
  const [stageLabel, setStageLabel] = useState("Standby");
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [error, setError] = useState<EngineErrorPayload | null>(null);

  // Active 3D Chamber display state
  const [specimenPreset, setSpecimenPreset] =
    useState<SpecimenPreset["id"]>("relic");
  const [activeModelUrl, setActiveModelUrl] = useState<string | undefined>(
    undefined
  );
  const [activeModelFormat, setActiveModelFormat] =
    useState<OutputFormat>("glb");
  const [activeModelTitle, setActiveModelTitle] =
    useState<string>("Chrono Astrolabe");
  const [activeStats, setActiveStats] = useState<ModelStats | undefined>(
    undefined
  );
  const [isGeneratedResult, setIsGeneratedResult] = useState(false);
  const [isSimulationResult, setIsSimulationResult] = useState(false);

  // Persistent Chrono-Vault History
  const [history, setHistory] = useState<HistoryRecord[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  // Subtle ambient cursor light coordinate
  const pointerGlowRef = useRef<HTMLDivElement | null>(null);
  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const elapsedTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3600);
    return () => clearTimeout(t);
  }, [toast]);

  // Ambient cursor caustic follower (desktop pointer only, reduced-motion safe)
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      window.matchMedia("(pointer: coarse)").matches
    ) {
      return;
    }

    const onMove = (e: PointerEvent) => {
      if (!pointerGlowRef.current) return;
      pointerGlowRef.current.style.transform = `translate3d(${e.clientX - 210}px, ${
        e.clientY - 210
      }px, 0)`;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, []);

  // Load Engine Health & History Vault on mount
  const fetchHealth = useCallback(async () => {
    setIsCheckingHealth(true);
    try {
      const res = await fetch("/api/health", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as EngineHealthResult;
        setHealth(data);
      }
    } catch {
      // Ignore transient offline health probe
    } finally {
      setIsCheckingHealth(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/health", { cache: "no-store" })
      .then((res) => (res.ok ? (res.json() as Promise<EngineHealthResult>) : null))
      .then((data) => {
        if (active && data) setHealth(data);
      })
      .catch(() => undefined);

    listHistoryRecords()
      .then((records) => {
        if (active) setHistory(records);
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, []);

  // Clean up polling timers on unmount
  const stopTimers = useCallback(() => {
    if (pollTimerRef.current) {
      clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    if (elapsedTimerRef.current) {
      clearInterval(elapsedTimerRef.current);
      elapsedTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => stopTimers();
  }, [stopTimers]);

  const handleSelectSpecimen = (presetId: SpecimenPreset["id"]) => {
    const meta = SPECIMEN_PRESETS.find((p) => p.id === presetId);
    setSpecimenPreset(presetId);
    setActiveModelUrl(undefined);
    setActiveModelFormat("glb");
    setActiveModelTitle(meta?.title ?? "Specimen");
    setActiveStats(undefined);
    setIsGeneratedResult(false);
    setIsSimulationResult(false);
  };

  const handleImageSelected = useCallback(
    (payload: {
      dataUrl: string;
      name: string;
      mimeType: string;
      width: number;
      height: number;
      bytes: number;
    }) => {
      setImageDataUrl(payload.dataUrl);
      setImageName(payload.name);
      setImageMime(payload.mimeType);
      setImageDimensions({ width: payload.width, height: payload.height });
      setImageBytes(payload.bytes);
      setError(null);
    },
    []
  );

  const handleClearImage = useCallback(() => {
    setImageDataUrl(null);
    setImageName("");
    setImageDimensions(null);
    setImageBytes(0);
    setError(null);
  }, []);

  const startPollingJob = useCallback(
    (
      jobId: string,
      baseRecord: HistoryRecord,
      startedAtMs: number
    ) => {
      stopTimers();
      let consecutiveErrors = 0;

      elapsedTimerRef.current = setInterval(() => {
        setElapsedSeconds((Date.now() - startedAtMs) / 1000);
      }, 150);

      const pollOnce = async () => {
        try {
          const res = await fetch(`/api/jobs/${encodeURIComponent(jobId)}`, {
            cache: "no-store",
          });
          const data = await res.json();

          if (!res.ok) {
            const errPayload = (data?.error ?? {
              code: "POLL_ERROR",
              message: "Failed to poll job status.",
              retryable: true,
            }) as EngineErrorPayload;

            if (errPayload.retryable && consecutiveErrors < 3) {
              consecutiveErrors++;
              pollTimerRef.current = setTimeout(pollOnce, 1200);
              return;
            }
            throw errPayload;
          }

          consecutiveErrors = 0;
          const status = data as EngineStatusResult;
          setProgress(status.progress);
          setStage(status.stage);
          setStageLabel(status.stageLabel);

          if (status.status === "completed") {
            stopTimers();
            setIsSynthesizing(false);
            setActiveJobId(null);

            const preset =
              (status.simulationPreset as SpecimenPreset["id"]) || "relic";
            const completedRecord: HistoryRecord = {
              ...baseRecord,
              status: "completed",
              modelUrl: status.modelUrl,
              simulationPreset: status.simulationPreset,
              stats: status.stats,
            };

            await saveHistoryRecord(completedRecord);
            setHistory((prev) => [
              completedRecord,
              ...prev.filter((r) => r.id !== completedRecord.id),
            ]);

            if (status.simulationPreset) {
              setSpecimenPreset(preset);
            }
            setActiveModelUrl(status.modelUrl);
            setActiveModelFormat(status.format);
            setActiveModelTitle(completedRecord.name);
            setActiveStats(status.stats);
            setIsGeneratedResult(true);
            setIsSimulationResult(status.mode === "simulation");
            showToast(
              status.mode === "simulation"
                ? "Chamber simulation complete — 3D mesh ready for inspection & export."
                : "3D synthesis complete — mesh loaded into chamber."
            );
            return;
          }

          if (status.status === "failed" || status.status === "cancelled") {
            stopTimers();
            setIsSynthesizing(false);
            setActiveJobId(null);
            const failErr = status.error ?? {
              code: "SYNTHESIS_FAILED",
              message: "3D generation failed on the inference engine.",
              retryable: true,
            };
            setError(failErr);

            const failedRecord: HistoryRecord = {
              ...baseRecord,
              status: status.status,
              errorMessage: failErr.message,
            };
            await saveHistoryRecord(failedRecord);
            setHistory((prev) => [
              failedRecord,
              ...prev.filter((r) => r.id !== failedRecord.id),
            ]);
            return;
          }

          pollTimerRef.current = setTimeout(pollOnce, 650);
        } catch (err) {
          stopTimers();
          setIsSynthesizing(false);
          setActiveJobId(null);
          const payload: EngineErrorPayload =
            err && typeof err === "object" && "code" in err
              ? (err as EngineErrorPayload)
              : {
                  code: "POLL_INTERRUPTED",
                  message: "Lost connection while polling generation progress.",
                  retryable: true,
                };
          setError(payload);
        }
      };

      pollTimerRef.current = setTimeout(pollOnce, 500);
    },
    [showToast, stopTimers]
  );

  const handleSubmitSynthesis = async (simulation: boolean) => {
    if (!imageDataUrl || isSubmitting || isSynthesizing) return;
    setError(null);
    setIsSubmitting(true);

    try {
      const res = await fetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageDataUrl,
          filename: imageName || "specimen.png",
          mimeType: imageMime,
          options,
          simulation,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(
          (data?.error as EngineErrorPayload) ?? {
            code: "SUBMIT_FAILED",
            message: "Unable to initiate 3D synthesis.",
            retryable: true,
          }
        );
        return;
      }

      const job = data as EngineSubmitResult;
      const cleanName =
        imageName.replace(/\.[^.]+$/, "") || "Synthesized Artifact";
      const record: HistoryRecord = {
        id: job.jobId,
        name: cleanName,
        sourceImageDataUrl: imageDataUrl,
        createdAt: job.createdAt,
        status: "processing",
        format: options.format,
        options,
        mode: job.mode,
      };

      setActiveJobId(job.jobId);
      setIsSynthesizing(true);
      setProgress(job.progress);
      setStage(job.stage);
      setStageLabel(job.stageLabel);
      setElapsedSeconds(0);
      setActiveModelTitle(cleanName);

      startPollingJob(job.jobId, record, Date.now());
    } catch {
      setError({
        code: "NETWORK_ERROR",
        message: "Could not reach Forge3D API server. Please check connectivity.",
        retryable: true,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancelSynthesis = async () => {
    const jobId = activeJobId;
    stopTimers();
    setIsSynthesizing(false);
    setActiveJobId(null);
    setProgress(0);
    setStageLabel("Aborted");
    showToast("Synthesis aborted.");
    if (jobId) {
      await fetch(`/api/jobs/${encodeURIComponent(jobId)}`, {
        method: "DELETE",
      }).catch(() => undefined);
    }
  };

  const handleOpenHistoryRecord = (record: HistoryRecord) => {
    setActiveModelUrl(record.modelUrl);
    setActiveModelFormat(record.format);
    setActiveModelTitle(record.name);
    setActiveStats(record.stats);
    setSpecimenPreset(
      (record.simulationPreset as SpecimenPreset["id"]) || "relic"
    );
    setIsGeneratedResult(true);
    setIsSimulationResult(record.mode === "simulation");
    setActiveTab("chamber");
    showToast(`Loaded "${record.name}" into Chamber.`);
  };

  const handleRenameRecord = async (id: string, nextName: string) => {
    const target = history.find((r) => r.id === id);
    if (!target) return;
    const updated = { ...target, name: nextName };
    await saveHistoryRecord(updated);
    setHistory((prev) => prev.map((r) => (r.id === id ? updated : r)));
    if (activeModelTitle === target.name && isGeneratedResult) {
      setActiveModelTitle(nextName);
    }
  };

  const handleDeleteRecord = async (id: string) => {
    await deleteHistoryRecord(id);
    setHistory((prev) => prev.filter((r) => r.id !== id));
    showToast("Removed model from Chrono-Vault.");
  };

  const handleClearAll = async () => {
    await clearAllHistoryRecords();
    setHistory([]);
    showToast("Chrono-Vault cleared.");
  };

  const modalConfigured = Boolean(health?.configured);

  return (
    <div className="relative min-h-screen flex flex-col">
      {/* Ambient cursor-tracking photonic glow */}
      <div
        ref={pointerGlowRef}
        aria-hidden="true"
        className="pointer-events-none fixed top-0 left-0 z-0 h-[420px] w-[420px] rounded-full opacity-35 blur-[90px] transition-opacity duration-500 hidden lg:block"
        style={{
          background:
            "radial-gradient(circle, rgba(245,185,99,0.22) 0%, rgba(103,232,249,0.08) 55%, transparent 75%)",
        }}
      />

      {/* Precision Telemetry Header */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#030407]/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {/* Kinetic Optical Brand Aperture */}
          <button
            type="button"
            onClick={() => setActiveTab("chamber")}
            className="flex items-center gap-3 text-left group cursor-pointer"
          >
            <div className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-[#f5b963]/45 bg-[#f5b963]/10 shadow-[0_0_24px_rgba(245,185,99,0.2)]">
              <svg
                viewBox="0 0 32 32"
                className="h-5 w-5 text-[#ffd89b] transition-transform duration-700 group-hover:rotate-90"
                fill="none"
                aria-hidden="true"
              >
                <circle
                  cx="16"
                  cy="16"
                  r="12"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeDasharray="6 3"
                />
                <polygon
                  points="16,6 25,16 16,26 7,16"
                  stroke="#67e8f9"
                  strokeWidth="1.6"
                />
                <circle cx="16" cy="16" r="2.6" fill="currentColor" />
              </svg>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-bold tracking-tight text-white">
                  FORGE<span className="text-[#f5b963]">3D</span>
                </span>
                <span className="hidden sm:inline-block rounded-full border border-white/15 px-2 py-0.5 font-mono text-[10px] uppercase tracking-widest text-[#8b98ad]">
                  v2126
                </span>
              </div>
              <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#8b98ad]">
                Photonic Image-to-3D Compiler
              </p>
            </div>
          </button>

          {/* 3-Mode Spatial Reticle Nav */}
          <nav
            aria-label="Primary Workspace Modes"
            className="flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.03] p-1"
          >
            <NavTabButton
              active={activeTab === "chamber"}
              onClick={() => setActiveTab("chamber")}
              icon={<Box className="h-3.5 w-3.5" />}
              label="01 Chamber"
            />
            <NavTabButton
              active={activeTab === "archive"}
              onClick={() => setActiveTab("archive")}
              icon={<Archive className="h-3.5 w-3.5" />}
              label="02 Archive"
              badge={history.length > 0 ? history.length : undefined}
            />
            <NavTabButton
              active={activeTab === "engine"}
              onClick={() => setActiveTab("engine")}
              icon={<Cpu className="h-3.5 w-3.5" />}
              label="03 Engine"
            />
          </nav>

          {/* Modal Engine Beacon */}
          <button
            type="button"
            onClick={() => setActiveTab("engine")}
            className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 font-mono text-[11px] transition-colors cursor-pointer ${
              modalConfigured
                ? "border-emerald-400/35 bg-emerald-950/40 text-emerald-200 hover:border-emerald-400/60"
                : "border-[#f5b963]/35 bg-[#f5b963]/10 text-[#ffd89b] hover:border-[#f5b963]/65"
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                modalConfigured
                  ? "bg-emerald-400 animate-orbit-pulse"
                  : "bg-[#f5b963]"
              }`}
            />
            <span>
              {modalConfigured ? "MODAL GPU: ONLINE" : "MODAL: STANDBY"}
            </span>
          </button>
        </div>
      </header>

      {/* Main Spatial Workspace */}
      <main className="relative z-10 mx-auto w-full max-w-[1600px] flex-1 px-4 py-5 sm:px-6">
        {activeTab === "chamber" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <div className="lg:col-span-4 xl:col-span-3 flex flex-col">
              <UploadDeck
                imageDataUrl={imageDataUrl}
                imageName={imageName}
                imageMime={imageMime}
                imageDimensions={imageDimensions}
                imageBytes={imageBytes}
                options={options}
                onOptionsChange={setOptions}
                onImageSelected={handleImageSelected}
                onClearImage={handleClearImage}
                onSubmitSynthesis={handleSubmitSynthesis}
                onCancelSynthesis={handleCancelSynthesis}
                isSubmitting={isSubmitting}
                isSynthesizing={isSynthesizing}
                progress={progress}
                stage={stage}
                stageLabel={stageLabel}
                elapsedSeconds={elapsedSeconds}
                error={error}
                onDismissError={() => setError(null)}
                health={health}
                onOpenEngineTab={() => setActiveTab("engine")}
              />
            </div>

            <div className="lg:col-span-8 xl:col-span-9 flex flex-col">
              <SynthesisChamber
                specimenPreset={specimenPreset}
                onSelectSpecimen={handleSelectSpecimen}
                modelUrl={activeModelUrl}
                modelFormat={activeModelFormat}
                modelTitle={activeModelTitle}
                isSynthesizing={isSynthesizing}
                progress={progress}
                stageLabel={stageLabel}
                sourceImageDataUrl={imageDataUrl}
                activeStats={activeStats}
                isGeneratedResult={isGeneratedResult}
                isSimulationMode={isSimulationResult}
                onExportToast={showToast}
              />
            </div>
          </div>
        )}

        {activeTab === "archive" && (
          <ChronoVault
            records={history}
            onOpenRecord={handleOpenHistoryRecord}
            onRenameRecord={handleRenameRecord}
            onDeleteRecord={handleDeleteRecord}
            onClearAll={handleClearAll}
            onGoToChamber={() => setActiveTab("chamber")}
          />
        )}

        {activeTab === "engine" && (
          <EngineDiagnostics
            health={health}
            isChecking={isCheckingHealth}
            onRefreshHealth={fetchHealth}
          />
        )}
      </main>

      {/* Subtle Precision Footer */}
      <footer className="relative z-10 border-t border-white/10 bg-black/30 px-4 py-3 text-[11px] font-mono text-[#8b98ad]">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5">
            <Sparkles className="h-3 w-3 text-[#f5b963]" />
            FORGE3D SPATIAL SYNTHESIS ENGINE · READY FOR VERCEL + MODAL
          </span>
          <span>
            DRAG TO ORBIT · SCROLL TO ZOOM · PASTE IMAGE WITH CTRL+V
          </span>
        </div>
      </footer>

      {/* Non-intrusive Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 rounded-xl border border-[#f5b963]/45 bg-[#080b12]/95 px-4 py-2.5 text-xs font-medium text-[#ffd89b] shadow-[0_14px_40px_rgba(0,0,0,0.75)] backdrop-blur-md animate-shutter"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

function NavTabButton({
  active,
  onClick,
  icon,
  label,
  badge,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  badge?: number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-all cursor-pointer ${
        active
          ? "bg-gradient-to-r from-[#f5b963]/25 to-[#67e8f9]/15 text-white border border-[#f5b963]/45 shadow-[0_0_20px_rgba(245,185,99,0.16)]"
          : "text-[#8b98ad] hover:text-white border border-transparent"
      }`}
    >
      {icon}
      <span>{label}</span>
      {typeof badge === "number" && (
        <span className="ml-0.5 rounded-full bg-white/15 px-1.5 py-0.2 font-mono text-[10px] text-white">
          {badge}
        </span>
      )}
    </button>
  );
}
