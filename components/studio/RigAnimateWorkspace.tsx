"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import {
  ArrowLeft,
  Bone,
  Download,
  Film,
  Volume2,
  VolumeX,
  Play,
  Pause,
  Repeat,
  Sparkles,
  AlertTriangle,
  Video,
  Square,
} from "lucide-react";
import {
  ANIMATION_CATEGORIES,
  ANIMATION_ITEMS,
  type AnimationCategory,
} from "@/lib/animations";
import { PROCEDURAL_PRESETS } from "@/lib/proceduralAnimations";
import { ForgeSoundEngine, type BeatPreset } from "@/lib/soundEngine";
import { exportAnimatedGLB } from "@/lib/rigExport";
import type { RigKind } from "@/lib/rig";
import {
  RigAnimateScene,
  type ActiveClipSelection,
  type VfxToggles,
} from "@/components/studio/RigAnimateScene";

interface RigAnimateWorkspaceProps {
  jobId: string | null;
  imageName: string;
  imageUrl: string | null;
  glbUrl: string | null;
  onBackToViewer: () => void;
}

export function RigAnimateWorkspace({
  jobId,
  imageName,
  imageUrl,
  glbUrl,
  onBackToViewer,
}: RigAnimateWorkspaceProps) {
  // Rigging state
  const [rigKind, setRigKind] = useState<RigKind>("auto");
  const [rigStatus, setRigStatus] = useState<
    "idle" | "queued" | "processing" | "completed" | "failed" | "not_deployed" | "engine_offline"
  >("idle");
  const [rigProgress, setRigProgress] = useState(0);
  const [rigStageText, setRigStageText] = useState("Ready to auto-rig");
  const [rigError, setRigError] = useState<string | null>(null);
  const [riggedGlbUrl, setRiggedGlbUrl] = useState<string | null>(null);
  const [skeletonType, setSkeletonType] = useState<string | null>(null);
  const [bonesCount, setBonesCount] = useState<number>(0);
  const [showBones, setShowBones] = useState<boolean>(false);

  // Animation state
  const [activeCategory, setActiveCategory] =
    useState<AnimationCategory>("Dance");
  const [activeSelection, setActiveSelection] = useState<ActiveClipSelection>({
    kind: "procedural",
    id: "groove",
  });
  const [bpm, setBpm] = useState<number>(120);
  const [intensity, setIntensity] = useState<number>(1.0);
  const [playing, setPlaying] = useState<boolean>(true);
  const [speed, setSpeed] = useState<number>(1.0);
  const [loop, setLoop] = useState<boolean>(true);
  const [timelineCurrent, setTimelineCurrent] = useState<number>(0);
  const [timelineDuration, setTimelineDuration] = useState<number>(2.0);
  const [scrubTime, setScrubTime] = useState<number | null>(null);

  // VFX state
  const [vfx, setVfx] = useState<VfxToggles>({
    projectorBeam: true,
    beatSpotlight: true,
    beatBurst: true,
    motionTrails: true,
    shockwave: true,
    filmGrain: true,
    bloom: true,
  });
  const [beatTriggerCount, setBeatTriggerCount] = useState(0);

  // Audio state
  const soundRef = useRef<ForgeSoundEngine | null>(null);
  const [beatActive, setBeatActive] = useState<boolean>(false);
  const [beatPreset, setBeatPreset] = useState<BeatPreset>("hiphop");
  const [volume, setVolume] = useState<number>(0.65);
  const [muted, setMuted] = useState<boolean>(false);

  // Export & Recording state
  const rigRootRef = useRef<THREE.Object3D | null>(null);
  const activeClipsRef = useRef<THREE.AnimationClip[]>([]);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [exportingGlb, setExportingGlb] = useState(false);
  const [recordDurationSec, setRecordDurationSec] = useState<5 | 10 | 15>(5);
  const [recording, setRecording] = useState(false);
  const [recordRemaining, setRecordRemaining] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordStopTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const rigPollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Initialize Sound Engine lazily on client
  useEffect(() => {
    const engine = new ForgeSoundEngine();
    soundRef.current = engine;
    const unsub = engine.onBeat((_, isQuarter) => {
      if (isQuarter) {
        setBeatTriggerCount((c) => c + 1);
      }
    });

    return () => {
      unsub();
      engine.dispose();
      if (rigPollRef.current) clearInterval(rigPollRef.current);
      if (recordStopTimerRef.current) clearInterval(recordStopTimerRef.current);
    };
  }, []);

  // Fallback visual BPM pulse when audio beat engine is off and animation is playing
  useEffect(() => {
    if (beatActive || !playing) return;
    const ms = Math.max(250, Math.round((60 / bpm) * 1000));
    const id = setInterval(() => {
      if (!document.hidden) {
        setBeatTriggerCount((c) => c + 1);
      }
    }, ms);
    return () => clearInterval(id);
  }, [beatActive, playing, bpm]);

  useEffect(() => {
    soundRef.current?.setBpm(bpm);
  }, [bpm]);

  useEffect(() => {
    soundRef.current?.setPreset(beatPreset);
  }, [beatPreset]);

  useEffect(() => {
    soundRef.current?.setVolume(volume);
  }, [volume]);

  useEffect(() => {
    soundRef.current?.setMuted(muted);
  }, [muted]);

  const handleToggleBeat = () => {
    const engine = soundRef.current;
    if (!engine) return;
    if (beatActive) {
      engine.stopBeat();
      setBeatActive(false);
    } else {
      engine.ensureStarted();
      engine.playProjectorClick();
      engine.startBeat();
      setBeatActive(true);
    }
  };

  const handleSelectClip = (next: ActiveClipSelection) => {
    setActiveSelection(next);
    setPlaying(true);
    if (soundRef.current && beatActive) {
      if (next.id === "spin-showcase") {
        soundRef.current.playWhoosh();
      } else if (next.id === "hype-jump") {
        soundRef.current.playRiser();
      } else {
        soundRef.current.playProjectorClick();
      }
    }
  };

  const handleRunRig = async () => {
    if (rigPollRef.current) clearInterval(rigPollRef.current);
    setRigError(null);
    setRigProgress(0);
    setRigStatus("queued");
    setRigStageText("Submitting rig job...");

    soundRef.current?.ensureStarted();
    soundRef.current?.playProjectorClick();

    try {
      const res = await fetch("/api/rig", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jobId: jobId || "current_model",
          kind: rigKind,
        }),
      });
      const data = await res.json();

      if (res.status === 404 || data.notDeployed) {
        setRigStatus("not_deployed");
        setRigStageText("Rigging engine not deployed yet");
        setRigError("Rigging engine not deployed yet");
        return;
      }

      if (res.status === 503 || data.engineConfigured === false) {
        setRigStatus("engine_offline");
        setRigStageText("Engine offline");
        setRigError(
          data.error ||
            "Engine offline: MODAL_ENDPOINT_URL and MODAL_API_KEY are not configured."
        );
        return;
      }

      if (!res.ok || !data.rig_id) {
        setRigStatus("failed");
        setRigStageText("Rig submission failed");
        setRigError(data.error || "Unable to start rigging job.");
        return;
      }

      const rigId = data.rig_id as string;
      setRigStatus("processing");
      setRigProgress(10);
      setRigStageText("Queued for auto-rigging");

      rigPollRef.current = setInterval(async () => {
        try {
          const pollRes = await fetch(`/api/rig/${encodeURIComponent(rigId)}`);
          const poll = await pollRes.json();

          if (pollRes.status === 404 || poll.notDeployed) {
            if (rigPollRef.current) clearInterval(rigPollRef.current);
            setRigStatus("not_deployed");
            setRigStageText("Rigging engine not deployed yet");
            setRigError("Rigging engine not deployed yet");
            return;
          }

          if (poll.status === "failed") {
            if (rigPollRef.current) clearInterval(rigPollRef.current);
            setRigStatus("failed");
            setRigStageText("Rigging failed");
            setRigError(poll.error || "Modal rigging failed.");
            return;
          }

          if (typeof poll.progress === "number") {
            setRigProgress(poll.progress);
          }
          setRigStageText(poll.stage || "Building skeleton weights...");

          if (poll.status === "completed") {
            if (rigPollRef.current) clearInterval(rigPollRef.current);
            setRigProgress(100);
            setRigStatus("completed");
            setRigStageText("Rig ready");
            if (poll.rigged_glb_url) setRiggedGlbUrl(poll.rigged_glb_url);
            if (typeof poll.bones === "number") setBonesCount(poll.bones);
            if (poll.skeleton) setSkeletonType(poll.skeleton);
          }
        } catch {
          if (rigPollRef.current) clearInterval(rigPollRef.current);
          setRigStatus("failed");
          setRigError("Network error while polling /api/rig.");
        }
      }, 1500);
    } catch {
      setRigStatus("failed");
      setRigError("Failed to contact /api/rig.");
    }
  };

  const handleExportAnimatedGlb = async () => {
    if (!rigRootRef.current) return;
    setExportingGlb(true);
    try {
      const baseName = `${(imageName || "forge3d").replace(/\.[^.]+$/, "")}_animated`;
      await exportAnimatedGLB(
        rigRootRef.current,
        activeClipsRef.current,
        baseName
      );
    } finally {
      setExportingGlb(false);
    }
  };

  const stopRecording = useCallback(() => {
    if (recordStopTimerRef.current) {
      clearInterval(recordStopTimerRef.current);
      recordStopTimerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
    setRecording(false);
    setRecordRemaining(0);
  }, []);

  const handleRecordVideo = () => {
    if (recording) {
      stopRecording();
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas || typeof MediaRecorder === "undefined") return;

    soundRef.current?.ensureStarted();
    soundRef.current?.playProjectorClick();

    const canvasStream = canvas.captureStream(30);
    const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];
    const audioTrack = soundRef.current?.getAudioStreamTrack();
    if (audioTrack) tracks.push(audioTrack);

    const combined = new MediaStream(tracks);
    const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus")
      ? "video/webm;codecs=vp9,opus"
      : MediaRecorder.isTypeSupported("video/webm")
        ? "video/webm"
        : "";

    const recorder = mimeType
      ? new MediaRecorder(combined, { mimeType })
      : new MediaRecorder(combined);

    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: "video/webm" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(imageName || "forge3d").replace(/\.[^.]+$/, "")}_${recordDurationSec}s.webm`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    recorderRef.current = recorder;
    recorder.start(200);
    setRecording(true);
    setRecordRemaining(recordDurationSec);

    const endTime = Date.now() + recordDurationSec * 1000;
    recordStopTimerRef.current = setInterval(() => {
      const left = Math.ceil((endTime - Date.now()) / 1000);
      if (left <= 0) {
        stopRecording();
      } else {
        setRecordRemaining(left);
      }
    }, 250);
  };

  const categoryProcedural = useMemo(
    () => PROCEDURAL_PRESETS.filter((p) => p.category === activeCategory),
    [activeCategory]
  );

  const categoryHumanoid = useMemo(
    () => ANIMATION_ITEMS.filter((a) => a.category === activeCategory),
    [activeCategory]
  );

  const handleModelMeta = useCallback(
    (
      count: number,
      rootObj: THREE.Object3D | null,
      clips: THREE.AnimationClip[]
    ) => {
      setBonesCount((prev) => (count > 0 ? count : prev));
      rigRootRef.current = rootObj;
      activeClipsRef.current = clips;
    },
    []
  );

  const handleTimelineUpdate = useCallback((curr: number, dur: number) => {
    setTimelineCurrent(curr);
    setTimelineDuration(Math.max(dur, 0.01));
  }, []);

  const handleShockwaveTrigger = useCallback(() => {
    if (beatActive) {
      soundRef.current?.playImpact();
    }
  }, [beatActive]);

  return (
    <div className="space-y-4">
      {/* Top Bar */}
      <div className="studio-panel flex flex-wrap items-center justify-between gap-3 rounded-[20px] px-4 py-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackToViewer}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#27272c] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#34343c]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to 3D Viewer</span>
          </button>
          <div>
            <h2 className="text-sm font-semibold text-white">
              Rig &amp; Animate
            </h2>
            <p className="text-[11px] text-[#8a8a93]">
              {bonesCount > 0
                ? `${bonesCount} bones (${skeletonType || "rigged"})`
                : "Procedural motion ready · auto-rig optional"}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {bonesCount > 0 && (
            <button
              type="button"
              onClick={() => setShowBones((b) => !b)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                showBones
                  ? "bg-white text-[#0a0a0a]"
                  : "border border-white/[0.1] bg-[#16161a] text-white hover:bg-[#222228]"
              }`}
            >
              <Bone className="h-3.5 w-3.5" />
              <span>Bones ({bonesCount})</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleToggleBeat}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
              beatActive
                ? "bg-indigo-500 text-white"
                : "bg-[#27272c] text-white hover:bg-[#323238]"
            }`}
          >
            {beatActive ? (
              <Pause className="h-3.5 w-3.5" />
            ) : (
              <Play className="h-3.5 w-3.5" />
            )}
            <span>{beatActive ? "Stop Beat" : "Play Beat"}</span>
          </button>
        </div>
      </div>

      {/* Main 3-Column Rig & Animate Layout */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Left: Auto-Rig + Beat Sound Engine */}
        <aside className="studio-panel flex flex-col gap-5 rounded-[20px] p-4 lg:col-span-3">
          {/* Rigging Section */}
          <div>
            <p className="mb-2 text-[11px] font-medium text-[#8a8a93]">
              Auto-Rigging
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { id: "auto", label: "Auto" },
                  { id: "humanoid", label: "Humanoid" },
                  { id: "quadruped", label: "Quadruped" },
                  { id: "object", label: "Object" },
                ] as const
              ).map((k) => (
                <button
                  key={k.id}
                  type="button"
                  onClick={() => setRigKind(k.id)}
                  className={`rounded-xl px-3 py-2 text-xs font-medium transition ${
                    rigKind === k.id
                      ? "bg-[#2a2a2f] text-white"
                      : "border border-white/[0.08] bg-[#0a0a0c] text-[#8a8a93] hover:text-white"
                  }`}
                >
                  {k.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleRunRig}
              disabled={rigStatus === "queued" || rigStatus === "processing"}
              className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-semibold text-[#0a0a0a] transition hover:bg-white/90 disabled:opacity-50"
            >
              <Bone className="h-3.5 w-3.5" />
              <span>
                {rigStatus === "queued" || rigStatus === "processing"
                  ? "Rigging..."
                  : "Run Auto-Rig"}
              </span>
            </button>

            {(rigStatus === "queued" || rigStatus === "processing") && (
              <div className="mt-3">
                <div className="mb-1 flex justify-between font-mono text-[11px] text-white">
                  <span className="truncate">{rigStageText}</span>
                  <span>{Math.round(rigProgress)}%</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full bg-indigo-500 transition-all duration-200"
                    style={{ width: `${Math.round(rigProgress)}%` }}
                  />
                </div>
              </div>
            )}

            {rigError && (
              <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 p-2.5 text-[11px] text-amber-200">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                <span>{rigError}</span>
              </div>
            )}
          </div>

          {/* Sound Synthesizer Section */}
          <div className="border-t border-white/[0.08] pt-4">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-[11px] font-medium text-[#8a8a93]">
                Beat Synth (Web Audio)
              </p>
              <button
                type="button"
                onClick={() => {
                  soundRef.current?.ensureStarted();
                  setMuted((m) => !m);
                }}
                aria-label={muted ? "Unmute audio" : "Mute audio"}
                className="rounded-lg border border-white/[0.08] bg-[#0a0a0c] p-1.5 text-white hover:bg-[#1a1a20]"
              >
                {muted ? (
                  <VolumeX className="h-3.5 w-3.5 text-[#8a8a93]" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5" />
                )}
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: "hiphop", label: "Hip-hop" },
                  { id: "house", label: "House" },
                  { id: "trap", label: "Trap" },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    soundRef.current?.ensureStarted();
                    setBeatPreset(p.id);
                  }}
                  className={`rounded-xl px-2 py-2 text-[11px] font-medium transition ${
                    beatPreset === p.id
                      ? "bg-[#2a2a2f] text-white"
                      : "border border-white/[0.08] bg-[#0a0a0c] text-[#8a8a93] hover:text-white"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="mt-3">
              <div className="mb-1 flex justify-between text-[11px]">
                <span className="text-[#8a8a93]">Master Volume</span>
                <span className="font-mono text-white">
                  {Math.round(volume * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={volume}
                onChange={(e) => {
                  soundRef.current?.ensureStarted();
                  setVolume(Number(e.target.value));
                }}
                className="w-full accent-white"
              />
            </div>
          </div>

          {/* VFX Toggles */}
          <div className="border-t border-white/[0.08] pt-4">
            <p className="mb-2 text-[11px] font-medium text-[#8a8a93]">
              BPM-Synced VFX
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { key: "projectorBeam", label: "Projector Beam" },
                  { key: "beatSpotlight", label: "Beat Spotlight" },
                  { key: "beatBurst", label: "Beat Burst" },
                  { key: "motionTrails", label: "Motion Trails" },
                  { key: "shockwave", label: "Shockwave" },
                  { key: "filmGrain", label: "Film Grain" },
                  { key: "bloom", label: "Bloom" },
                ] as const
              ).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() =>
                    setVfx((prev) => ({
                      ...prev,
                      [item.key]: !prev[item.key],
                    }))
                  }
                  className={`rounded-xl px-2.5 py-2 text-left text-[11px] font-medium transition ${
                    vfx[item.key]
                      ? "bg-[#2a2a2f] text-white"
                      : "border border-white/[0.08] bg-[#0a0a0c] text-[#8a8a93] hover:text-white"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* Center 3D Stage + Timeline Scrubber */}
        <section className="studio-panel relative flex min-h-[540px] flex-col overflow-hidden rounded-[20px] lg:col-span-6 lg:min-h-[660px]">
          <div className="relative flex-1">
            <RigAnimateScene
              glbUrl={glbUrl}
              riggedGlbUrl={riggedGlbUrl}
              sourceImageUrl={imageUrl}
              activeSelection={activeSelection}
              bpm={bpm}
              intensity={intensity}
              playing={playing}
              speed={speed}
              loop={loop}
              scrubTime={scrubTime}
              showBones={showBones}
              vfx={vfx}
              beatTriggerCount={beatTriggerCount}
              onTimelineUpdate={handleTimelineUpdate}
              onModelMeta={handleModelMeta}
              onCanvasReady={(c) => {
                canvasRef.current = c;
              }}
              onShockwaveTrigger={handleShockwaveTrigger}
            />

            {recording && (
              <div className="pointer-events-none absolute top-4 left-4 z-20 inline-flex items-center gap-2 rounded-full border border-red-500/40 bg-black/75 px-3 py-1 font-mono text-xs text-red-400">
                <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" />
                <span>REC {recordRemaining}s</span>
              </div>
            )}
          </div>

          {/* Bottom Timeline Playback Bar */}
          <div className="border-t border-white/[0.08] bg-[#0e0e11] px-4 py-3">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  soundRef.current?.ensureStarted();
                  setPlaying((p) => !p);
                }}
                aria-label={playing ? "Pause animation" : "Play animation"}
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-[#0a0a0a] hover:bg-white/90"
              >
                {playing ? (
                  <Pause className="h-3.5 w-3.5" />
                ) : (
                  <Play className="h-3.5 w-3.5" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setLoop((l) => !l)}
                title="Loop clip"
                aria-label="Toggle loop"
                className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                  loop
                    ? "bg-[#2a2a2f] text-white"
                    : "border border-white/[0.08] bg-[#0a0a0c] text-[#8a8a93]"
                }`}
              >
                <Repeat className="h-3.5 w-3.5" />
              </button>

              <input
                type="range"
                min={0}
                max={timelineDuration}
                step={0.01}
                value={Math.min(timelineCurrent, timelineDuration)}
                onChange={(e) => {
                  const t = Number(e.target.value);
                  setPlaying(false);
                  setScrubTime(t);
                  setTimelineCurrent(t);
                }}
                aria-label="Timeline scrubber"
                className="min-w-[120px] flex-1 accent-white"
              />

              <span className="font-mono text-[11px] text-[#8a8a93]">
                {timelineCurrent.toFixed(2)}s / {timelineDuration.toFixed(2)}s
              </span>

              <select
                value={speed}
                onChange={(e) => setSpeed(Number(e.target.value))}
                aria-label="Playback speed"
                className="rounded-lg border border-white/[0.1] bg-[#0a0a0c] px-2 py-1 font-mono text-[11px] text-white outline-none"
              >
                <option value={0.25}>0.25x</option>
                <option value={0.5}>0.5x</option>
                <option value={1}>1.0x</option>
                <option value={1.5}>1.5x</option>
                <option value={2}>2.0x</option>
              </select>
            </div>
          </div>
        </section>

        {/* Right: Animations Library + Export */}
        <aside className="studio-panel flex flex-col gap-5 rounded-[20px] p-4 lg:col-span-3">
          <div>
            <p className="mb-2 text-[11px] font-medium text-[#8a8a93]">
              Animations
            </p>
            <div className="no-scrollbar flex gap-1 overflow-x-auto pb-1">
              {ANIMATION_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActiveCategory(cat)}
                  className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                    activeCategory === cat
                      ? "bg-[#2a2a2f] text-white"
                      : "text-[#8a8a93] hover:text-white"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="mt-3 space-y-1.5">
              {categoryProcedural.map((preset) => {
                const active =
                  activeSelection.kind === "procedural" &&
                  activeSelection.id === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      handleSelectClip({ kind: "procedural", id: preset.id })
                    }
                    className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left transition ${
                      active
                        ? "bg-[#2a2a30] text-white"
                        : "border border-white/[0.08] bg-[#0a0a0c] text-[#c4c4cd] hover:border-white/20 hover:text-white"
                    }`}
                  >
                    <div>
                      <p className="text-xs font-semibold">{preset.title}</p>
                      <p className="text-[10px] text-[#8a8a93]">
                        {preset.description}
                      </p>
                    </div>
                    <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#8a8a93]" />
                  </button>
                );
              })}

              {categoryHumanoid.map((entry) => {
                const active =
                  activeSelection.kind === "humanoid" &&
                  activeSelection.id === entry.id;
                return (
                  <button
                    key={entry.id}
                    type="button"
                    disabled={bonesCount === 0}
                    title={
                      bonesCount === 0
                        ? "Run Auto-Rig first to retarget humanoid clips"
                        : entry.title
                    }
                    onClick={() =>
                      handleSelectClip({
                        kind: "humanoid",
                        id: entry.id,
                        humanoidEntry: entry,
                      })
                    }
                    className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left transition disabled:cursor-not-allowed disabled:opacity-40 ${
                      active
                        ? "bg-[#2a2a30] text-white"
                        : "border border-white/[0.08] bg-[#0a0a0c] text-[#c4c4cd] hover:text-white"
                    }`}
                  >
                    <span className="text-xs font-semibold">{entry.title}</span>
                    <span className="font-mono text-[10px] text-[#8a8a93]">
                      GLB
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mt-4 space-y-3 border-t border-white/[0.08] pt-4">
              <div>
                <div className="mb-1 flex justify-between text-[11px]">
                  <span className="text-[#8a8a93]">BPM</span>
                  <span className="font-mono text-white">{bpm}</span>
                </div>
                <input
                  type="range"
                  min={60}
                  max={180}
                  step={1}
                  value={bpm}
                  onChange={(e) => setBpm(Number(e.target.value))}
                  className="w-full accent-white"
                />
              </div>

              <div>
                <div className="mb-1 flex justify-between text-[11px]">
                  <span className="text-[#8a8a93]">Intensity</span>
                  <span className="font-mono text-white">
                    {intensity.toFixed(1)}x
                  </span>
                </div>
                <input
                  type="range"
                  min={0.2}
                  max={2.0}
                  step={0.1}
                  value={intensity}
                  onChange={(e) => setIntensity(Number(e.target.value))}
                  className="w-full accent-white"
                />
              </div>
            </div>
          </div>

          {/* Export Animated GLB + Record WebM */}
          <div className="mt-auto space-y-3 border-t border-white/[0.08] pt-4">
            <p className="text-[11px] font-medium text-[#8a8a93]">Export</p>

            <button
              type="button"
              disabled={exportingGlb}
              onClick={handleExportAnimatedGlb}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-semibold text-[#0a0a0a] transition hover:bg-white/90 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              <span>
                {exportingGlb ? "Exporting GLB..." : "Export animated GLB"}
              </span>
            </button>

            <div className="rounded-xl border border-white/[0.08] bg-[#0a0a0c] p-3">
              <div className="mb-2 flex items-center justify-between text-[11px]">
                <span className="flex items-center gap-1.5 text-[#8a8a93]">
                  <Film className="h-3.5 w-3.5" />
                  Record video
                </span>
                <div className="flex gap-1">
                  {([5, 10, 15] as const).map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      disabled={recording}
                      onClick={() => setRecordDurationSec(sec)}
                      className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                        recordDurationSec === sec
                          ? "bg-white text-[#0a0a0a]"
                          : "bg-white/[0.06] text-[#8a8a93]"
                      }`}
                    >
                      {sec}s
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={handleRecordVideo}
                className={`inline-flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                  recording
                    ? "bg-red-500 text-white"
                    : "bg-[#27272c] text-white hover:bg-[#323238]"
                }`}
              >
                {recording ? (
                  <>
                    <Square className="h-3.5 w-3.5" />
                    <span>Stop ({recordRemaining}s)</span>
                  </>
                ) : (
                  <>
                    <Video className="h-3.5 w-3.5" />
                    <span>Record .webm</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
