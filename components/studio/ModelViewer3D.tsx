"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { OrbitControls, Grid } from "@react-three/drei";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { useDeviceTier } from "@/hooks/useDeviceTier";

export type LightingPreset = "studio" | "molten" | "daylight" | "cyber";

interface ModelViewer3DProps {
  glbUrl?: string | null;
  sourceImageUrl?: string | null;
  lighting: LightingPreset;
  exposure: number;
  wireframe: boolean;
  autoRotate: boolean;
  showGrid: boolean;
  resetSignal: number;
  onGeometryReady?: (geometry: THREE.BufferGeometry | null, polyCount: number) => void;
  /** Bytes received so far while the GLB downloads (total is 0 when the server sends no size). */
  onLoadProgress?: (loaded: number, total: number) => void;
  onLoadError?: (message: string) => void;
  /** Change this number to download the same GLB again after a failure. */
  reloadSignal?: number;
}

/**
 * Generates a clean procedural sculptural BufferGeometry seeded by the source image's
 * luminance profile (used when Modal engine is offline in visual preview mode).
 */
function buildPreviewGeometry(heights: Float32Array | null): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1.05, 5);
  const pos = geo.getAttribute("position");
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const dir = v.clone().normalize();
    const u = Math.atan2(dir.z, dir.x) / (Math.PI * 2) + 0.5;
    const w = Math.acos(THREE.MathUtils.clamp(dir.y, -1, 1)) / Math.PI;

    let relief = 0.08 * Math.sin(dir.x * 4.2) * Math.cos(dir.y * 3.8);
    if (heights && heights.length === 32 * 32) {
      const gx = Math.min(31, Math.max(0, Math.floor(u * 31)));
      const gy = Math.min(31, Math.max(0, Math.floor(w * 31)));
      const h = heights[gy * 32 + gx];
      relief += (h - 0.5) * 0.42;
    }

    v.copy(dir).multiplyScalar(1.0 + relief);
    pos.setXYZ(i, v.x, v.y, v.z);
  }

  geo.computeVertexNormals();
  return geo;
}

function LightingRig({
  preset,
  exposure,
}: {
  preset: LightingPreset;
  exposure: number;
}) {
  const configs: Record<
    LightingPreset,
    {
      ambient: number;
      keyColor: string;
      keyIntensity: number;
      fillColor: string;
      fillIntensity: number;
      rimColor: string;
      rimIntensity: number;
    }
  > = {
    studio: {
      ambient: 0.6,
      keyColor: "#ffffff",
      keyIntensity: 2.0,
      fillColor: "#f2f4f8",
      fillIntensity: 1.1,
      rimColor: "#ffffff",
      rimIntensity: 0.8,
    },
    molten: {
      ambient: 0.25,
      keyColor: "#ff9e64",
      keyIntensity: 2.5,
      fillColor: "#36f0d8",
      fillIntensity: 1.1,
      rimColor: "#ff5d3a",
      rimIntensity: 2.4,
    },
    daylight: {
      ambient: 0.85,
      keyColor: "#fff8eb",
      keyIntensity: 2.4,
      fillColor: "#cfe2ff",
      fillIntensity: 1.35,
      rimColor: "#ffffff",
      rimIntensity: 1.1,
    },
    cyber: {
      ambient: 0.22,
      keyColor: "#36f0d8",
      keyIntensity: 2.4,
      fillColor: "#6e56cf",
      fillIntensity: 1.8,
      rimColor: "#ff5d3a",
      rimIntensity: 2.2,
    },
  };

  const c = configs[preset];

  return (
    <>
      <ambientLight intensity={c.ambient * exposure} />
      <hemisphereLight args={["#ffffff", "#3a3f4a", 0.9 * exposure]} />
      <NeutralEnvironment intensity={0.9 * exposure} />
      <directionalLight
        position={[4, 6, 4]}
        intensity={c.keyIntensity * exposure}
        color={c.keyColor}
      />
      <directionalLight
        position={[-5, 2, 3]}
        intensity={c.fillIntensity * exposure}
        color={c.fillColor}
      />
      <pointLight
        position={[0, 3, -5]}
        intensity={c.rimIntensity * exposure * 3}
        color={c.rimColor}
      />
    </>
  );
}

/** Soft neutral image-based lighting so every side of the model is lit
 * with its true colours (no HDR download needed). */
function NeutralEnvironment({ intensity }: { intensity: number }) {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    return () => {
      scene.environment = null;
      env.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);
  useEffect(() => {
    (scene as THREE.Scene & { environmentIntensity?: number }).environmentIntensity = intensity;
  }, [scene, intensity]);
  return null;
}

/** Generated GLBs often omit metallic/roughness, which glTF treats as fully
 * metallic: the model then looks dark and mirror-like. Make it a matte surface. */
function makeMatte(root: THREE.Object3D) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    mats.forEach((m) => {
      const sm = m as THREE.MeshStandardMaterial;
      if (sm && "metalness" in sm) {
        sm.metalness = Math.min(sm.metalness ?? 0, 0.05);
        sm.roughness = Math.max(sm.roughness ?? 1, 0.65);
        if (sm.map) sm.map.colorSpace = THREE.SRGBColorSpace;
        sm.needsUpdate = true;
      }
    });
  });
}

function MeshStage({
  glbUrl,
  sourceImageUrl,
  wireframe,
  autoRotate,
  reducedMotion,
  onGeometryReady,
  onLoadProgress,
  onLoadError,
  reloadSignal = 0,
}: {
  glbUrl?: string | null;
  sourceImageUrl?: string | null;
  wireframe: boolean;
  autoRotate: boolean;
  reducedMotion: boolean;
  onGeometryReady?: (geometry: THREE.BufferGeometry | null, polyCount: number) => void;
  /** Bytes received so far while the GLB downloads (total is 0 when the server sends no size). */
  onLoadProgress?: (loaded: number, total: number) => void;
  onLoadError?: (message: string) => void;
  /** Change this number to download the same GLB again after a failure. */
  reloadSignal?: number;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const [loadedAsset, setLoadedAsset] = useState<{
    url: string;
    scene: THREE.Group;
  } | null>(null);
  const [sampledImage, setSampledImage] = useState<{
    url: string;
    heights: Float32Array | null;
    texture: THREE.Texture;
  } | null>(null);

  // Sample source image for preview relief & optional surface texture
  useEffect(() => {
    if (!sourceImageUrl) return;

    let cancelled = false;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (cancelled) return;
      const canvas = document.createElement("canvas");
      canvas.width = 32;
      canvas.height = 32;
      const ctx = canvas.getContext("2d");
      let arr: Float32Array | null = null;
      if (ctx) {
        ctx.drawImage(img, 0, 0, 32, 32);
        const d = ctx.getImageData(0, 0, 32, 32).data;
        arr = new Float32Array(32 * 32);
        for (let i = 0; i < 32 * 32; i++) {
          arr[i] =
            (d[i * 4] * 0.299 + d[i * 4 + 1] * 0.587 + d[i * 4 + 2] * 0.114) /
            255;
        }
      }

      const tex = new THREE.Texture(img);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      setSampledImage((prev) => {
        prev?.texture.dispose();
        return { url: sourceImageUrl, heights: arr, texture: tex };
      });
    };
    img.src = sourceImageUrl;

    return () => {
      cancelled = true;
    };
  }, [sourceImageUrl]);

  // callbacks in refs, so a parent re-render never restarts a download in progress
  const progressCb = useRef(onLoadProgress);
  const errorCb = useRef(onLoadError);
  useEffect(() => {
    progressCb.current = onLoadProgress;
    errorCb.current = onLoadError;
  });

  // Load real GLB if provided by Modal engine
  useEffect(() => {
    if (!glbUrl) return;
    let cancelled = false;
    const loader = new GLTFLoader();
    loader.load(
      glbUrl,
      (gltf) => {
        if (cancelled) return;
        const root = gltf.scene;
        makeMatte(root);
        const box = new THREE.Box3().setFromObject(root);
        const size = box.getSize(new THREE.Vector3());
        const maxDim = Math.max(size.x, size.y, size.z) || 1;
        const scale = 2.1 / maxDim;
        root.scale.setScalar(scale);
        const center = box.getCenter(new THREE.Vector3());
        root.position.sub(center.multiplyScalar(scale));

        let firstGeo: THREE.BufferGeometry | null = null;
        let tris = 0;
        root.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            if (!firstGeo) firstGeo = mesh.geometry;
            const idx = mesh.geometry.index;
            tris += idx
              ? idx.count / 3
              : mesh.geometry.attributes.position.count / 3;
          }
        });

        setLoadedAsset({ url: glbUrl, scene: root });
        onGeometryReady?.(firstGeo, Math.round(tris));
      },
      (ev) => {
        if (!cancelled) progressCb.current?.(ev.loaded, ev.lengthComputable ? ev.total : 0);
      },
      (err) => {
        if (cancelled) return;
        setLoadedAsset(null);
        errorCb.current?.(err instanceof Error ? err.message : "the model file could not be downloaded");
      }
    );
    return () => {
      cancelled = true;
    };
  }, [glbUrl, onGeometryReady, reloadSignal]);

  const loadedScene =
    glbUrl && loadedAsset?.url === glbUrl ? loadedAsset.scene : null;
  const heights =
    sourceImageUrl && sampledImage?.url === sourceImageUrl
      ? sampledImage.heights
      : null;
  const texture =
    sourceImageUrl && sampledImage?.url === sourceImageUrl
      ? sampledImage.texture
      : null;

  const previewGeometry = useMemo(() => {
    // A real model is on its way: never show the fake procedural blob meanwhile.
    if (loadedScene || glbUrl) return null;
    return buildPreviewGeometry(heights);
  }, [heights, loadedScene, glbUrl]);

  useEffect(() => {
    if (!previewGeometry) return;
    const tris = previewGeometry.index
      ? previewGeometry.index.count / 3
      : previewGeometry.attributes.position.count / 3;
    onGeometryReady?.(previewGeometry, Math.round(tris));
    return () => {
      previewGeometry.dispose();
    };
  }, [previewGeometry, onGeometryReady]);

  // Apply wireframe toggle cleanly to loaded GLTF meshes
  useEffect(() => {
    if (!loadedScene) return;
    loadedScene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        const mats = Array.isArray(mesh.material)
          ? mesh.material
          : [mesh.material];
        mats.forEach((m) => {
          if ("wireframe" in m) {
            (m as THREE.MeshStandardMaterial).wireframe = wireframe;
          }
        });
      }
    });
  }, [loadedScene, wireframe]);

  useFrame((_, delta) => {
    if (groupRef.current && autoRotate && !reducedMotion) {
      groupRef.current.rotation.y += delta * 0.45;
    }
  });

  return (
    <group ref={groupRef}>
      {loadedScene ? (
        <primitive object={loadedScene} />
      ) : previewGeometry ? (
        <>
          <mesh geometry={previewGeometry}>
            <meshStandardMaterial
              map={texture}
              color={texture ? "#ffffff" : "#cfd6e4"}
              metalness={0.28}
              roughness={0.38}
              wireframe={wireframe}
            />
          </mesh>
          {wireframe && (
            <mesh geometry={previewGeometry} scale={1.003}>
              <meshBasicMaterial
                color="#36f0d8"
                wireframe
                transparent
                opacity={0.45}
              />
            </mesh>
          )}
        </>
      ) : null}
    </group>
  );
}

export function ModelViewer3D({
  glbUrl,
  sourceImageUrl,
  lighting,
  exposure,
  wireframe,
  autoRotate,
  showGrid,
  resetSignal,
  onGeometryReady,
  onLoadProgress,
  onLoadError,
  reloadSignal,
}: ModelViewer3DProps) {
  const reducedMotion = useReducedMotion();
  const { tier } = useDeviceTier();
  const controlsRef = useRef<OrbitControlsImpl>(null);

  useEffect(() => {
    if (resetSignal > 0 && controlsRef.current) {
      controlsRef.current.reset();
    }
  }, [resetSignal]);

  const bgByPreset: Record<LightingPreset, string> = {
    studio: "#080a10",
    molten: "#0d0808",
    daylight: "#121620",
    cyber: "#05080f",
  };

  return (
    <Canvas
      dpr={tier === "lite" ? 1 : [1, 2]}
      camera={{ position: [0, 0.9, 3.3], fov: 42 }}
      gl={{ antialias: true, powerPreference: "high-performance" }}
    >
      <color attach="background" args={[bgByPreset[lighting]]} />
      <LightingRig preset={lighting} exposure={exposure} />
      <MeshStage
        glbUrl={glbUrl}
        sourceImageUrl={sourceImageUrl}
        wireframe={wireframe}
        autoRotate={autoRotate}
        reducedMotion={reducedMotion}
        onGeometryReady={onGeometryReady}
        onLoadProgress={onLoadProgress}
        onLoadError={onLoadError}
        reloadSignal={reloadSignal}
      />
      {showGrid && (
        <Grid
          position={[0, -1.35, 0]}
          args={[12, 12]}
          cellSize={0.5}
          cellThickness={0.6}
          cellColor="#1c2433"
          sectionSize={2.0}
          sectionThickness={1.0}
          sectionColor="#294c52"
          fadeDistance={10}
          fadeStrength={1.5}
        />
      )}
      <OrbitControls
        ref={controlsRef}
        enableDamping
        dampingFactor={0.07}
        minDistance={1.5}
        maxDistance={8}
      />
    </Canvas>
  );
}
