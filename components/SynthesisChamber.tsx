"use client";

import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import {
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
  exportGroupToBlob,
  loadRemoteModel,
  sampleImageToPointCloud,
} from "@/lib/three-models";
import { SPECIMEN_PRESETS, type SpecimenPreset } from "@/lib/samples";
import type { ModelStats, OutputFormat } from "@/lib/types";

export type ShadingMode = "pbr" | "clay" | "wireframe" | "normals" | "xray";
export type LightingRig = "obsidian" | "solar" | "studio" | "biophotonic";

interface SynthesisChamberProps {
  /** Active specimen preset when idle or in Chamber Simulation mode */
  specimenPreset: SpecimenPreset["id"];
  onSelectSpecimen: (preset: SpecimenPreset["id"]) => void;
  /** Remote / proxied 3D model URL returned by Modal */
  modelUrl?: string;
  modelFormat: OutputFormat;
  modelTitle: string;
  /** Live synthesis job state */
  isSynthesizing: boolean;
  progress: number;
  stageLabel: string;
  sourceImageDataUrl?: string | null;
  activeStats?: ModelStats;
  /** True when showing a generated result (Modal or simulation) vs default specimen */
  isGeneratedResult: boolean;
  isSimulationMode?: boolean;
  onExportToast?: (msg: string) => void;
}

const SHADING_MODES: { id: ShadingMode; label: string }[] = [
  { id: "pbr", label: "PBR" },
  { id: "clay", label: "Clay" },
  { id: "wireframe", label: "Wire" },
  { id: "normals", label: "Normals" },
  { id: "xray", label: "Split Cut" },
];

const LIGHTING_RIGS: { id: LightingRig; label: string; dot: string }[] = [
  { id: "obsidian", label: "Obsidian Rim", dot: "#f5b963" },
  { id: "solar", label: "Solar Foundry", dot: "#fb923c" },
  { id: "studio", label: "Lab Neutral", dot: "#e2e8f0" },
  { id: "biophotonic", label: "Biophotonic", dot: "#67e8f9" },
];

export default function SynthesisChamber({
  specimenPreset,
  onSelectSpecimen,
  modelUrl,
  modelFormat,
  modelTitle,
  isSynthesizing,
  progress,
  stageLabel,
  sourceImageDataUrl,
  activeStats,
  isGeneratedResult,
  isSimulationMode,
  onExportToast,
}: SynthesisChamberProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const modelAnchorRef = useRef<THREE.Group | null>(null);
  const activeMeshGroupRef = useRef<THREE.Group | null>(null);
  const originalMaterialsRef = useRef<Map<THREE.Mesh, THREE.Material | THREE.Material[]>>(
    new Map()
  );
  const gridRef = useRef<THREE.Group | null>(null);
  const sliceRingRef = useRef<THREE.Mesh | null>(null);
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

  const [shading, setShading] = useState<ShadingMode>("pbr");
  const [lighting, setLighting] = useState<LightingRig>("obsidian");
  const [autoRotate, setAutoRotate] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [sliceLevel, setSliceLevel] = useState<number>(52); // 0..100 for Split Cut
  const [isLoadingAsset, setIsLoadingAsset] = useState<boolean>(false);
  const [assetError, setAssetError] = useState<string | null>(null);
  const [computedStats, setComputedStats] = useState<{
    vertices: number;
    faces: number;
  }>({ vertices: 24180, faces: 48120 });
  const [isExporting, setIsExporting] = useState<OutputFormat | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState<boolean>(false);

  const autoRotateRef = useRef(autoRotate);
  const isSynthesizingRef = useRef(isSynthesizing);
  const progressRef = useRef(progress);
  const shadingRef = useRef(shading);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
    isSynthesizingRef.current = isSynthesizing;
    progressRef.current = progress;
    shadingRef.current = shading;
  }, [autoRotate, isSynthesizing, progress, shading]);

  // Clipping planes for Split Cut X-Ray & progressive mesh reveal (initialized outside render)
  const clipPlanesRef = useRef<{
    upper: THREE.Plane;
    lower: THREE.Plane;
  } | null>(null);

  // Initialize Three.js WebGL Scene
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        preserveDrawingBuffer: true, // Enables crisp PNG snapshots
        powerPreference: "high-performance",
      });
    } catch {
      queueMicrotask(() => setWebglUnavailable(true));
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.16;
    renderer.localClippingEnabled = true;
    rendererRef.current = renderer;

    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    // Procedural Studio PMREM Environment for crisp metallic PBR reflections
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(
      40,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      100
    );
    camera.position.set(2.55, 1.45, 3.05);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.055;
    controls.minDistance = 1.45;
    controls.maxDistance = 7.5;
    controls.maxPolarAngle = Math.PI * 0.86;
    controls.target.set(0, 0, 0);
    controlsRef.current = controls;

    // Studio Lighting Rig
    const ambient = new THREE.AmbientLight(0xdbeafe, 0.45);
    const key = new THREE.DirectionalLight(0xffe0b2, 2.35);
    key.position.set(4, 6, 4);
    const rim = new THREE.DirectionalLight(0x67e8f9, 1.85);
    rim.position.set(-4.5, 2.5, -4);
    const fill = new THREE.PointLight(0xf5b963, 1.6, 12);
    fill.position.set(0, -2.2, 2.5);
    scene.add(ambient, key, rim, fill);
    lightsRef.current = { key, rim, fill, ambient };

    // Calibration Chamber Floor (Circular Reticle Rings + Subtle Polar Grid)
    const floorGroup = new THREE.Group();
    floorGroup.position.y = -1.24;

    const polarGrid = new THREE.PolarGridHelper(2.5, 12, 5, 64, 0x334155, 0x1e293b);
    if (Array.isArray(polarGrid.material)) {
      polarGrid.material.forEach((m) => {
        m.transparent = true;
        m.opacity = 0.42;
      });
    } else {
      polarGrid.material.transparent = true;
      polarGrid.material.opacity = 0.42;
    }
    floorGroup.add(polarGrid);

    const outerRingGeo = new THREE.RingGeometry(2.46, 2.5, 96);
    const outerRingMat = new THREE.MeshBasicMaterial({
      color: 0xf5b963,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.35,
    });
    const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
    outerRing.rotation.x = -Math.PI / 2;
    floorGroup.add(outerRing);

    scene.add(floorGroup);
    gridRef.current = floorGroup;

    // Laser Slice Ring (visible during Split Cut or Synthesis tomography)
    const sliceRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.38, 0.012, 12, 96),
      new THREE.MeshBasicMaterial({
        color: 0x67e8f9,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
      })
    );
    sliceRing.rotation.x = Math.PI / 2;
    sliceRing.visible = false;
    scene.add(sliceRing);
    sliceRingRef.current = sliceRing;

    // Anchor where loaded / procedural 3D models live
    const modelAnchor = new THREE.Group();
    scene.add(modelAnchor);
    modelAnchorRef.current = modelAnchor;

    // Ambient Photonic Field Shader Particles
    const uniforms = {
      uTime: { value: 0 },
      uCondense: { value: 0 },
      uSize: { value: renderer.getPixelRatio() * 14.0 },
    };
    particleUniformsRef.current = uniforms;

    // Build initial ambient toroidal particle cloud
    const initialPoints = buildParticleSystem(uniforms);
    scene.add(initialPoints);
    particlePointsRef.current = initialPoints;

    // ResizeObserver for crisp responsive viewport
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(1, entry.contentRect.width);
        const h = Math.max(1, entry.contentRect.height);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    ro.observe(container);

    // Animation Loop
    const clock = new THREE.Clock();
    let rafId = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const elapsed = clock.getElapsedTime();
      uniforms.uTime.value = elapsed;

      if (isSynthesizingRef.current) {
        const p = Math.max(0, Math.min(1, progressRef.current / 100));
        uniforms.uCondense.value = p;
        // Tomography laser sweep
        sliceRing.visible = true;
        sliceRing.position.y = Math.sin(elapsed * 2.6) * 1.05;
        sliceRing.scale.setScalar(0.92 + Math.sin(elapsed * 4) * 0.04);

        // Gradually materialize model inside condensing particle cloud
        if (modelAnchorRef.current) {
          modelAnchorRef.current.visible = p > 0.35;
          const revealScale = p > 0.35 ? 0.55 + ((p - 0.35) / 0.65) * 0.45 : 0.01;
          modelAnchorRef.current.scale.setScalar(revealScale);
          modelAnchorRef.current.rotation.y = elapsed * 0.65;
        }
      } else {
        uniforms.uCondense.value = 0;
        if (modelAnchorRef.current) {
          modelAnchorRef.current.visible = true;
          modelAnchorRef.current.scale.setScalar(1);
          if (autoRotateRef.current) {
            modelAnchorRef.current.rotation.y += 0.0042;
          }
        }
        sliceRing.visible = shadingRef.current === "xray";
      }

      if (particlePointsRef.current) {
        particlePointsRef.current.rotation.y = isSynthesizingRef.current
          ? elapsed * 0.38
          : elapsed * 0.055;
      }

      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      controls.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (particlePointsRef.current) {
        particlePointsRef.current.geometry.dispose();
        (particlePointsRef.current.material as THREE.Material).dispose();
      }
      container.innerHTML = "";
    };
  }, []);

  // Update particle cloud from uploaded image whenever synthesis starts
  useEffect(() => {
    const scene = sceneRef.current;
    const uniforms = particleUniformsRef.current;
    if (!scene || !uniforms) return;

    let cancelled = false;

    const rebuildCloud = async () => {
      if (isSynthesizing && sourceImageDataUrl) {
        const sampled = await sampleImageToPointCloud(sourceImageDataUrl, 3400);
        if (cancelled) return;
        replaceParticleGeometry(
          particlePointsRef.current,
          sampled.positions,
          sampled.colors,
          sampled.count,
          true
        );
      } else {
        const ambient = createAmbientTorusCloud(1600);
        replaceParticleGeometry(
          particlePointsRef.current,
          ambient.positions,
          ambient.colors,
          ambient.count,
          false
        );
      }
    };

    rebuildCloud();
    return () => {
      cancelled = true;
    };
  }, [isSynthesizing, sourceImageDataUrl]);

  // Apply shading mode & Split Cut clipping plane to the active 3D model
  const applyShadingToGroup = useCallback(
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

      if (sliceRingRef.current && !isSynthesizingRef.current) {
        sliceRingRef.current.position.y = cutY;
        sliceRingRef.current.visible = mode === "xray";
      }

      // Remove previous xray wireframe clone if present
      const existingClone = root.getObjectByName("__xray_wire_clone__");
      if (existingClone) {
        root.remove(existingClone);
      }

      root.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;

        if (!originalMaterialsRef.current.has(obj)) {
          originalMaterialsRef.current.set(obj, obj.material);
        }
        const orig = originalMaterialsRef.current.get(obj)!;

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
          // Top half shows clipped PBR; bottom half is rendered by a cryo wireframe clone
          const clonedMat = Array.isArray(orig)
            ? orig.map((m) => m.clone())
            : orig.clone();
          setClipPlanes(clonedMat, [planes.upper]);
          if (Array.isArray(clonedMat)) {
            clonedMat.forEach((m) => (m.side = THREE.DoubleSide));
          } else {
            clonedMat.side = THREE.DoubleSide;
          }
          obj.material = clonedMat;
        }
      });

      if (mode === "xray") {
        const wireClone = root.clone(true);
        wireClone.name = "__xray_wire_clone__";
        wireClone.traverse((obj) => {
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
        root.add(wireClone);
      }
    },
    []
  );

  // Load either remote Modal GLB/OBJ/STL OR procedural specimen into the Chamber
  useEffect(() => {
    const anchor = modelAnchorRef.current;
    if (!anchor) return;

    let cancelled = false;
    setAssetError(null);

    const loadAsset = async () => {
      // Clear previous model cleanly
      while (anchor.children.length > 0) {
        const child = anchor.children[0];
        anchor.remove(child);
        disposeObjectTree(child);
      }
      originalMaterialsRef.current.clear();

      if (modelUrl) {
        setIsLoadingAsset(true);
        try {
          const loaded = await loadRemoteModel(modelUrl, modelFormat);
          if (cancelled) {
            disposeObjectTree(loaded.group);
            return;
          }
          anchor.add(loaded.group);
          activeMeshGroupRef.current = loaded.group;
          setComputedStats({
            vertices: loaded.vertices,
            faces: loaded.faces,
          });
          applyShadingToGroup(loaded.group, shadingRef.current, sliceLevel);
        } catch (err) {
          if (!cancelled) {
            setAssetError(
              err instanceof Error
                ? err.message
                : "Could not parse the generated 3D asset."
            );
            const fallback = buildProceduralSpecimen(specimenPreset);
            anchor.add(fallback.group);
            activeMeshGroupRef.current = fallback.group;
            setComputedStats({
              vertices: fallback.vertices,
              faces: fallback.faces,
            });
            applyShadingToGroup(fallback.group, shadingRef.current, sliceLevel);
          }
        } finally {
          if (!cancelled) setIsLoadingAsset(false);
        }
      } else {
        const presetMeta = SPECIMEN_PRESETS.find((p) => p.id === specimenPreset);
        const built = buildProceduralSpecimen(
          specimenPreset,
          presetMeta?.accent ?? "#f5b963"
        );
        anchor.add(built.group);
        activeMeshGroupRef.current = built.group;
        setComputedStats({
          vertices: activeStats?.vertices ?? built.vertices,
          faces: activeStats?.faces ?? built.faces,
        });
        applyShadingToGroup(built.group, shadingRef.current, sliceLevel);
      }
    };

    loadAsset();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modelUrl, modelFormat, specimenPreset]);

  // Re-apply shading or slice height immediately when user tweaks controls
  useEffect(() => {
    const group = activeMeshGroupRef.current;
    if (!group) return;
    applyShadingToGroup(group, shading, sliceLevel);
  }, [shading, sliceLevel, applyShadingToGroup]);

  // Toggle floor calibration grid
  useEffect(() => {
    if (gridRef.current) {
      gridRef.current.visible = showGrid;
    }
  }, [showGrid]);

  // Update studio lighting rig
  useEffect(() => {
    const lights = lightsRef.current;
    if (!lights) return;
    if (lighting === "obsidian") {
      lights.key.color.setHex(0xffe0b2);
      lights.key.intensity = 2.35;
      lights.rim.color.setHex(0x67e8f9);
      lights.rim.intensity = 1.85;
      lights.fill.color.setHex(0xf5b963);
      lights.fill.intensity = 1.6;
      lights.ambient.intensity = 0.45;
    } else if (lighting === "solar") {
      lights.key.color.setHex(0xffb74d);
      lights.key.intensity = 2.85;
      lights.rim.color.setHex(0xf43f5e);
      lights.rim.intensity = 1.45;
      lights.fill.color.setHex(0xfbbf24);
      lights.fill.intensity = 2.0;
      lights.ambient.intensity = 0.38;
    } else if (lighting === "studio") {
      lights.key.color.setHex(0xffffff);
      lights.key.intensity = 2.4;
      lights.rim.color.setHex(0xe2e8f0);
      lights.rim.intensity = 1.7;
      lights.fill.color.setHex(0xffffff);
      lights.fill.intensity = 1.1;
      lights.ambient.intensity = 0.85;
    } else {
      lights.key.color.setHex(0x67e8f9);
      lights.key.intensity = 2.3;
      lights.rim.color.setHex(0x34d399);
      lights.rim.intensity = 2.1;
      lights.fill.color.setHex(0x38bdf8);
      lights.fill.intensity = 1.75;
      lights.ambient.intensity = 0.42;
    }
  }, [lighting]);

  const handleResetCamera = () => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls) return;
    camera.position.set(2.55, 1.45, 3.05);
    controls.target.set(0, 0, 0);
    controls.update();
    if (modelAnchorRef.current) {
      modelAnchorRef.current.rotation.set(0, 0, 0);
    }
  };

  const handleSnapshot = () => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    const dataUrl = renderer.domElement.toDataURL("image/png");
    const link = document.createElement("a");
    link.href = dataUrl;
    link.download = `${slugify(modelTitle)}-render.png`;
    link.click();
    onExportToast?.("Captured 3D chamber snapshot (PNG).");
  };

  const handleDownloadModel = async (format: OutputFormat) => {
    // If backed by a real Modal asset URL and format matches, download directly
    // from our credential-safe server proxy route.
    if (modelUrl && format === modelFormat) {
      const link = document.createElement("a");
      link.href = modelUrl;
      link.download = `${slugify(modelTitle)}.${format}`;
      link.click();
      onExportToast?.(`Downloading ${format.toUpperCase()} mesh from engine.`);
      return;
    }

    const group = activeMeshGroupRef.current;
    if (!group) return;

    setIsExporting(format);
    try {
      // Export clean PBR geometry without temporary xray clones
      const prevMode = shading;
      if (prevMode !== "pbr") {
        applyShadingToGroup(group, "pbr", sliceLevel);
      }
      const blob = await exportGroupToBlob(group, format);
      if (prevMode !== "pbr") {
        applyShadingToGroup(group, prevMode, sliceLevel);
      }

      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = `${slugify(modelTitle)}.${format}`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 4000);
      onExportToast?.(
        `Exported ${format.toUpperCase()} (${formatBytes(blob.size)}).`
      );
    } catch {
      onExportToast?.(`Failed to export ${format.toUpperCase()} mesh.`);
    } finally {
      setIsExporting(null);
    }
  };

  const displayVertices = activeStats?.vertices ?? computedStats.vertices;
  const displayFaces = activeStats?.faces ?? computedStats.faces;

  return (
    <section
      aria-label="3D Spatial Synthesis Chamber"
      className="relative flex flex-col w-full h-full min-h-[440px] lg:min-h-[640px] rounded-2xl optical-panel reticle-corners overflow-hidden"
    >
      {/* Top Chamber HUD Bar */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-white/10 bg-black/35 backdrop-blur-md">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className={`inline-flex h-2 w-2 rounded-full ${
              isSynthesizing
                ? "bg-[#67e8f9] animate-orbit-pulse shadow-[0_0_12px_#67e8f9]"
                : isGeneratedResult
                ? "bg-[#34d399] shadow-[0_0_10px_#34d399]"
                : "bg-[#f5b963] shadow-[0_0_10px_#f5b963]"
            }`}
          />
          <div className="truncate">
            <div className="flex items-center gap-2">
              <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#8b98ad]">
                {isSynthesizing
                  ? "TOMOGRAPHY ACTIVE"
                  : isGeneratedResult
                  ? isSimulationMode
                    ? "CHAMBER SIMULATION"
                    : "MODAL 3D RESULT"
                  : "CHAMBER SPECIMEN"}
              </span>
              {isLoadingAsset && (
                <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[#67e8f9]">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Loading mesh...
                </span>
              )}
            </div>
            <h2 className="text-sm font-semibold text-white truncate">
              {modelTitle}
            </h2>
          </div>
        </div>

        {/* Specimen Quick-Switcher when not actively generating */}
        {!isSynthesizing && !isGeneratedResult && (
          <div
            className="flex items-center gap-1 rounded-full bg-white/[0.04] p-1 border border-white/10"
            role="group"
            aria-label="Chamber Specimen Presets"
          >
            {SPECIMEN_PRESETS.map((preset) => {
              const active = specimenPreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onSelectSpecimen(preset.id)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-all cursor-pointer ${
                    active
                      ? "bg-[#f5b963]/20 text-[#ffd89b] border border-[#f5b963]/45 shadow-[0_0_16px_rgba(245,185,99,0.18)]"
                      : "text-[#8b98ad] hover:text-white border border-transparent"
                  }`}
                >
                  {preset.title.split(" ")[0]}
                </button>
              );
            })}
          </div>
        )}

        {/* Mesh Telemetry Readout */}
        <div className="hidden sm:flex items-center gap-4 font-mono text-[11px] text-[#8b98ad]">
          <div>
            <span className="text-white/40 mr-1.5">VTX</span>
            <span className="text-white/90">
              {displayVertices.toLocaleString()}
            </span>
          </div>
          <div>
            <span className="text-white/40 mr-1.5">TRI</span>
            <span className="text-white/90">
              {displayFaces.toLocaleString()}
            </span>
          </div>
          {activeStats?.inferenceSeconds ? (
            <div>
              <span className="text-white/40 mr-1.5">TIME</span>
              <span className="text-[#67e8f9]">
                {activeStats.inferenceSeconds}s
              </span>
            </div>
          ) : null}
        </div>
      </div>

      {/* Main WebGL Spatial Viewport */}
      <div className="relative flex-1 min-h-[340px]">
        {webglUnavailable ? (
          <div className="flex flex-col items-center justify-center h-full p-8 text-center">
            <Sparkles className="h-10 w-10 text-[#f5b963] mb-3" />
            <p className="text-sm font-medium text-white">
              WebGL Spatial Renderer Unavailable
            </p>
            <p className="text-xs text-[#8b98ad] mt-1 max-w-sm">
              Your browser environment has WebGL disabled. You can still upload
              images, monitor generation progress, and download 3D files.
            </p>
          </div>
        ) : (
          <div
            ref={containerRef}
            className="w-full h-full cursor-grab active:cursor-grabbing touch-none"
            aria-label="Interactive 3D model canvas. Drag to orbit, scroll to zoom."
            role="img"
          />
        )}

        {/* Live Synthesis Progress Overlay inside Viewport */}
        {isSynthesizing && (
          <div
            className="pointer-events-none absolute inset-x-4 bottom-4 sm:inset-x-6 sm:bottom-6 z-20 flex flex-col gap-2 rounded-xl border border-[#67e8f9]/30 bg-[#050811]/85 px-4 py-3 backdrop-blur-md"
            aria-live="polite"
          >
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-mono uppercase tracking-[0.14em] text-[#67e8f9]">
                {stageLabel}
              </span>
              <span className="font-mono font-semibold text-white">
                {progress}%
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#f5b963] via-[#ffd89b] to-[#67e8f9] transition-all duration-300"
                style={{ width: `${Math.max(4, progress)}%` }}
              />
            </div>
          </div>
        )}

        {/* Asset Parse Warning Banner */}
        {assetError && (
          <div className="absolute top-3 left-3 right-3 z-20 rounded-lg border border-rose-400/40 bg-rose-950/75 px-3 py-2 text-xs text-rose-200 backdrop-blur-md">
            Could not render remote mesh ({assetError}). Showing chamber
            fallback.
          </div>
        )}

        {/* Split-Plane Materializer Slider (Active in Split Cut X-Ray Mode) */}
        {shading === "xray" && !isSynthesizing && (
          <div className="absolute left-4 right-4 bottom-4 sm:left-auto sm:right-4 sm:w-72 z-20 rounded-xl border border-[#67e8f9]/35 bg-[#060912]/90 px-3.5 py-2.5 backdrop-blur-md animate-shutter">
            <div className="flex items-center justify-between text-[11px] font-mono text-[#67e8f9] mb-1.5">
              <span className="inline-flex items-center gap-1.5">
                <Scissors className="h-3.5 w-3.5" />
                SPATIAL SLICE PLANE
              </span>
              <span>{sliceLevel}%</span>
            </div>
            <input
              type="range"
              min={5}
              max={95}
              value={sliceLevel}
              onChange={(e) => setSliceLevel(Number(e.target.value))}
              aria-label="Spatial X-Ray Slice Plane Height"
              className="w-full accent-[#67e8f9] cursor-pointer"
            />
          </div>
        )}
      </div>

      {/* Bottom Inspection & Download Dock */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5 border-t border-white/10 bg-black/45 backdrop-blur-md">
        {/* Shading & Lighting Controls */}
        <div className="flex flex-wrap items-center gap-1.5">
          <div
            className="flex items-center gap-0.5 rounded-lg bg-white/[0.04] p-0.5 border border-white/10"
            role="group"
            aria-label="3D Shading Mode"
          >
            <Layers className="h-3.5 w-3.5 text-[#8b98ad] mx-1.5 hidden sm:block" />
            {SHADING_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setShading(m.id)}
                className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                  shading === m.id
                    ? "bg-white/15 text-white"
                    : "text-[#8b98ad] hover:text-white"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {/* Lighting Rig Selector */}
          <div
            className="flex items-center gap-1 rounded-lg bg-white/[0.04] px-1.5 py-1 border border-white/10"
            role="group"
            aria-label="Lighting Rig"
          >
            <Sun className="h-3.5 w-3.5 text-[#8b98ad] mr-0.5" />
            {LIGHTING_RIGS.map((rig) => (
              <button
                key={rig.id}
                type="button"
                title={rig.label}
                aria-label={`Lighting: ${rig.label}`}
                onClick={() => setLighting(rig.id)}
                className={`h-4 w-4 rounded-full border transition-transform cursor-pointer ${
                  lighting === rig.id
                    ? "scale-125 border-white shadow-[0_0_10px_rgba(255,255,255,0.4)]"
                    : "border-white/25 opacity-65 hover:opacity-100"
                }`}
                style={{ backgroundColor: rig.dot }}
              />
            ))}
          </div>

          {/* Camera & Viewport Toggles */}
          <button
            type="button"
            onClick={() => setAutoRotate((v) => !v)}
            aria-pressed={autoRotate}
            title="Toggle turntable spin"
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] transition-colors cursor-pointer ${
              autoRotate
                ? "border-[#f5b963]/45 bg-[#f5b963]/15 text-[#ffd89b]"
                : "border-white/10 bg-white/[0.03] text-[#8b98ad] hover:text-white"
            }`}
          >
            <Orbit className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Spin</span>
          </button>

          <button
            type="button"
            onClick={() => setShowGrid((v) => !v)}
            aria-pressed={showGrid}
            title="Toggle calibration grid"
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] transition-colors cursor-pointer ${
              showGrid
                ? "border-white/25 bg-white/10 text-white"
                : "border-white/10 bg-white/[0.03] text-[#8b98ad] hover:text-white"
            }`}
          >
            <Grid3X3 className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={handleResetCamera}
            title="Reset camera"
            aria-label="Reset camera view"
            className="inline-flex items-center rounded-lg border border-white/10 bg-white/[0.03] p-1.5 text-[#8b98ad] hover:text-white transition-colors cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={handleSnapshot}
            title="Capture PNG Snapshot"
            aria-label="Capture PNG snapshot"
            className="inline-flex items-center rounded-lg border border-white/10 bg-white/[0.03] p-1.5 text-[#8b98ad] hover:text-white transition-colors cursor-pointer"
          >
            <Camera className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Multi-Format 3D Export Actions */}
        <div className="flex items-center gap-1.5">
          {(["glb", "obj", "stl"] as OutputFormat[]).map((fmt) => {
            const isPrimary = fmt === modelFormat;
            const busy = isExporting === fmt;
            return (
              <button
                key={fmt}
                type="button"
                disabled={isSynthesizing || busy}
                onClick={() => handleDownloadModel(fmt)}
                className={`btn-photonic inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold uppercase tracking-wider cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                  isPrimary
                    ? "bg-gradient-to-r from-[#f5b963] to-[#ffd89b] text-[#06080f] shadow-[0_0_24px_rgba(245,185,99,0.28)]"
                    : "border border-white/15 bg-white/[0.05] text-white/90 hover:border-[#f5b963]/50"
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
    </section>
  );
}

// ---------------------------------------------------------------------------
// Particle Shader & Geometry Helpers
// ---------------------------------------------------------------------------

function createAmbientTorusCloud(count: number) {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const u = Math.random() * Math.PI * 2;
    const v = Math.random() * Math.PI * 2;
    const R = 1.65 + (Math.random() - 0.5) * 0.45;
    const r = 0.28 + Math.random() * 0.25;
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

function buildParticleSystem(uniforms: {
  uTime: { value: number };
  uCondense: { value: number };
  uSize: { value: number };
}): THREE.Points {
  const cloud = createAmbientTorusCloud(1600);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.BufferAttribute(cloud.positions, 3)
  );
  geometry.setAttribute("color", new THREE.BufferAttribute(cloud.colors, 3));
  geometry.setAttribute(
    "aSeed",
    new THREE.BufferAttribute(createSeedArray(cloud.count), 1)
  );

  const material = new THREE.ShaderMaterial({
    uniforms: {
      ...uniforms,
      uMode: { value: 0 },
    },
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
          // Helical condensation from orbital cloud into image silhouette
          float spread = (1.0 - uCondense);
          float angle = aSeed * 6.2831 + uTime * (1.2 + spread * 2.0);
          vec3 orbitOffset = vec3(
            cos(angle) * (1.65 * spread),
            sin(aSeed * 12.0 + uTime * 1.5) * (0.95 * spread),
            sin(angle) * (1.65 * spread)
          );
          pos = mix(position * 0.55 + orbitOffset, position, smoothstep(0.05, 0.92, uCondense));
          vAlpha = 0.55 + 0.45 * uCondense;
        } else {
          // Gentle cosmic breathing in idle chamber
          pos.y += sin(uTime * 1.1 + aSeed * 6.28) * 0.06;
          vAlpha = 0.32 + 0.18 * sin(uTime * 1.8 + aSeed * 10.0);
        }

        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        gl_PointSize = clamp(uSize / max(0.6, -mvPosition.z), 1.5, 9.0);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        float dist = length(gl_PointCoord - vec2(0.5));
        if (dist > 0.5) discard;
        float glow = smoothstep(0.5, 0.05, dist);
        gl_FragColor = vec4(vColor, glow * vAlpha);
      }
    `,
  });

  return new THREE.Points(geometry, material);
}

function replaceParticleGeometry(
  points: THREE.Points | null,
  positions: Float32Array,
  colors: Float32Array,
  count: number,
  condensing: boolean
) {
  if (!points) return;
  const geo = points.geometry;
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.setAttribute(
    "aSeed",
    new THREE.BufferAttribute(createSeedArray(count), 1)
  );
  geo.computeBoundingSphere();

  const mat = points.material as THREE.ShaderMaterial;
  if (mat.uniforms?.uMode) {
    mat.uniforms.uMode.value = condensing ? 1 : 0;
  }
}

function createSeedArray(count: number): Float32Array {
  const arr = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    arr[i] = Math.random();
  }
  return arr;
}

function setClipPlanes(
  mat: THREE.Material | THREE.Material[],
  planes: THREE.Plane[] | null
) {
  if (Array.isArray(mat)) {
    mat.forEach((m) => {
      m.clippingPlanes = planes;
    });
  } else {
    mat.clippingPlanes = planes;
  }
}

function disposeObjectTree(root: THREE.Object3D) {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry?.dispose();
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => m.dispose());
      } else {
        obj.material?.dispose();
      }
    }
  });
}

function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "forge3d-model"
  );
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
