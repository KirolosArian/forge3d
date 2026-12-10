"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls, Grid } from "@react-three/drei";
import { EffectComposer, Bloom } from "@react-three/postprocessing";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { collectRigBones, retargetClipToTarget } from "@/lib/boneMap";
import {
  buildProceduralClip,
  type ProceduralAnimId,
} from "@/lib/proceduralAnimations";
import type { HumanoidAnimationEntry } from "@/lib/animations";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { useDeviceTier } from "@/hooks/useDeviceTier";

export interface VfxToggles {
  projectorBeam: boolean;
  beatSpotlight: boolean;
  beatBurst: boolean;
  motionTrails: boolean;
  shockwave: boolean;
  filmGrain: boolean;
  bloom: boolean;
}

export interface ActiveClipSelection {
  kind: "procedural" | "humanoid";
  id: string;
  humanoidEntry?: HumanoidAnimationEntry;
}

interface RigAnimateSceneProps {
  glbUrl?: string | null;
  riggedGlbUrl?: string | null;
  sourceImageUrl?: string | null;
  activeSelection: ActiveClipSelection;
  bpm: number;
  intensity: number;
  playing: boolean;
  speed: number;
  loop: boolean;
  scrubTime: number | null;
  showBones: boolean;
  vfx: VfxToggles;
  beatTriggerCount: number;
  onTimelineUpdate: (current: number, duration: number) => void;
  onModelMeta: (bonesCount: number, rootObj: THREE.Object3D | null, clips: THREE.AnimationClip[]) => void;
  onCanvasReady: (canvas: HTMLCanvasElement | null) => void;
  onShockwaveTrigger?: () => void;
}

const BEAM_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const BEAM_FRAG = /* glsl */ `
  precision mediump float;
  uniform float uTime;
  uniform float uPulse;
  varying vec2 vUv;

  void main() {
    float xDist = abs(vUv.x - 0.5) * 2.0;
    float coneWidth = mix(0.18, 0.92, 1.0 - vUv.y);
    float cone = smoothstep(coneWidth, 0.0, xDist);
    float fadeY = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.72, vUv.y);
    float flick = 0.92 + 0.08 * sin(floor(uTime * 24.0) * 19.3);
    vec3 col = vec3(1.0, 0.88, 0.68) * cone * fadeY * (0.18 + uPulse * 0.2) * flick;
    gl_FragColor = vec4(col, cone * fadeY * (0.3 + uPulse * 0.25));
  }
`;

function buildFallbackPreviewMesh(sourceImageUrl?: string | null): THREE.Group {
  const group = new THREE.Group();
  group.name = "Forge3D_PreviewModel";
  const geo = new THREE.IcosahedronGeometry(0.95, 4);
  const pos = geo.getAttribute("position");
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const dir = v.clone().normalize();
    const r = 1.0 + 0.1 * Math.sin(dir.x * 4.0) * Math.cos(dir.y * 3.5);
    v.copy(dir).multiplyScalar(r);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    color: "#d4dce8",
    metalness: 0.35,
    roughness: 0.32,
  });

  if (sourceImageUrl) {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const tex = new THREE.Texture(img);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      mat.map = tex;
      mat.color.set("#ffffff");
      mat.needsUpdate = true;
    };
    img.src = sourceImageUrl;
  }

  const mesh = new THREE.Mesh(geo, mat);
  group.add(mesh);
  return group;
}

function RigStageInner({
  glbUrl,
  riggedGlbUrl,
  sourceImageUrl,
  activeSelection,
  bpm,
  intensity,
  playing,
  speed,
  loop,
  scrubTime,
  showBones,
  vfx,
  beatTriggerCount,
  reducedMotion,
  tier,
  onTimelineUpdate,
  onModelMeta,
  onShockwaveTrigger,
}: Omit<RigAnimateSceneProps, "onCanvasReady"> & {
  reducedMotion: boolean;
  tier: "high" | "lite";
}) {
  const rigRootRef = useRef<THREE.Group>(null);
  const modelHolderRef = useRef<THREE.Group>(null);
  const controlsRef = useRef<OrbitControlsImpl>(null);

  const [loadedRoot, setLoadedRoot] = useState<THREE.Object3D | null>(null);
  const [skeletonHelper, setSkeletonHelper] =
    useState<THREE.SkeletonHelper | null>(null);

  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const activeActionRef = useRef<THREE.AnimationAction | null>(null);
  const activeClipRef = useRef<THREE.AnimationClip | null>(null);
  const lastUiReportRef = useRef(0);
  const tabHiddenRef = useRef(false);

  // Beat pulse & shockwave state
  const beatPulseRef = useRef(0);
  const prevTriggerRef = useRef(beatTriggerCount);
  const spotLightRef = useRef<THREE.SpotLight>(null);
  const beamMatRef = useRef<THREE.ShaderMaterial>(null);
  const shockRingRef = useRef<THREE.Mesh>(null);
  const shockLifeRef = useRef(0);
  const jumpShockArmedRef = useRef(true);

  // Dust motes (300 max)
  const dustCount = tier === "lite" ? 120 : 300;
  const dustGeo = useMemo(() => {
    const pos = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      pos[i * 3] = (((Math.sin(i * 17.1) * 43758.5) % 1) - 0.5) * 6;
      pos[i * 3 + 1] = (((Math.cos(i * 31.7) * 19341.2) % 1) - 0.5) * 4.5;
      pos[i * 3 + 2] = (((Math.sin(i * 53.3) * 29183.4) % 1) - 0.5) * 4;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    return g;
  }, [dustCount]);

  // Pooled Beat Burst Particles (2,200 desktop / 900 mobile, well under 5k cap)
  const burstMax = tier === "lite" ? 900 : 2200;
  const burstGeo = useMemo(() => {
    const pos = new Float32Array(burstMax * 3);
    const col = new Float32Array(burstMax * 3);
    for (let i = 0; i < burstMax; i++) {
      pos[i * 3 + 1] = -999;
      col[i * 3] = i % 3 === 0 ? 1.0 : i % 3 === 1 ? 0.55 : 0.35;
      col[i * 3 + 1] = i % 3 === 0 ? 0.78 : i % 3 === 1 ? 0.45 : 0.92;
      col[i * 3 + 2] = i % 3 === 0 ? 0.32 : 1.0;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    return g;
  }, [burstMax]);

  const burstPoolRef = useRef<{
    cursor: number;
    vx: Float32Array;
    vy: Float32Array;
    vz: Float32Array;
    life: Float32Array;
  } | null>(null);

  useEffect(() => {
    burstPoolRef.current = {
      cursor: 0,
      vx: new Float32Array(burstMax),
      vy: new Float32Array(burstMax),
      vz: new Float32Array(burstMax),
      life: new Float32Array(burstMax),
    };
  }, [burstMax]);

  // Motion Trails Pool (400 points tracking hands/feet or object bounding edges)
  const trailMax = 400;
  const trailGeo = useMemo(() => {
    const pos = new Float32Array(trailMax * 3);
    for (let i = 0; i < trailMax; i++) pos[i * 3 + 1] = -999;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    return g;
  }, []);
  const trailLifeRef = useRef(new Float32Array(trailMax));
  const trailCursorRef = useRef(0);

  useEffect(() => {
    return () => {
      dustGeo.dispose();
      burstGeo.dispose();
      trailGeo.dispose();
    };
  }, [dustGeo, burstGeo, trailGeo]);

  // Pause when browser tab is hidden
  useEffect(() => {
    const onVis = () => {
      tabHiddenRef.current = document.hidden;
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  // Load rigged GLB > generated GLB > fallback preview mesh
  useEffect(() => {
    const activeUrl = riggedGlbUrl || glbUrl;
    let cancelled = false;

    const attachRoot = (root: THREE.Object3D) => {
      if (!modelHolderRef.current || !rigRootRef.current) return;
      while (modelHolderRef.current.children.length > 0) {
        modelHolderRef.current.remove(modelHolderRef.current.children[0]);
      }

      // Normalize scale & center onto floor y = -1.0
      const box = new THREE.Box3().setFromObject(root);
      const size = box.getSize(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z) || 1;
      const scale = 2.0 / maxDim;
      root.scale.setScalar(scale);

      const scaledBox = new THREE.Box3().setFromObject(root);
      const center = scaledBox.getCenter(new THREE.Vector3());
      root.position.x -= center.x;
      root.position.z -= center.z;
      root.position.y -= scaledBox.min.y + 1.0;

      modelHolderRef.current.add(root);

      let boneCount = 0;
      root.traverse((obj) => {
        if ((obj as THREE.Bone).isBone) boneCount++;
      });

      const helper = boneCount > 0 ? new THREE.SkeletonHelper(root) : null;

      setSkeletonHelper((prev) => {
        prev?.dispose();
        return helper;
      });
      setLoadedRoot(root);
      mixerRef.current = new THREE.AnimationMixer(rigRootRef.current);
      onModelMeta(
        boneCount,
        rigRootRef.current,
        activeClipRef.current ? [activeClipRef.current] : []
      );
    };

    if (!activeUrl) {
      const fallback = buildFallbackPreviewMesh(sourceImageUrl);
      attachRoot(fallback);
      return;
    }

    const loader = new GLTFLoader();
    loader.load(
      activeUrl,
      (gltf) => {
        if (cancelled) return;
        attachRoot(gltf.scene);
      },
      undefined,
      () => {
        if (!cancelled) {
          attachRoot(buildFallbackPreviewMesh(sourceImageUrl));
        }
      }
    );

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [riggedGlbUrl, glbUrl, sourceImageUrl]);

  // Build / Retarget & Crossfade (0.3s) AnimationClip whenever selection, BPM, or intensity changes
  useEffect(() => {
    const mixer = mixerRef.current;
    const rigRoot = rigRootRef.current;
    if (!mixer || !rigRoot || !loadedRoot) return;

    let cancelled = false;

    const activateClip = (clip: THREE.AnimationClip) => {
      if (cancelled) return;
      const nextAction = mixer.clipAction(clip);
      nextAction.setLoop(
        loop ? THREE.LoopRepeat : THREE.LoopOnce,
        loop ? Infinity : 1
      );
      nextAction.clampWhenFinished = !loop;
      nextAction.reset();
      nextAction.play();
      nextAction.paused = !playing;

      const prevAction = activeActionRef.current;
      if (prevAction && prevAction !== nextAction) {
        prevAction.crossFadeTo(nextAction, 0.3, false);
      }

      activeActionRef.current = nextAction;
      activeClipRef.current = clip;

      let boneCount = 0;
      loadedRoot.traverse((obj) => {
        if ((obj as THREE.Bone).isBone) boneCount++;
      });
      onModelMeta(boneCount, rigRoot, [clip]);
      onTimelineUpdate(0, clip.duration);
    };

    if (activeSelection.kind === "humanoid" && activeSelection.humanoidEntry) {
      const loader = new GLTFLoader();
      loader.load(activeSelection.humanoidEntry.file, (gltf) => {
        if (cancelled || !gltf.animations?.length) return;
        const rawClip = gltf.animations[0];
        const retargeted = retargetClipToTarget(loadedRoot, gltf.scene, rawClip);
        activateClip(retargeted);
      });
    } else {
      const procClip = buildProceduralClip(
        (activeSelection.id as ProceduralAnimId) || "groove",
        rigRoot,
        bpm,
        intensity
      );
      activateClip(procClip);
    }

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSelection, bpm, intensity, loadedRoot]);

  // Sync play/pause, loop, speed & scrubbing
  useEffect(() => {
    const action = activeActionRef.current;
    if (!action) return;
    action.paused = !playing;
    action.setLoop(
      loop ? THREE.LoopRepeat : THREE.LoopOnce,
      loop ? Infinity : 1
    );
    action.clampWhenFinished = !loop;
  }, [playing, loop]);

  useEffect(() => {
    if (mixerRef.current) {
      mixerRef.current.timeScale = speed;
    }
  }, [speed]);

  useEffect(() => {
    const action = activeActionRef.current;
    const mixer = mixerRef.current;
    if (scrubTime === null || !action || !mixer) return;
    action.time = scrubTime;
    mixer.update(0);
  }, [scrubTime]);

  const spawnBurst = (count: number) => {
    if (reducedMotion || !vfx.beatBurst || !burstPoolRef.current) return;
    const pool = burstPoolRef.current;
    const pos = burstGeo.getAttribute("position") as THREE.BufferAttribute;

    for (let i = 0; i < count; i++) {
      const idx = pool.cursor % burstMax;
      pool.cursor++;
      const ang = Math.random() * Math.PI * 2;
      const up = 0.8 + Math.random() * 2.2;
      const spd = 1.1 + Math.random() * 2.4;
      pos.setXYZ(idx, 0, -0.4, 0);
      pool.vx[idx] = Math.cos(ang) * spd;
      pool.vy[idx] = up;
      pool.vz[idx] = Math.sin(ang) * spd;
      pool.life[idx] = 1.0;
    }
    pos.needsUpdate = true;
  };

  useFrame((state, delta) => {
    if (tabHiddenRef.current) return;
    const dt = Math.min(delta, 0.05);
    const t = state.clock.getElapsedTime();

    // Advance AnimationMixer
    if (mixerRef.current && playing) {
      mixerRef.current.update(dt);
      const action = activeActionRef.current;
      const clip = activeClipRef.current;
      if (action && clip && t - lastUiReportRef.current > 0.06) {
        lastUiReportRef.current = t;
        onTimelineUpdate(action.time % Math.max(clip.duration, 0.01), clip.duration);
      }

      // Detect Hype Jump landing phase to fire ground shockwave + impact SFX
      if (
        activeSelection.id === "hype-jump" &&
        clip &&
        action
      ) {
        const phase = (action.time % clip.duration) / clip.duration;
        const sub = (phase * 2) % 1;
        if (sub > 0.72 && jumpShockArmedRef.current) {
          jumpShockArmedRef.current = false;
          if (vfx.shockwave && !reducedMotion) {
            shockLifeRef.current = 1.0;
            onShockwaveTrigger?.();
          }
        } else if (sub < 0.25) {
          jumpShockArmedRef.current = true;
        }
      }
    }

    // Beat trigger sync (from audio beat clock or internal BPM clock)
    if (beatTriggerCount !== prevTriggerRef.current) {
      prevTriggerRef.current = beatTriggerCount;
      beatPulseRef.current = 1.0;
      spawnBurst(tier === "lite" ? 45 : 110);
      if (vfx.shockwave && !reducedMotion && activeSelection.id !== "hype-jump") {
        shockLifeRef.current = 0.85;
      }
    }

    beatPulseRef.current *= Math.exp(-dt * 7.5);

    // Beat-synced spotlight sweep
    if (spotLightRef.current) {
      if (vfx.beatSpotlight && !reducedMotion) {
        spotLightRef.current.position.x = Math.sin(t * (bpm / 60) * 0.8) * 2.8;
        spotLightRef.current.intensity = 18 + beatPulseRef.current * 24;
      } else {
        spotLightRef.current.position.x = 0;
        spotLightRef.current.intensity = 16;
      }
    }

    if (beamMatRef.current) {
      beamMatRef.current.uniforms.uTime.value = t;
      beamMatRef.current.uniforms.uPulse.value = beatPulseRef.current;
    }

    // Shockwave ring expansion
    if (shockRingRef.current) {
      if (shockLifeRef.current > 0.01 && vfx.shockwave && !reducedMotion) {
        shockLifeRef.current = Math.max(0, shockLifeRef.current - dt * 1.6);
        const prog = 1 - shockLifeRef.current;
        const s = 0.35 + prog * 2.8;
        shockRingRef.current.visible = true;
        shockRingRef.current.scale.set(s, s, 1);
        const mat = shockRingRef.current.material as THREE.MeshBasicMaterial;
        mat.opacity = shockLifeRef.current * 0.75;
      } else {
        shockRingRef.current.visible = false;
      }
    }

    // Update Beat Burst Particles
    if (burstPoolRef.current && vfx.beatBurst && !reducedMotion) {
      const pool = burstPoolRef.current;
      const pos = burstGeo.getAttribute("position") as THREE.BufferAttribute;
      let dirty = false;
      for (let i = 0; i < burstMax; i++) {
        if (pool.life[i] > 0) {
          dirty = true;
          pool.life[i] -= dt * 1.15;
          pool.vy[i] -= dt * 2.8;
          const x = pos.getX(i) + pool.vx[i] * dt;
          const y = pos.getY(i) + pool.vy[i] * dt;
          const z = pos.getZ(i) + pool.vz[i] * dt;
          if (pool.life[i] <= 0) {
            pos.setY(i, -999);
          } else {
            pos.setXYZ(i, x, y, z);
          }
        }
      }
      if (dirty) pos.needsUpdate = true;
    }

    // Motion Trails on hands/feet bones (or object edges if unrigged)
    if (vfx.motionTrails && !reducedMotion && playing && loadedRoot) {
      const tPos = trailGeo.getAttribute("position") as THREE.BufferAttribute;
      const bones = collectRigBones(loadedRoot);
      const tracked: THREE.Vector3[] = [];
      const tmp = new THREE.Vector3();

      (["leftHand", "rightHand", "leftFoot", "rightFoot"] as const).forEach(
        (role) => {
          const b = bones.get(role);
          if (b) {
            b.getWorldPosition(tmp);
            tracked.push(tmp.clone());
          }
        }
      );

      if (tracked.length === 0 && rigRootRef.current) {
        const box = new THREE.Box3().setFromObject(rigRootRef.current);
        tracked.push(
          new THREE.Vector3(box.min.x, (box.min.y + box.max.y) * 0.5, box.min.z),
          new THREE.Vector3(box.max.x, (box.min.y + box.max.y) * 0.5, box.max.z)
        );
      }

      for (const wp of tracked) {
        const idx = trailCursorRef.current % trailMax;
        trailCursorRef.current++;
        tPos.setXYZ(idx, wp.x, wp.y, wp.z);
        trailLifeRef.current[idx] = 1.0;
      }

      for (let i = 0; i < trailMax; i++) {
        if (trailLifeRef.current[i] > 0) {
          trailLifeRef.current[i] -= dt * 1.8;
          if (trailLifeRef.current[i] <= 0) tPos.setY(i, -999);
        }
      }
      tPos.needsUpdate = true;
    }
  });

  const beamUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uPulse: { value: 0 },
    }),
    []
  );

  return (
    <>
      <ambientLight intensity={0.42} />
      <directionalLight position={[4, 6, 4]} intensity={1.9} color="#ffffff" />
      <directionalLight position={[-4, 2, -3]} intensity={1.1} color="#818cf8" />

      <spotLight
        ref={spotLightRef}
        position={[0, 4.2, 1.5]}
        angle={0.55}
        penumbra={0.8}
        intensity={18}
        color="#fff3d6"
      />

      {/* Animated Model Rig Root */}
      <group ref={rigRootRef} name="Forge3D_RigRoot">
        <group ref={modelHolderRef} />
      </group>

      {skeletonHelper && <primitive object={skeletonHelper} visible={showBones} />}

      {/* Cinema Projector Beam + Dust Motes */}
      {vfx.projectorBeam && !reducedMotion && (
        <group position={[0, 0.9, -0.4]}>
          <mesh>
            <planeGeometry args={[5.5, 4.6]} />
            <shaderMaterial
              ref={beamMatRef}
              vertexShader={BEAM_VERT}
              fragmentShader={BEAM_FRAG}
              uniforms={beamUniforms}
              transparent
              depthWrite={false}
              blending={THREE.AdditiveBlending}
            />
          </mesh>
          <points geometry={dustGeo}>
            <pointsMaterial
              size={0.028}
              color="#fde68a"
              transparent
              opacity={0.48}
              depthWrite={false}
              blending={THREE.AdditiveBlending}
            />
          </points>
        </group>
      )}

      {/* Beat Particle Burst */}
      {vfx.beatBurst && !reducedMotion && (
        <points geometry={burstGeo}>
          <pointsMaterial
            size={0.045}
            vertexColors
            transparent
            opacity={0.88}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </points>
      )}

      {/* Motion Trails */}
      {vfx.motionTrails && !reducedMotion && (
        <points geometry={trailGeo}>
          <pointsMaterial
            size={0.052}
            color="#60a5fa"
            transparent
            opacity={0.75}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </points>
      )}

      {/* Ground Shockwave Ring */}
      <mesh
        ref={shockRingRef}
        position={[0, -0.99, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        visible={false}
      >
        <ringGeometry args={[0.72, 0.85, 64]} />
        <meshBasicMaterial
          color="#fbbf24"
          transparent
          opacity={0}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>

      <Grid
        position={[0, -1.01, 0]}
        args={[12, 12]}
        cellSize={0.5}
        cellThickness={0.6}
        cellColor="#1c202c"
        sectionSize={2.0}
        sectionThickness={1.0}
        sectionColor="#363d54"
        fadeDistance={10}
        fadeStrength={1.5}
      />

      <OrbitControls
        ref={controlsRef}
        enableDamping
        dampingFactor={0.07}
        minDistance={1.5}
        maxDistance={8}
      />

      {vfx.bloom && tier === "high" && !reducedMotion && (
        <EffectComposer>
          <Bloom
            intensity={0.55}
            luminanceThreshold={0.35}
            luminanceSmoothing={0.9}
          />
        </EffectComposer>
      )}
    </>
  );
}

export function RigAnimateScene(props: RigAnimateSceneProps) {
  const reducedMotion = useReducedMotion();
  const { tier } = useDeviceTier();

  return (
    <div className="relative h-full w-full">
      <Canvas
        dpr={tier === "lite" ? 1 : [1, 1.75]}
        camera={{ position: [0, 0.9, 3.3], fov: 42 }}
        gl={{
          antialias: true,
          preserveDrawingBuffer: true,
          powerPreference: "high-performance",
        }}
        onCreated={({ gl }) => {
          props.onCanvasReady(gl.domElement);
        }}
      >
        <color attach="background" args={["#080a10"]} />
        <RigStageInner
          {...props}
          reducedMotion={reducedMotion}
          tier={tier}
        />
      </Canvas>

      {/* Subtle cinema film grain + vignette overlay */}
      {props.vfx.filmGrain && !reducedMotion && (
        <>
          <div
            aria-hidden="true"
            className="film-grain pointer-events-none absolute inset-0 opacity-[0.045] mix-blend-overlay"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_58%,rgba(0,0,0,0.65)_100%)]"
          />
        </>
      )}
    </div>
  );
}
