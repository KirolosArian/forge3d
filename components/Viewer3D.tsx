"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import {
  Activity,
  Camera,
  Download,
  Grid3X3,
  Layers,
  Loader2,
  Orbit,
  RotateCcw,
  Scissors,
  Sparkles,
  Sun,
} from "lucide-react";
import {
  buildProceduralSpecimen,
  createPromptCloud,
  exportGroupToBlob,
  loadRemoteModel,
  sampleImageToPointCloud,
} from "@/lib/three-models";
import { useMotionTier } from "@/lib/motion-tier";
import { SpatialSurface } from "./SpatialPrimitives";
import type { ModelStats, OutputFormat, RigMotionPreset } from "@/lib/types";

export type ShadingMode = "pbr" | "clay" | "wireframe" | "normals" | "xray";
export type LightingRig = "studio" | "daylight" | "foundry" | "neon";

interface Viewer3DProps {
  specimenPreset?: string;
  accentHex?: string;
  modelUrl?: string;
  modelFormat?: OutputFormat;
  modelTitle?: string;
  isGenerating?: boolean;
  progress?: number;
  stageLabel?: string;
  sourceImageDataUrl?: string | null;
  stats?: ModelStats;
  compact?: boolean;
  statusTag?: string;
  onToast?: (msg: string) => void;
}

const SHADING_OPTIONS: { id: ShadingMode; label: string }[] = [
  { id: "pbr", label: "PBR" },
  { id: "clay", label: "Clay" },
  { id: "wireframe", label: "Wire" },
  { id: "normals", label: "Normals" },
  { id: "xray", label: "Split Cut" },
];

const LIGHTING_OPTIONS: { id: LightingRig; label: string; dot: string }[] = [
  { id: "studio", label: "Studio Warm", dot: "#f5b963" },
  { id: "daylight", label: "Daylight", dot: "#f8fafc" },
  { id: "foundry", label: "Foundry", dot: "#fb923c" },
  { id: "neon", label: "Neon Rim", dot: "#67e8f9" },
];

const MOTION_OPTIONS: { id: RigMotionPreset; label: string }[] = [
  { id: "turntable", label: "Spin" },
  { id: "idle_float", label: "Float" },
  { id: "walk_cycle", label: "Walk Rig" },
  { id: "none", label: "Static" },
];

export default function Viewer3D({
  specimenPreset = "relic",
  accentHex = "#f5b963",
  modelUrl,
  modelFormat = "glb",
  modelTitle = "Forge3D Model",
  isGenerating = false,
  progress = 0,
  stageLabel = "Ready",
  sourceImageDataUrl,
  stats,
  compact = false,
  statusTag,
  onToast,
}: Viewer3DProps) {
  const tier = useMotionTier();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const modelAnchorRef = useRef<THREE.Group | null>(null);
  const activeGroupRef = useRef<THREE.Group | null>(null);
  const origMaterialsRef = useRef<Map<THREE.Mesh, THREE.Material | THREE.Material[]>>(
    new Map()
  );
  const gridRef = useRef<THREE.Group | null>(null);
  const sliceRingRef = useRef<THREE.Mesh | null>(null);
  const shockwaveRef = useRef<THREE.Mesh | null>(null);
  const particlePointsRef = useRef<THREE.Points | null>(null);
  const particleUniformsRef = useRef<{
    uTime: { value: number };
    uCondense: { value: number };
    uSize: { value: number };
  } | null>(null);
  const lightsRef = useRef<{
    key: THREE.DirectionalLight;
    rim: THREE.DirectionalLight;
    fill: THREE.PointLight;
    ambient: THREE.AmbientLight;
  } | null>(null);
  const clipPlanesRef = useRef<{
    upper: THREE.Plane;
    lower: THREE.Plane;
  } | null>(null);

  const [shading, setShading] = useState<ShadingMode>("pbr");
  const [lighting, setLighting] = useState<LightingRig>("studio");
  const [motion, setMotion] = useState<RigMotionPreset>(() => {
    if (typeof window === "undefined") return "turntable";
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "none"
      : "turntable";
  });
  const [showGrid, setShowGrid] = useState(true);
  const [sliceLevel, setSliceLevel] = useState(52);
  const [loadingAsset, setLoadingAsset] = useState(false);
  const [assetError, setAssetError] = useState<string | null>(null);
  const [computedStats, setComputedStats] = useState({
    vertices: 24180,
    faces: 48120,
  });
  const [exportingFormat, setExportingFormat] = useState<OutputFormat | null>(
    null
  );
  const [webglError, setWebglError] = useState(false);

  const motionRef = useRef(motion);
  const isGeneratingRef = useRef(isGenerating);
  const progressRef = useRef(progress);
  const shadingRef = useRef(shading);

  useEffect(() => {
    motionRef.current = motion;
    isGeneratingRef.current = isGenerating;
    progressRef.current = progress;
    shadingRef.current = shading;
  }, [motion, isGenerating, progress, shading]);

  // Initialize Three.js WebGL scene + optional UnrealBloomPass post-processing
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        preserveDrawingBuffer: true,
        powerPreference: "high-performance",
      });
    } catch {
      queueMicrotask(() => setWebglError(true));
      return;
    }

    const w0 = Math.max(1, container.clientWidth);
    const h0 = Math.max(1, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, tier === "full" ? 2 : 1.5));
    renderer.setSize(w0, h0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.localClippingEnabled = true;
    rendererRef.current = renderer;

    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(40, w0 / h0, 0.1, 100);
    camera.position.set(2.5, 1.4, 3.0);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 1.4;
    controls.maxDistance = 7.5;
    controls.maxPolarAngle = Math.PI * 0.86;
    controlsRef.current = controls;

    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    if (tier === "full") {
      composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      bloomPass = new UnrealBloomPass(new THREE.Vector2(w0, h0), 0.38, 0.45, 0.72);
      composer.addPass(bloomPass);
      composer.addPass(new OutputPass());
    }

    const ambient = new THREE.AmbientLight(0xdbeafe, 0.45);
    const key = new THREE.DirectionalLight(0xffe0b2, 2.35);
    key.position.set(4, 6, 4);
    const rim = new THREE.DirectionalLight(0x67e8f9, 1.8);
    rim.position.set(-4.5, 2.5, -4);
    const fill = new THREE.PointLight(0xf5b963, 1.5, 12);
    fill.position.set(0, -2.2, 2.5);
    scene.add(ambient, key, rim, fill);
    lightsRef.current = { key, rim, fill, ambient };

    const floorGroup = new THREE.Group();
    floorGroup.position.y = -1.24;
    const polar = new THREE.PolarGridHelper(2.5, 12, 5, 64, 0x334155, 0x1e293b);
    if (Array.isArray(polar.material)) {
      polar.material.forEach((m) => {
        m.transparent = true;
        m.opacity = 0.4;
      });
    } else {
      polar.material.transparent = true;
      polar.material.opacity = 0.4;
    }
    floorGroup.add(polar);

    const outerRing = new THREE.Mesh(
      new THREE.RingGeometry(2.46, 2.5, 96),
      new THREE.MeshBasicMaterial({
        color: 0xf5b963,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.42,
      })
    );
    outerRing.rotation.x = -Math.PI / 2;
    floorGroup.add(outerRing);
    scene.add(floorGroup);
    gridRef.current = floorGroup;

    const sliceRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.36, 0.014, 12, 96),
      new THREE.MeshBasicMaterial({
        color: 0x67e8f9,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
      })
    );
    sliceRing.rotation.x = Math.PI / 2;
    sliceRing.visible = false;
    scene.add(sliceRing);
    sliceRingRef.current = sliceRing;

    // Expanding harmonic shockwave ring during model synthesis
    const shockwave = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.06, 72),
      new THREE.MeshBasicMaterial({
        color: 0xf5b963,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
      })
    );
    shockwave.rotation.x = -Math.PI / 2;
    shockwave.position.y = -1.18;
    scene.add(shockwave);
    shockwaveRef.current = shockwave;

    const anchor = new THREE.Group();
    scene.add(anchor);
    modelAnchorRef.current = anchor;

    const uniforms = {
      uTime: { value: 0 },
      uCondense: { value: 0 },
      uSize: { value: renderer.getPixelRatio() * 14.5 },
    };
    particleUniformsRef.current = uniforms;
    const points = buildParticleSystem(uniforms);
    scene.add(points);
    particlePointsRef.current = points;

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(1, entry.contentRect.width);
        const h = Math.max(1, entry.contentRect.height);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        composer?.setSize(w, h);
        bloomPass?.setSize(w, h);
      }
    });
    ro.observe(container);

    const clock = new THREE.Clock();
    let rafId = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      uniforms.uTime.value = t;

      if (isGeneratingRef.current) {
        const p = Math.max(0, Math.min(1, progressRef.current / 100));
        uniforms.uCondense.value = p;
        sliceRing.visible = true;
        sliceRing.position.y = Math.sin(t * 2.8) * 1.05;

        // Pulsing radial shockwave
        const pulse = (t * 0.75) % 1;
        shockwave.scale.setScalar(0.5 + pulse * 2.4);
        (shockwave.material as THREE.MeshBasicMaterial).opacity =
          (1 - pulse) * 0.65;

        if (bloomPass) bloomPass.strength = 0.62;

        anchor.visible = p > 0.35;
        const s = p > 0.35 ? 0.55 + ((p - 0.35) / 0.65) * 0.45 : 0.01;
        anchor.scale.setScalar(s);
        anchor.position.y = 0;
        anchor.rotation.set(0, t * 0.75, 0);
      } else {
        uniforms.uCondense.value = 0;
        (shockwave.material as THREE.MeshBasicMaterial).opacity = 0;
        if (bloomPass) bloomPass.strength = 0.36;

        anchor.visible = true;
        anchor.scale.setScalar(1);

        const m = motionRef.current;
        if (m === "turntable") {
          anchor.position.y = 0;
          anchor.rotation.z = 0;
          anchor.rotation.y += 0.0045;
        } else if (m === "idle_float") {
          anchor.position.y = Math.sin(t * 1.8) * 0.1;
          anchor.rotation.z = Math.sin(t * 0.9) * 0.04;
          anchor.rotation.y += 0.003;
        } else if (m === "walk_cycle") {
          anchor.position.y = Math.abs(Math.sin(t * 4.5)) * 0.09;
          anchor.rotation.z = Math.sin(t * 4.5) * 0.06;
          anchor.rotation.y = Math.sin(t * 1.1) * 0.35;
        } else {
          anchor.position.y = 0;
          anchor.rotation.z = 0;
        }

        sliceRing.visible = shadingRef.current === "xray";
      }

      points.rotation.y = isGeneratingRef.current ? t * 0.42 : t * 0.05;
      controls.update();
      if (composer) composer.render();
      else renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      controls.dispose();
      composer?.dispose();
      envTarget.dispose();
      renderer.dispose();
      points.geometry.dispose();
      (points.material as THREE.Material).dispose();
      container.innerHTML = "";
    };
  }, [tier]);

  // Update particle cloud when generating
  useEffect(() => {
    const pts = particlePointsRef.current;
    if (!pts) return;
    let cancelled = false;

    const updateCloud = async () => {
      if (isGenerating && sourceImageDataUrl) {
        const sampled = await sampleImageToPointCloud(sourceImageDataUrl, 3400);
        if (!cancelled) {
          replaceParticleGeometry(pts, sampled.positions, sampled.colors, sampled.count, true);
        }
      } else if (isGenerating) {
        const cloud = createPromptCloud(3200);
        replaceParticleGeometry(pts, cloud.positions, cloud.colors, cloud.count, true);
      } else {
        const ambient = createAmbientCloud(1500);
        replaceParticleGeometry(pts, ambient.positions, ambient.colors, ambient.count, false);
      }
    };

    updateCloud();
    return () => {
      cancelled = true;
    };
  }, [isGenerating, sourceImageDataUrl]);

  const applyShading = useCallback(
    (root: THREE.Group, mode: ShadingMode, slicePct: number) => {
      if (clipPlanesRef.current == null) {
        clipPlanesRef.current = {
          upper: new THREE.Plane(new THREE.Vector3(0, -1, 0), 1.5),
          lower: new THREE.Plane(new THREE.Vector3(0, 1, 0), 1.5),
        };
      }
      const planes = clipPlanesRef.current;
      const cutY = -1.1 + (slicePct / 100) * 2.2;
      planes.upper.constant = cutY;
      planes.lower.constant = -cutY;

      if (sliceRingRef.current && !isGeneratingRef.current) {
        sliceRingRef.current.position.y = cutY;
        sliceRingRef.current.visible = mode === "xray";
      }

      const existingClone = root.getObjectByName("__xray_wire_clone__");
      if (existingClone) root.remove(existingClone);

      root.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        if (!origMaterialsRef.current.has(obj)) {
          origMaterialsRef.current.set(obj, obj.material);
        }
        const orig = origMaterialsRef.current.get(obj)!;

        if (mode === "pbr") {
          obj.material = orig;
          setClipPlanes(obj.material, null);
        } else if (mode === "clay") {
          obj.material = new THREE.MeshStandardMaterial({
            color: 0xd6d3d1,
            metalness: 0.08,
            roughness: 0.78,
          });
        } else if (mode === "wireframe") {
          obj.material = new THREE.MeshBasicMaterial({
            color: 0x67e8f9,
            wireframe: true,
            transparent: true,
            opacity: 0.72,
          });
        } else if (mode === "normals") {
          obj.material = new THREE.MeshNormalMaterial();
        } else if (mode === "xray") {
          const cloned = Array.isArray(orig)
            ? orig.map((m) => m.clone())
            : orig.clone();
          setClipPlanes(cloned, [planes.upper]);
          if (Array.isArray(cloned)) {
            cloned.forEach((m) => (m.side = THREE.DoubleSide));
          } else {
            cloned.side = THREE.DoubleSide;
          }
          obj.material = cloned;
        }
      });

      if (mode === "xray") {
        const clone = root.clone(true);
        clone.name = "__xray_wire_clone__";
        clone.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.material = new THREE.MeshBasicMaterial({
              color: 0x67e8f9,
              wireframe: true,
              transparent: true,
              opacity: 0.52,
              clippingPlanes: [planes.lower],
            });
          }
        });
        root.add(clone);
      }
    },
    []
  );

  // Load remote model or procedural specimen
  useEffect(() => {
    const anchor = modelAnchorRef.current;
    if (!anchor) return;
    let cancelled = false;

    const load = async () => {
      while (anchor.children.length > 0) {
        const child = anchor.children[0];
        anchor.remove(child);
        disposeTree(child);
      }
      origMaterialsRef.current.clear();

      if (modelUrl) {
        setLoadingAsset(true);
        setAssetError(null);
        try {
          const loaded = await loadRemoteModel(modelUrl, modelFormat);
          if (cancelled) {
            disposeTree(loaded.group);
            return;
          }
          anchor.add(loaded.group);
          activeGroupRef.current = loaded.group;
          setComputedStats({ vertices: loaded.vertices, faces: loaded.faces });
          applyShading(loaded.group, shadingRef.current, sliceLevel);
        } catch (err) {
          if (!cancelled) {
            setAssetError(
              err instanceof Error ? err.message : "Could not load 3D file."
            );
            const fallback = buildProceduralSpecimen(specimenPreset, accentHex);
            anchor.add(fallback.group);
            activeGroupRef.current = fallback.group;
            setComputedStats({
              vertices: fallback.vertices,
              faces: fallback.faces,
            });
            applyShading(fallback.group, shadingRef.current, sliceLevel);
          }
        } finally {
          if (!cancelled) setLoadingAsset(false);
        }
      } else {
        const built = buildProceduralSpecimen(specimenPreset, accentHex);
        anchor.add(built.group);
        activeGroupRef.current = built.group;
        setComputedStats({ vertices: built.vertices, faces: built.faces });
        applyShading(built.group, shadingRef.current, sliceLevel);
      }
    };

    load();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modelUrl, modelFormat, specimenPreset, accentHex]);

  useEffect(() => {
    if (activeGroupRef.current) {
      applyShading(activeGroupRef.current, shading, sliceLevel);
    }
  }, [shading, sliceLevel, applyShading]);

  useEffect(() => {
    if (gridRef.current) gridRef.current.visible = showGrid;
  }, [showGrid]);

  useEffect(() => {
    const l = lightsRef.current;
    if (!l) return;
    if (lighting === "studio") {
      l.key.color.setHex(0xffe0b2);
      l.key.intensity = 2.35;
      l.rim.color.setHex(0x67e8f9);
      l.rim.intensity = 1.8;
      l.fill.color.setHex(0xf5b963);
      l.fill.intensity = 1.5;
      l.ambient.intensity = 0.45;
    } else if (lighting === "daylight") {
      l.key.color.setHex(0xffffff);
      l.key.intensity = 2.4;
      l.rim.color.setHex(0xe2e8f0);
      l.rim.intensity = 1.7;
      l.fill.color.setHex(0xffffff);
      l.fill.intensity = 1.1;
      l.ambient.intensity = 0.85;
    } else if (lighting === "foundry") {
      l.key.color.setHex(0xffb74d);
      l.key.intensity = 2.85;
      l.rim.color.setHex(0xf43f5e);
      l.rim.intensity = 1.45;
      l.fill.color.setHex(0xfbbf24);
      l.fill.intensity = 2.0;
      l.ambient.intensity = 0.38;
    } else {
      l.key.color.setHex(0x67e8f9);
      l.key.intensity = 2.3;
      l.rim.color.setHex(0x34d399);
      l.rim.intensity = 2.1;
      l.fill.color.setHex(0x38bdf8);
      l.fill.intensity = 1.75;
      l.ambient.intensity = 0.42;
    }
  }, [lighting]);

  const handleResetCamera = () => {
    if (!cameraRef.current || !controlsRef.current) return;
    cameraRef.current.position.set(2.5, 1.4, 3.0);
    controlsRef.current.target.set(0, 0, 0);
    controlsRef.current.update();
    if (modelAnchorRef.current) modelAnchorRef.current.rotation.set(0, 0, 0);
  };

  const handleSnapshot = () => {
    if (!rendererRef.current) return;
    const link = document.createElement("a");
    link.href = rendererRef.current.domElement.toDataURL("image/png");
    link.download = `${slugify(modelTitle)}-snapshot.png`;
    link.click();
    onToast?.("Saved PNG snapshot.");
  };

  const handleDownload = async (format: OutputFormat) => {
    if (modelUrl && format === modelFormat) {
      const link = document.createElement("a");
      link.href = modelUrl;
      link.download = `${slugify(modelTitle)}.${format}`;
      link.click();
      onToast?.(`Downloading ${format.toUpperCase()} file.`);
      return;
    }

    const group = activeGroupRef.current;
    if (!group) return;
    setExportingFormat(format);
    try {
      const prev = shading;
      if (prev !== "pbr") applyShading(group, "pbr", sliceLevel);
      const blob = await exportGroupToBlob(group, format);
      if (prev !== "pbr") applyShading(group, prev, sliceLevel);

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${slugify(modelTitle)}.${format}`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      onToast?.(`Downloaded ${format.toUpperCase()} (${formatBytes(blob.size)}).`);
    } catch {
      onToast?.(`Failed to export ${format.toUpperCase()}.`);
    } finally {
      setExportingFormat(null);
    }
  };

  const vertices = stats?.vertices ?? computedStats.vertices;
  const faces = stats?.faces ?? computedStats.faces;

  return (
    <SpatialSurface
      tiltStrength={2.2}
      clickRipple={false}
      className="relative flex h-full w-full flex-col overflow-hidden rounded-3xl"
    >
      {/* Top Info Bar */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-black/35 px-4 py-2.5 backdrop-blur-md">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className={`h-2 w-2 rounded-full ${
              isGenerating ? "bg-[#67e8f9] animate-beacon" : "bg-[#f5b963]"
            }`}
          />
          <div className="min-w-0">
            {statusTag && (
              <span className="block font-mono text-[10px] uppercase tracking-widest text-[#94a3b8]">
                {statusTag}
              </span>
            )}
            <div className="flex items-center gap-2">
              <h3 className="truncate text-sm font-semibold text-white">
                {modelTitle}
              </h3>
              {loadingAsset && (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#67e8f9]" />
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-4 font-mono text-[11px] text-[#94a3b8]">
          <span>
            VTX <strong className="text-white">{vertices.toLocaleString()}</strong>
          </span>
          <span>
            TRI <strong className="text-white">{faces.toLocaleString()}</strong>
          </span>
          {stats?.inferenceSeconds ? (
            <span className="hidden sm:inline text-[#67e8f9]">
              {stats.inferenceSeconds}s
            </span>
          ) : null}
        </div>
      </div>

      {/* WebGL Canvas */}
      <div className="relative flex-1 min-h-[290px]">
        {webglError ? (
          <div className="flex h-full flex-col items-center justify-center p-8 text-center">
            <Sparkles className="h-9 w-9 text-[#f5b963] mb-2" />
            <p className="text-sm font-medium text-white">
              3D Preview Unavailable
            </p>
            <p className="mt-1 max-w-xs text-xs text-[#94a3b8]">
              WebGL is disabled in this browser, but you can still generate and
              download 3D models.
            </p>
          </div>
        ) : (
          <div
            ref={containerRef}
            role="img"
            aria-label="Interactive 3D model viewer. Drag to rotate, scroll to zoom."
            className="h-full w-full cursor-grab active:cursor-grabbing touch-none"
          />
        )}

        {isGenerating && (
          <div
            aria-live="polite"
            className="pointer-events-none absolute inset-x-4 bottom-4 z-20 rounded-xl border border-[#67e8f9]/35 bg-[#050812]/85 px-4 py-3 backdrop-blur-md"
          >
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-medium text-[#a5f3fc]">{stageLabel}</span>
              <span className="font-mono font-bold text-white">{progress}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#f5b963] via-[#ffd89b] to-[#67e8f9] transition-all duration-300"
                style={{ width: `${Math.max(4, progress)}%` }}
              />
            </div>
          </div>
        )}

        {assetError && (
          <div className="absolute top-3 inset-x-3 z-20 rounded-xl border border-rose-400/40 bg-rose-950/75 px-3 py-2 text-xs text-rose-200 backdrop-blur-md">
            Could not load generated file ({assetError}).
          </div>
        )}

        {shading === "xray" && !isGenerating && (
          <div className="absolute right-4 bottom-4 left-4 sm:left-auto sm:w-64 z-20 rounded-xl border border-[#67e8f9]/35 bg-[#050812]/90 px-3.5 py-2.5 backdrop-blur-md animate-shutter">
            <div className="flex items-center justify-between text-[11px] font-mono text-[#67e8f9] mb-1">
              <span className="inline-flex items-center gap-1.5">
                <Scissors className="h-3.5 w-3.5" />
                X-RAY SLICE
              </span>
              <span>{sliceLevel}%</span>
            </div>
            <input
              type="range"
              min={5}
              max={95}
              value={sliceLevel}
              onChange={(e) => setSliceLevel(Number(e.target.value))}
              aria-label="X-Ray Slice Height"
              className="w-full accent-[#67e8f9] cursor-pointer"
            />
          </div>
        )}
      </div>

      {/* Bottom Controls */}
      {!compact && (
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-black/45 px-3.5 py-2.5 backdrop-blur-md">
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="flex items-center gap-0.5 rounded-lg border border-white/10 bg-white/[0.04] p-0.5">
              <Layers className="h-3.5 w-3.5 text-[#94a3b8] mx-1 hidden sm:block" />
              {SHADING_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setShading(opt.id)}
                  className={`rounded-md px-2 py-1 text-[11px] font-medium cursor-pointer ${
                    shading === opt.id
                      ? "bg-white/15 text-white"
                      : "text-[#94a3b8] hover:text-white"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-0.5 rounded-lg border border-white/10 bg-white/[0.04] p-0.5">
              <Activity className="h-3.5 w-3.5 text-[#94a3b8] mx-1 hidden sm:block" />
              {MOTION_OPTIONS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMotion(m.id)}
                  className={`rounded-md px-2 py-1 text-[11px] font-medium cursor-pointer ${
                    motion === m.id
                      ? "bg-[#f5b963]/20 text-[#ffd89b]"
                      : "text-[#94a3b8] hover:text-white"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-1.5 py-1">
              <Sun className="h-3.5 w-3.5 text-[#94a3b8] mr-0.5" />
              {LIGHTING_OPTIONS.map((rig) => (
                <button
                  key={rig.id}
                  type="button"
                  title={rig.label}
                  aria-label={`Lighting: ${rig.label}`}
                  onClick={() => setLighting(rig.id)}
                  className={`h-3.5 w-3.5 rounded-full border cursor-pointer transition-transform ${
                    lighting === rig.id
                      ? "scale-125 border-white"
                      : "border-white/25 opacity-60 hover:opacity-100"
                  }`}
                  style={{ backgroundColor: rig.dot }}
                />
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShowGrid((v) => !v)}
              title="Toggle floor grid"
              className={`rounded-lg border p-1.5 cursor-pointer ${
                showGrid
                  ? "border-white/25 bg-white/10 text-white"
                  : "border-white/10 text-[#94a3b8]"
              }`}
            >
              <Grid3X3 className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={handleResetCamera}
              title="Reset camera"
              aria-label="Reset camera"
              className="rounded-lg border border-white/10 p-1.5 text-[#94a3b8] hover:text-white cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={handleSnapshot}
              title="Save PNG snapshot"
              aria-label="Save PNG snapshot"
              className="rounded-lg border border-white/10 p-1.5 text-[#94a3b8] hover:text-white cursor-pointer"
            >
              <Camera className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            {(["glb", "obj", "stl"] as OutputFormat[]).map((fmt) => {
              const primary = fmt === modelFormat;
              const busy = exportingFormat === fmt;
              return (
                <button
                  key={fmt}
                  type="button"
                  disabled={isGenerating || busy}
                  onClick={() => handleDownload(fmt)}
                  className={`btn-future inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold uppercase cursor-pointer disabled:opacity-45 ${
                    primary
                      ? "bg-gradient-to-r from-[#f5b963] to-[#ffd89b] text-[#05070e]"
                      : "border border-white/15 bg-white/[0.05] text-white hover:border-[#f5b963]/50"
                  }`}
                >
                  {busy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                  {fmt}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {compact && (
        <div className="relative z-10 flex items-center justify-between border-t border-white/10 bg-black/40 px-3.5 py-2 text-[11px] text-[#94a3b8]">
          <span className="inline-flex items-center gap-1.5">
            <Orbit className="h-3.5 w-3.5 text-[#f5b963]" />
            Drag to rotate · Scroll to zoom
          </span>
          <button
            type="button"
            onClick={handleResetCamera}
            className="text-white/80 hover:text-white cursor-pointer"
          >
            Reset view
          </button>
        </div>
      )}
    </SpatialSurface>
  );
}

function createAmbientCloud(count: number) {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const u = Math.random() * Math.PI * 2;
    const v = Math.random() * Math.PI * 2;
    const R = 1.65 + (Math.random() - 0.5) * 0.45;
    const r = 0.25 + Math.random() * 0.24;
    positions[i * 3] = (R + r * Math.cos(v)) * Math.cos(u);
    positions[i * 3 + 1] = r * Math.sin(v) * 0.85;
    positions[i * 3 + 2] = (R + r * Math.cos(v)) * Math.sin(u);
    const warm = i % 3 === 0;
    colors[i * 3] = warm ? 0.96 : 0.4;
    colors[i * 3 + 1] = warm ? 0.72 : 0.91;
    colors[i * 3 + 2] = warm ? 0.39 : 0.98;
  }
  return { positions, colors, count };
}

function createSeeds(count: number): Float32Array {
  const arr = new Float32Array(count);
  for (let i = 0; i < count; i++) arr[i] = Math.random();
  return arr;
}

function buildParticleSystem(uniforms: {
  uTime: { value: number };
  uCondense: { value: number };
  uSize: { value: number };
}): THREE.Points {
  const cloud = createAmbientCloud(1500);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(cloud.positions, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(cloud.colors, 3));
  geo.setAttribute("aSeed", new THREE.BufferAttribute(createSeeds(cloud.count), 1));

  const mat = new THREE.ShaderMaterial({
    uniforms: { ...uniforms, uMode: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec3 color;
      attribute float aSeed;
      uniform float uTime;
      uniform float uCondense;
      uniform float uSize;
      uniform float uMode;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vColor = color;
        vec3 pos = position;
        if (uMode > 0.5) {
          float spread = 1.0 - uCondense;
          float angle = aSeed * 6.2831 + uTime * (1.2 + spread * 2.0);
          vec3 offset = vec3(cos(angle) * 1.65 * spread, sin(aSeed * 12.0 + uTime * 1.5) * 0.9 * spread, sin(angle) * 1.65 * spread);
          pos = mix(position * 0.55 + offset, position, smoothstep(0.05, 0.92, uCondense));
          vAlpha = 0.55 + 0.45 * uCondense;
        } else {
          pos.y += sin(uTime * 1.1 + aSeed * 6.28) * 0.06;
          vAlpha = 0.3 + 0.18 * sin(uTime * 1.8 + aSeed * 10.0);
        }
        vec4 mv = modelViewMatrix * vec4(pos, 1.0);
        gl_PointSize = clamp(uSize / max(0.6, -mv.z), 1.5, 9.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        if (d > 0.5) discard;
        gl_FragColor = vec4(vColor, smoothstep(0.5, 0.05, d) * vAlpha);
      }
    `,
  });

  return new THREE.Points(geo, mat);
}

function replaceParticleGeometry(
  points: THREE.Points,
  positions: Float32Array,
  colors: Float32Array,
  count: number,
  condensing: boolean
) {
  points.geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  points.geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  points.geometry.setAttribute("aSeed", new THREE.BufferAttribute(createSeeds(count), 1));
  points.geometry.computeBoundingSphere();
  const mat = points.material as THREE.ShaderMaterial;
  if (mat.uniforms?.uMode) mat.uniforms.uMode.value = condensing ? 1 : 0;
}

function setClipPlanes(
  mat: THREE.Material | THREE.Material[],
  planes: THREE.Plane[] | null
) {
  if (Array.isArray(mat)) mat.forEach((m) => (m.clippingPlanes = planes));
  else mat.clippingPlanes = planes;
}

function disposeTree(root: THREE.Object3D) {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry?.dispose();
      if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
      else obj.material?.dispose();
    }
  });
}

function slugify(s: string) {
  return (
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "forge3d-model"
  );
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
