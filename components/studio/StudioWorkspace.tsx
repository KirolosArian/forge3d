"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import * as THREE from "three";
import {
  Upload,
  Sparkles,
  Lock,
  Cpu,
  AlertTriangle,
  Download,
  RotateCcw,
  Sun,
  Grid3x3,
  Box,
  Play,
  BookmarkPlus,
  Check,
  Image as ImageIcon,
  Bone,
} from "lucide-react";
import type { ShowcaseItem } from "@/lib/showcase";
import type { GenerationFormat } from "@/lib/engine";
import {
  exportGeometryToGLB,
  exportGeometryToOBJ,
  exportGeometryToSTL,
} from "@/lib/mesh-export";
import { ParticleAssemblyScene } from "@/components/studio/ParticleAssemblyScene";
import { ScanLoader } from "@/components/studio/ScanLoader";
import {
  ModelViewer3D,
  type LightingPreset,
} from "@/components/studio/ModelViewer3D";
import { RigAnimateWorkspace } from "@/components/studio/RigAnimateWorkspace";
import { AnimatedNumber } from "@/components/effects/AnimatedText";

const DISABLED_TOOLS = [{ id: "text", label: "Text to 3D" }];

/** Showcase examples are plain URLs; the engine needs the image bytes. */
async function toDataUrl(src: string): Promise<string> {
  if (src.startsWith("data:")) return src;
  const blob = await (await fetch(src)).blob();
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

type SurfaceCleanup = "raw" | "clean" | "smooth" | "remesh";
const SURFACE_OPTIONS: { value: SurfaceCleanup; label: string; hint: string }[] = [
  { value: "clean", label: "Clean", hint: "Removes floating bits and broken edges" },
  { value: "smooth", label: "Smooth", hint: "Clean + light smoothing for jagged surfaces" },
  { value: "remesh", label: "Even remesh", hint: "Clean + evenly sized triangles (slower)" },
  { value: "raw", label: "Raw", hint: "Exactly what the model produced" },
];

type StudioStage = "idle" | "assembling" | "viewer" | "rig_animate";

export function StudioWorkspace({
  examples,
}: {
  examples: ShowcaseItem[];
}) {
  const searchParams = useSearchParams();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const initialExampleId = searchParams.get("example");
  const initialExample = initialExampleId
    ? examples.find((item) => item.id === initialExampleId)
    : undefined;

  const [imageName, setImageName] = useState<string>(
    initialExample ? `${initialExample.title}.webp` : ""
  );
  const [imageUrl, setImageUrl] = useState<string | null>(
    initialExample ? initialExample.image : null
  );
  const [format, setFormat] = useState<GenerationFormat>("glb");
  const [targetFaces, setTargetFaces] = useState<number>(30000);
  const [withColors, setWithColors] = useState<boolean>(true);
  const [cleanup, setCleanup] = useState<SurfaceCleanup>("clean");

  const [engineConfigured, setEngineConfigured] = useState<boolean | null>(null);
  const [stage, setStage] = useState<StudioStage>("idle");
  const [progress, setProgress] = useState<number>(0);
  // Smoothly animated value shown in the UI (eases toward the real progress
  // and creeps forward between server polls so the bar never looks frozen).
  const [shownProgress, setShownProgress] = useState<number>(0);
  const [modelLoading, setModelLoading] = useState<boolean>(false);
  // GLB download progress shown under the spinner (bytes; total 0 = size unknown)
  const [glbBytes, setGlbBytes] = useState<{ loaded: number; total: number; at: number }>({
    loaded: 0,
    total: 0,
    at: 0,
  });
  const [glbLoadError, setGlbLoadError] = useState<string | null>(null);
  const [glbReload, setGlbReload] = useState<number>(0);
  const [clock, setClock] = useState<number>(0);
  const [statusLabel, setStatusLabel] = useState<string>("Ready for input");
  const [engineError, setEngineError] = useState<string | null>(null);
  const [isSimulationMode, setIsSimulationMode] = useState<boolean>(false);
  const [currentJobId, setCurrentJobId] = useState<string | null>(null);
  const [glbUrl, setGlbUrl] = useState<string | null>(null);
  const [remoteUrls, setRemoteUrls] = useState<{
    glb?: string;
    obj?: string;
    stl?: string;
  } | null>(null);

  // 3D Viewer controls
  const [lighting, setLighting] = useState<LightingPreset>("studio");
  const [exposure, setExposure] = useState<number>(1.0);
  const [wireframe, setWireframe] = useState<boolean>(false);
  const [autoRotate, setAutoRotate] = useState<boolean>(true);
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [resetSignal, setResetSignal] = useState<number>(0);
  const [polyCount, setPolyCount] = useState<number>(0);
  const activeGeometryRef = useRef<THREE.BufferGeometry | null>(null);
  // Real face count of the generated mesh (the viewer may load a lighter preview).
  const realFacesRef = useRef<number | null>(null);

  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [crossfadeState, setCrossfadeState] = useState<"idle" | "hold" | "fading">(
    "idle"
  );
  const crossfadeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const transitionToViewer = useCallback(() => {
    setCrossfadeState("hold");
    setStage("viewer");
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setCrossfadeState("fading");
      });
    });
    if (crossfadeTimerRef.current) clearTimeout(crossfadeTimerRef.current);
    crossfadeTimerRef.current = setTimeout(() => {
      setCrossfadeState("idle");
    }, 420);
  }, []);

  useEffect(() => {
    return () => {
      if (crossfadeTimerRef.current) clearTimeout(crossfadeTimerRef.current);
    };
  }, []);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      setShownProgress((cur) => {
        if (progress <= 0) return 0;
        if (progress >= 1) return cur + (1 - cur) * Math.min(1, dt * 8);
        const ceiling = Math.min(0.99, progress + 0.06);
        const target = cur < progress ? progress : ceiling;
        const speed = cur < progress ? 3 : 0.08;
        return Math.min(ceiling, cur + (target - cur) * Math.min(1, dt * speed));
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [progress]);

  useEffect(() => {
    fetch("/api/health")
      .then((r) => r.json())
      .then((data) => {
        setEngineConfigured(Boolean(data?.providers?.engine?.configured));
      })
      .catch(() => setEngineConfigured(false));
  }, []);

  useEffect(() => {
    const exampleId = searchParams.get("example");
    const fromUpload = searchParams.get("from");

    const rafId = requestAnimationFrame(() => {
      if (exampleId) {
        const found = examples.find((item) => item.id === exampleId);
        if (found) {
          setImageName(`${found.title}.webp`);
          setImageUrl(found.image);
          setStage("idle");
          setEngineError(null);
          setIsSimulationMode(false);
          return;
        }
      }

      if (fromUpload === "upload") {
        try {
          const raw = sessionStorage.getItem("forge3d_pending_upload");
          if (raw) {
            const parsed = JSON.parse(raw) as {
              name?: string;
              dataUrl?: string;
            };
            if (parsed.dataUrl) {
              setImageName(parsed.name || "upload.png");
              setImageUrl(parsed.dataUrl);
              setStage("idle");
              setEngineError(null);
              setIsSimulationMode(false);
              sessionStorage.removeItem("forge3d_pending_upload");
            }
          }
        } catch {
          // Ignore storage read error
        }
      }
    });

    return () => cancelAnimationFrame(rafId);
  }, [searchParams, examples]);

  const handleFileSelect = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setEngineError("Please upload a valid PNG, JPG, or WebP image.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setImageName(file.name);
        setImageUrl(reader.result);
        setStage("idle");
        setEngineError(null);
        setGlbUrl(null);
        setRemoteUrls(null);
        realFacesRef.current = null;
        setIsSimulationMode(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleGenerateReal = async () => {
    if (!imageUrl) {
      setEngineError("Select or upload a reference image first.");
      return;
    }

    setEngineError(null);
    setIsSimulationMode(false);
    realFacesRef.current = null;
    setModelLoading(false);
    setShownProgress(0);
    setStatusLabel("Submitting to Modal GPU...");

    try {
      const res = await fetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageDataUrl: await toDataUrl(imageUrl),
          imageName: imageName || "reference.png",
          format,
          targetFaces,
          texture: withColors,
          cleanup,
        }),
      });

      const data = await res.json();

      if (res.status === 503 || data.engineConfigured === false) {
        setEngineConfigured(false);
        setStage("idle");
        setStatusLabel("Engine offline");
        setEngineError(
          data.error ||
            "Engine offline: MODAL_ENDPOINT_URL and MODAL_API_KEY are not configured."
        );
        return;
      }

      if (!res.ok || !data.job?.id) {
        setStage("idle");
        setStatusLabel("Generation failed");
        setEngineError(data.error || "Unable to submit job.");
        return;
      }

      setStage("assembling");
      setProgress(0.08);
      setStatusLabel("Queued on Modal GPU");

      const jobId = data.job.id as string;
      setCurrentJobId(jobId);
      const pollInterval = setInterval(async () => {
        try {
          const pollRes = await fetch(`/api/jobs/${encodeURIComponent(jobId)}`);
          const poll = await pollRes.json();

          if (poll.status === "engine_offline") {
            clearInterval(pollInterval);
            setStage("idle");
            setEngineError(poll.error || "Engine offline");
            return;
          }

          if (poll.status === "failed") {
            clearInterval(pollInterval);
            setStage("idle");
            setStatusLabel("Failed");
            setEngineError(poll.error || "Modal generation failed.");
            return;
          }

          if (typeof poll.progress === "number") {
            setProgress(Math.min(0.98, Math.max(0.1, poll.progress / 100)));
          }
          setStatusLabel(poll.stage || "Reconstructing 3D geometry...");

          if (poll.status === "completed") {
            clearInterval(pollInterval);
            setProgress(1);
            setRemoteUrls(poll.modelUrls || null);
            realFacesRef.current = typeof poll.faces === "number" ? poll.faces : null;
            if (realFacesRef.current) setPolyCount(realFacesRef.current);
            setGlbBytes({ loaded: 0, total: 0, at: Date.now() });
            setGlbLoadError(null);
            setModelLoading(true);
            setGlbUrl(poll.modelUrls?.glb || null); // full model, no reduced preview
            setStatusLabel("3D Model ready");
            transitionToViewer();
          }
        } catch {
          clearInterval(pollInterval);
          setStage("idle");
          setEngineError("Network error while polling Modal job status.");
        }
      }, 1000);
    } catch {
      setStage("idle");
      setEngineError("Failed to contact /api/jobs.");
    }
  };

  const runPreviewAnimation = () => {
    if (!imageUrl) {
      const fallback = examples[0];
      if (fallback) {
        setImageUrl(fallback.image);
        setImageName(`${fallback.title}.webp`);
      }
    }
    setEngineError(null);
    setIsSimulationMode(true);
    setStage("assembling");
    setProgress(0);
    setStatusLabel("Previewing particle assembly...");

    const start = performance.now();
    const duration = 3400;

    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      setProgress(p);
      if (p < 0.25) {
        setStatusLabel("Stage 1/3 — Laser depth scan");
      } else if (p < 0.65) {
        setStatusLabel("Stage 2/3 — Particle vortex scatter");
      } else if (p < 1) {
        setStatusLabel("Stage 3/3 — Volumetric mesh assembly");
      }

      if (p < 1) {
        requestAnimationFrame(tick);
      } else {
        setStatusLabel("Visual preview mesh ready (Engine offline)");
        transitionToViewer();
      }
    };

    requestAnimationFrame(tick);
  };

  const handleLoadProgress = useCallback((loaded: number, total: number) => {
    setGlbBytes({ loaded, total, at: Date.now() });
  }, []);
  const handleLoadError = useCallback((message: string) => {
    setModelLoading(false);
    setGlbLoadError(message);
  }, []);
  const retryGlbDownload = () => {
    setGlbLoadError(null);
    setGlbBytes({ loaded: 0, total: 0, at: Date.now() });
    setModelLoading(true);
    setGlbReload((n) => n + 1);
  };
  // tick once a second while downloading, to notice a stalled connection
  useEffect(() => {
    if (!modelLoading) return;
    const t = setInterval(() => setClock(Date.now()), 1000);
    return () => clearInterval(t);
  }, [modelLoading]);

  const handleGeometryReady = useCallback(
    (geo: THREE.BufferGeometry | null, tris: number) => {
      activeGeometryRef.current = geo;
      setPolyCount(realFacesRef.current ?? tris);
      if (geo) setModelLoading(false);
    },
    []
  );

  const handleDownload = (targetFmt: GenerationFormat) => {
    const remoteUrl = remoteUrls?.[targetFmt];
    if (remoteUrl) {
      window.open(remoteUrl, "_blank", "noopener,noreferrer");
      return;
    }

    const geo = activeGeometryRef.current;
    if (!geo) return;

    const baseName = (imageName || "forge3d_model").replace(/\.[^.]+$/, "");
    let blob: Blob;
    if (targetFmt === "obj") {
      blob = exportGeometryToOBJ(geo, baseName);
    } else if (targetFmt === "stl") {
      blob = exportGeometryToSTL(geo);
    } else {
      blob = exportGeometryToGLB(geo, baseName);
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${baseName}.${targetFmt}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleSaveToModels = async () => {
    setSaveMessage(null);
    try {
      const res = await fetch("/api/models", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: (imageName || "Forge3D Asset").replace(/\.[^.]+$/, ""),
          sourceImage: imageUrl || "",
          formats: ["glb", "obj", "stl"],
          polyCount,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSaveMessage(data.error || "Storage not configured.");
      } else {
        setSaveMessage("Saved to My Models.");
      }
    } catch {
      setSaveMessage("Unable to reach /api/models.");
    }
  };

  if (stage === "rig_animate") {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-4 sm:px-6 sm:py-6">
        <RigAnimateWorkspace
          jobId={currentJobId}
          imageName={imageName}
          imageUrl={imageUrl}
          glbUrl={glbUrl}
          onBackToViewer={() => setStage("viewer")}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-4 sm:px-6 sm:py-6">
      {/* Top Studio Header Strip */}
      <div className="studio-panel mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[20px] px-4 py-3">
        <div className="flex items-center gap-3">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 bg-white/[0.05]">
            <Cpu className="h-4 w-4 text-white" />
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-semibold text-white">Studio</h1>
              {engineConfigured === false && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/35 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                  Engine offline
                </span>
              )}
              {engineConfigured === true && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  Modal GPU connected
                </span>
              )}
            </div>
            <p className="text-xs text-[#8a8a93]">
              {engineConfigured === false
                ? "Set MODAL_ENDPOINT_URL and MODAL_API_KEY on the server to run real 3D inference."
                : "Image-to-3D reconstruction workspace."}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={runPreviewAnimation}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#27272c] px-3.5 py-2 text-xs font-medium text-white transition hover:bg-[#323238]"
        >
          <Play className="h-3.5 w-3.5" />
          <span>Preview Assembly Animation</span>
        </button>
      </div>

      {/* Main 3-Column Studio Grid */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Left Input Panel */}
        <aside className="studio-panel flex flex-col gap-5 rounded-[20px] p-4 lg:col-span-3">
          <div>
            <p className="mb-2 text-[11px] font-medium text-[#8a8a93]">
              Mode
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              <div className="col-span-2 flex items-center justify-between rounded-xl bg-[#27272c] px-3 py-2 text-xs font-medium text-white">
                <span className="flex items-center gap-2">
                  <ImageIcon className="h-3.5 w-3.5" />
                  Image to 3D
                </span>
                <span className="rounded bg-white/15 px-1.5 py-0.5 text-[10px]">
                  Active
                </span>
              </div>
              {DISABLED_TOOLS.map((tool) => (
                <button
                  key={tool.id}
                  type="button"
                  disabled
                  title={`${tool.label} — Coming soon`}
                  className="flex cursor-not-allowed items-center justify-between rounded-xl border border-white/[0.06] bg-white/[0.02] px-2.5 py-2 text-[11px] text-[#5c5c64]"
                >
                  <span className="truncate">{tool.label}</span>
                  <Lock className="h-3 w-3 shrink-0" />
                </button>
              ))}
              <button
                type="button"
                onClick={() => setStage("rig_animate")}
                className="flex items-center justify-between rounded-xl border border-white/[0.14] bg-white/[0.06] px-2.5 py-2 text-[11px] font-medium text-white transition hover:border-white/30 hover:bg-white/[0.12]"
              >
                <span className="truncate">Rig &amp; Animate</span>
                <Bone className="h-3 w-3 shrink-0 text-indigo-300" />
              </button>
            </div>
            <p className="mt-1.5 text-[11px] text-[#5c5c64]">
              Text to 3D and automatic rigging are coming soon. Animation,
              effects and sound already work on any model.
            </p>
          </div>

          <div>
            <p className="mb-2 text-[11px] font-medium text-[#8a8a93]">
              Input Image
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => handleFileSelect(e.target.files?.[0])}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                handleFileSelect(e.dataTransfer.files?.[0]);
              }}
              className="relative flex aspect-square w-full flex-col items-center justify-center overflow-hidden rounded-2xl border border-dashed border-white/[0.14] bg-[#0a0a0c] p-3 text-center transition hover:border-white/30"
            >
              {imageUrl ? (
                <>
                  <img
                    src={imageUrl}
                    alt={imageName || "Selected reference"}
                    className="h-full w-full rounded-xl object-contain"
                  />
                  <span className="absolute right-2 bottom-2 left-2 truncate rounded-lg bg-black/80 px-2.5 py-1 text-[11px] text-white">
                    {imageName || "Change image"}
                  </span>
                </>
              ) : (
                <div className="flex flex-col items-center gap-2 text-[#8a8a93]">
                  <Upload className="h-6 w-6 text-white" />
                  <span className="text-xs font-medium text-white">
                    Drop or upload an image
                  </span>
                  <span className="text-[11px] text-[#5c5c64]">
                    PNG, JPG, or WebP
                  </span>
                </div>
              )}
            </button>
          </div>

          <div>
            <p className="mb-2 text-[11px] font-medium text-[#8a8a93]">
              Showcase Examples
            </p>
            <div className="grid grid-cols-4 gap-2">
              {examples.slice(0, 8).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  title={item.title}
                  onClick={() => {
                    setImageUrl(item.image);
                    setImageName(`${item.title}.webp`);
                    setStage("idle");
                    setEngineError(null);
                    setGlbUrl(null);
                    setIsSimulationMode(false);
                  }}
                  className={`aspect-square overflow-hidden rounded-xl border bg-[#17171a] transition ${
                    imageUrl === item.image
                      ? "border-white ring-1 ring-white/40"
                      : "border-white/[0.08] opacity-75 hover:opacity-100"
                  }`}
                >
                  <img
                    src={item.image}
                    alt={item.title}
                    className="h-full w-full object-contain p-1"
                  />
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              role="switch"
              aria-checked={withColors}
              onClick={() => setWithColors((v) => !v)}
              className="flex items-center justify-between rounded-xl border border-white/[0.1] bg-[#0a0a0c] px-3 py-2 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-white/60"
            >
              <span>
                <span className="block text-xs font-medium text-white">Colors</span>
                <span className="block text-[11px] text-[#5c5c64]">
                  {withColors
                    ? targetFaces > 50000
                      ? "Painted on the GPU, your photo placed on the front (+~2 min)"
                      : "Painted on the GPU, your photo placed on the front (+~2 min)"
                    : "Shape only, faster"}
                </span>
              </span>
              <span
                className={`relative h-5 w-9 shrink-0 rounded-full transition ${withColors ? "bg-emerald-500" : "bg-white/15"}`}
              >
                <span
                  className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${withColors ? "left-[18px]" : "left-0.5"}`}
                />
              </span>
            </button>
            <div>
              <label className="mb-1 block text-[11px] text-[#8a8a93]">
                Surface
              </label>
              <select
                value={cleanup}
                onChange={(e) => setCleanup(e.target.value as SurfaceCleanup)}
                className="w-full rounded-xl border border-white/[0.1] bg-[#0a0a0c] px-3 py-2 text-xs text-white outline-none"
              >
                {SURFACE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-[11px] text-[#5c5c64]">
                {SURFACE_OPTIONS.find((o) => o.value === cleanup)?.hint}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-[11px] text-[#8a8a93]">
                Format
              </label>
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value as GenerationFormat)}
                className="w-full rounded-xl border border-white/[0.1] bg-[#0a0a0c] px-3 py-2 text-xs text-white outline-none"
              >
                <option value="glb">GLB</option>
                <option value="obj">OBJ</option>
                <option value="stl">STL</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-[#8a8a93]">
                Faces
              </label>
              <select
                value={targetFaces}
                onChange={(e) => setTargetFaces(Number(e.target.value))}
                className="w-full rounded-xl border border-white/[0.1] bg-[#0a0a0c] px-3 py-2 text-xs text-white outline-none"
              >
                <option value={15000}>15k</option>
                <option value={30000}>30k</option>
                <option value={60000}>60k</option>
                <option value={100000}>100k</option>
                <option value={250000}>250k</option>
                <option value={500000}>500k</option>
                <option value={1000000}>1M</option>
                <option value={2000000}>2M</option>
                <option value={5000000}>5M</option>
                <option value={10000000}>10M</option>
              </select>
            </div>
          </div>

          <button
            type="button"
            onClick={handleGenerateReal}
            className="mt-auto inline-flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-3 text-xs font-semibold text-[#0a0a0a] transition hover:bg-white/90"
          >
            <Sparkles className="h-4 w-4" />
            <span>Generate 3D Model</span>
          </button>
        </aside>

        {/* Center Interactive 3D Viewport */}
        <section className="studio-panel relative flex min-h-[520px] flex-col overflow-hidden rounded-[20px] lg:col-span-6 lg:min-h-[660px]">
          <div className="pointer-events-none absolute top-4 right-4 left-4 z-20 flex flex-wrap items-center justify-between gap-2">
            <div className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-white/[0.12] bg-black/70 px-3 py-1 text-xs text-white backdrop-blur-md">
              <span
                className={`h-2 w-2 rounded-full ${
                  stage === "assembling"
                    ? "animate-pulse bg-indigo-400"
                    : stage === "viewer"
                      ? "bg-emerald-400"
                      : engineConfigured === false
                        ? "bg-amber-400"
                        : "bg-white/40"
                }`}
              />
              <span>{statusLabel}</span>
            </div>

            {stage === "viewer" && (
              <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-white/[0.12] bg-black/70 px-3 py-1 text-[11px] text-[#8a8a93] backdrop-blur-md">
                {isSimulationMode && (
                  <span className="text-amber-300">
                    Visual Preview (Engine offline)
                  </span>
                )}
                {polyCount > 0 && (
                  <span className="font-mono text-white">
                    <AnimatedNumber value={polyCount} suffix=" tris" />
                  </span>
                )}
              </div>
            )}
          </div>

          {engineError && (
            <div className="absolute right-4 bottom-4 left-4 z-30 flex items-start justify-between gap-3 rounded-2xl border border-amber-500/35 bg-[#16120c]/95 p-4 backdrop-blur-md">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                <div>
                  <p className="text-xs font-semibold text-white">
                    Engine offline
                  </p>
                  <p className="mt-0.5 text-xs text-[#c7bfb2]">{engineError}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={runPreviewAnimation}
                className="shrink-0 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-[#0a0a0a] hover:bg-white/90"
              >
                Visual Preview
              </button>
            </div>
          )}

          <div className="relative h-full w-full flex-1">
            {stage === "viewer" && (
              <ModelViewer3D
                glbUrl={glbUrl}
                sourceImageUrl={imageUrl}
                lighting={lighting}
                exposure={exposure}
                wireframe={wireframe}
                autoRotate={autoRotate}
                showGrid={showGrid}
                resetSignal={resetSignal}
                onGeometryReady={handleGeometryReady}
                onLoadProgress={handleLoadProgress}
                onLoadError={handleLoadError}
                reloadSignal={glbReload}
              />
            )}
            {stage === "viewer" && modelLoading && (() => {
              const mb = (b: number) => (b / 1048576).toFixed(1);
              const pct = glbBytes.total > 0 ? Math.min(100, Math.round((glbBytes.loaded / glbBytes.total) * 100)) : null;
              const stalled = clock - glbBytes.at > 30000;
              return (
                <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3">
                  <div className="h-9 w-9 animate-spin rounded-full border-2 border-white/15 border-t-cyan-300" />
                  <span className="text-xs text-[#c7c7cf]">
                    {pct !== null ? `Downloading your model… ${pct}%` : "Downloading your model…"}
                  </span>
                  <div className="h-1.5 w-56 overflow-hidden rounded-full bg-white/10">
                    <div
                      className={`h-full rounded-full bg-cyan-300 transition-[width] duration-300 ${pct === null ? "animate-pulse" : ""}`}
                      style={{ width: `${pct ?? 100}%`, opacity: pct === null ? 0.35 : 1 }}
                    />
                  </div>
                  <span className="text-[11px] text-[#8a8a93]">
                    {glbBytes.total > 0
                      ? `${mb(glbBytes.loaded)} of ${mb(glbBytes.total)} MB`
                      : glbBytes.loaded > 0
                        ? `${mb(glbBytes.loaded)} MB received`
                        : "Waiting for the first bytes…"}
                  </span>
                  {stalled && (
                    <div className="flex flex-col items-center gap-2">
                      <span className="text-[11px] text-[#e0b36a]">
                        No data for {Math.round((clock - glbBytes.at) / 1000)} s - the connection to the engine is slow or stuck.
                      </span>
                      <button
                        type="button"
                        onClick={retryGlbDownload}
                        className="rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-[#0a0a0a] hover:bg-white/90"
                      >
                        Retry download
                      </button>
                    </div>
                  )}
                </div>
              );
            })()}
            {stage === "viewer" && !modelLoading && glbLoadError && (
              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3">
                <span className="text-xs text-[#e0b36a]">The model could not be downloaded: {glbLoadError}</span>
                <button
                  type="button"
                  onClick={retryGlbDownload}
                  className="rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-[#0a0a0a] hover:bg-white/90"
                >
                  Retry download
                </button>
              </div>
            )}

            {(stage === "assembling" || crossfadeState !== "idle") && (
              <div
                className={`absolute inset-0 z-10 transition-opacity duration-[400ms] ease-out ${
                  crossfadeState === "fading"
                    ? "pointer-events-none opacity-0"
                    : "opacity-100"
                }`}
              >
                {isSimulationMode ? (
                  <ParticleAssemblyScene
                    imageUrl={imageUrl}
                    progress={stage === "assembling" ? progress : 1}
                  />
                ) : (
                  <ScanLoader imageUrl={imageUrl} />
                )}
                {stage === "assembling" && (
                  <div className="pointer-events-none absolute right-6 bottom-6 left-6 z-20">
                    <div className="mb-2 flex items-center justify-between font-mono text-xs text-white">
                      <span>{statusLabel}</span>
                      <span>{Math.round(shownProgress * 100)}%</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full bg-gradient-to-r from-[#3b82f6] to-[#8b5cf6]"
                        style={{ width: `${(shownProgress * 100).toFixed(1)}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {stage === "idle" && (
              <div className="flex h-full w-full flex-col items-center justify-center p-8 text-center">
                {imageUrl ? (
                  <div className="max-w-sm">
                    <div className="mx-auto mb-4 h-52 w-52 overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0a0a0c] p-3">
                      <img
                        src={imageUrl}
                        alt={imageName || "Input preview"}
                        className="h-full w-full object-contain"
                      />
                    </div>
                    <h2 className="text-base font-semibold text-white">
                      Ready to generate
                    </h2>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#8a8a93]">
                      Click{" "}
                      <span className="text-white">Generate 3D Model</span> to
                      submit to Modal, or{" "}
                      <span className="text-white">
                        Preview Assembly Animation
                      </span>{" "}
                      to test the particle shader and 3D viewer.
                    </p>
                  </div>
                ) : (
                  <div className="max-w-sm">
                    <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-white/[0.08] bg-white/[0.04] text-white">
                      <Box className="h-5 w-5" />
                    </div>
                    <h2 className="text-base font-semibold text-white">
                      3D Viewport
                    </h2>
                    <p className="mt-1 text-xs text-[#8a8a93]">
                      Upload an image or select an example on the left.
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Right Controls & Export */}
        <aside className="studio-panel flex flex-col gap-5 rounded-[20px] p-4 lg:col-span-3">
          <div>
            <p className="mb-3 text-[11px] font-medium text-[#8a8a93]">
              Lighting &amp; Viewer
            </p>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: "studio", label: "Studio" },
                  { id: "molten", label: "Warm Rim" },
                  { id: "daylight", label: "Daylight" },
                  { id: "cyber", label: "Neon" },
                ] as const
              ).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setLighting(preset.id)}
                  className={`rounded-xl px-3 py-2 text-left text-xs font-medium transition ${
                    lighting === preset.id
                      ? "bg-[#2a2a2f] text-white"
                      : "border border-white/[0.08] bg-[#0a0a0c] text-[#8a8a93] hover:text-white"
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="mt-4">
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 text-[#8a8a93]">
                  <Sun className="h-3.5 w-3.5" />
                  Exposure
                </span>
                <span className="font-mono text-white">
                  {exposure.toFixed(1)}
                </span>
              </div>
              <input
                type="range"
                min={0.4}
                max={2.2}
                step={0.1}
                value={exposure}
                onChange={(e) => setExposure(Number(e.target.value))}
                className="w-full accent-white"
              />
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setWireframe((w) => !w)}
                className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium transition ${
                  wireframe
                    ? "bg-[#2a2a2f] text-white"
                    : "border border-white/[0.08] bg-[#0a0a0c] text-[#8a8a93] hover:text-white"
                }`}
              >
                <Grid3x3 className="h-3.5 w-3.5" />
                <span>Wireframe</span>
              </button>

              <button
                type="button"
                onClick={() => setAutoRotate((r) => !r)}
                className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium transition ${
                  autoRotate
                    ? "bg-[#2a2a2f] text-white"
                    : "border border-white/[0.08] bg-[#0a0a0c] text-[#8a8a93] hover:text-white"
                }`}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Turntable</span>
              </button>

              <button
                type="button"
                onClick={() => setShowGrid((g) => !g)}
                className={`rounded-xl px-3 py-2 text-xs font-medium transition ${
                  showGrid
                    ? "bg-[#2a2a2f] text-white"
                    : "border border-white/[0.08] bg-[#0a0a0c] text-[#8a8a93]"
                }`}
              >
                Floor Grid
              </button>

              <button
                type="button"
                onClick={() => setResetSignal((n) => n + 1)}
                className="rounded-xl border border-white/[0.08] bg-[#0a0a0c] px-3 py-2 text-xs font-medium text-[#8a8a93] hover:text-white"
              >
                Reset View
              </button>
            </div>
          </div>

          <div className="border-t border-white/[0.08] pt-5">
            <p className="mb-3 text-[11px] font-medium text-[#8a8a93]">
              Export 3D Model
            </p>
            <div className="grid grid-cols-3 gap-2">
              {(["glb", "obj", "stl"] as const).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  disabled={stage !== "viewer"}
                  onClick={() => handleDownload(fmt)}
                  className="inline-flex items-center justify-center gap-1 rounded-xl bg-white px-3 py-2.5 font-mono text-xs font-semibold text-[#0a0a0a] uppercase transition hover:bg-white/90 disabled:cursor-not-allowed disabled:bg-white/15 disabled:text-white/40"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{fmt}</span>
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={stage !== "viewer"}
              onClick={handleSaveToModels}
              className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white/[0.1] bg-[#17171a] px-4 py-2.5 text-xs font-medium text-white transition hover:bg-[#222227] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {saveMessage === "Saved to My Models." ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <BookmarkPlus className="h-3.5 w-3.5" />
              )}
              <span>Save to My Models</span>
            </button>

            {saveMessage && (
              <p className="mt-2 text-xs text-[#8a8a93]">{saveMessage}</p>
            )}

            {stage === "viewer" && (
              <button
                type="button"
                onClick={() => setStage("rig_animate")}
                className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#3b82f6] via-[#6366f1] to-[#8b5cf6] px-4 py-3 text-xs font-semibold text-white shadow-[0_8px_24px_rgba(99,102,241,0.35)] transition hover:brightness-110"
              >
                <Bone className="h-4 w-4" />
                <span>Rig &amp; Animate</span>
              </button>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
