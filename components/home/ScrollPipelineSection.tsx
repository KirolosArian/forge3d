"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, useFrame } from "@react-three/fiber";
import { EffectComposer, Bloom } from "@react-three/postprocessing";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { useDeviceTier } from "@/hooks/useDeviceTier";

gsap.registerPlugin(ScrollTrigger);

const STAGES = [
  {
    index: "01",
    title: "Single-View Capture",
    description:
      "Your reference image is normalized, foreground-segmented, and projected into a calibrated camera frustum.",
  },
  {
    index: "02",
    title: "Spatial Point Cloud",
    description:
      "Multi-view latent priors scatter 2D pixel cues into a volumetric 3D point cloud across depth and surface normals.",
  },
  {
    index: "03",
    title: "Watertight Reconstruction",
    description:
      "Implicit surface extraction turns the spatial cloud into clean triangle topology ready for inspection.",
  },
  {
    index: "04",
    title: "Studio Inspection & Export",
    description:
      "Orbit under customizable lighting rigs, toggle wireframe overlays, and export GLB, OBJ, or STL.",
  },
];

const PARTICLE_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uProgress;
  attribute vec3 aTarget;
  attribute float aSeed;
  varying float vMix;

  void main() {
    float scatter = sin(clamp(uProgress * 1.4, 0.0, 1.0) * 3.14159);
    vec3 noiseOffset = vec3(
      sin(uTime * 1.3 + aSeed * 18.0),
      cos(uTime * 1.1 + aSeed * 24.0),
      sin(uTime * 0.9 + aSeed * 11.0)
    ) * (0.65 * scatter);

    float morph = smoothstep(0.18, 0.72, uProgress);
    vec3 pos = mix(position, aTarget, morph) + noiseOffset;

    vMix = morph;
    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_PointSize = (tierScale() * (1.8 + scatter * 1.6)) / max(-mvPos.z, 0.5);
    gl_Position = projectionMatrix * mvPos;
  }
`.replace("tierScale()", "14.0");

const PARTICLE_FRAG = /* glsl */ `
  precision mediump float;
  varying float vMix;
  uniform float uProgress;

  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c);
    if (d > 0.5) discard;

    float alpha = smoothstep(0.5, 0.08, d) * (1.0 - smoothstep(0.74, 0.96, uProgress));
    vec3 cyan = vec3(0.21, 0.94, 0.85);
    vec3 coral = vec3(1.0, 0.36, 0.23);
    vec3 col = mix(cyan, coral, vMix * 0.45);
    gl_FragColor = vec4(col, alpha * 0.9);
  }
`;

function ScrollSculpture({
  progressRef,
  particleCount,
  reducedMotion,
}: {
  progressRef: React.MutableRefObject<number>;
  particleCount: number;
  reducedMotion: boolean;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const solidMeshRef = useRef<THREE.Mesh>(null);
  const wireMeshRef = useRef<THREE.Mesh>(null);
  const framePlaneRef = useRef<THREE.Mesh>(null);
  const shaderRef = useRef<THREE.ShaderMaterial>(null);

  const geometry = useMemo(() => {
    const knot = new THREE.TorusKnotGeometry(1.1, 0.36, 128, 24);
    const knotPos = knot.getAttribute("position");

    const positions = new Float32Array(particleCount * 3);
    const targets = new Float32Array(particleCount * 3);
    const seeds = new Float32Array(particleCount);

    const side = Math.ceil(Math.sqrt(particleCount));
    for (let i = 0; i < particleCount; i++) {
      // Stage 1: flat image grid
      const gx = ((i % side) / side - 0.5) * 2.8;
      const gy = (Math.floor(i / side) / side - 0.5) * 2.8;
      positions[i * 3] = gx;
      positions[i * 3 + 1] = gy;
      positions[i * 3 + 2] = 0;

      // Stage 2/3: target knot surface
      const sampleIdx = Math.floor((i / particleCount) * knotPos.count);
      targets[i * 3] = knotPos.getX(sampleIdx);
      targets[i * 3 + 1] = knotPos.getY(sampleIdx);
      targets[i * 3 + 2] = knotPos.getZ(sampleIdx);
      seeds[i] = (i * 0.6180339887) % 1;
    }
    knot.dispose();

    const buf = new THREE.BufferGeometry();
    buf.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    buf.setAttribute("aTarget", new THREE.BufferAttribute(targets, 3));
    buf.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));
    return buf;
  }, [particleCount]);

  const initialUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uProgress: { value: 0 },
    }),
    []
  );

  useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  useFrame((state) => {
    const p = progressRef.current;
    if (shaderRef.current) {
      shaderRef.current.uniforms.uProgress.value = p;
      if (!reducedMotion) {
        shaderRef.current.uniforms.uTime.value = state.clock.getElapsedTime();
      }
    }

    if (groupRef.current && !reducedMotion) {
      groupRef.current.rotation.y =
        state.clock.getElapsedTime() * 0.28 + p * Math.PI * 1.25;
      groupRef.current.rotation.x = Math.sin(p * Math.PI) * 0.25;
    }

    if (framePlaneRef.current) {
      const mat = framePlaneRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0, 0.35 * (1 - p * 3.0));
      framePlaneRef.current.visible = mat.opacity > 0.01;
    }

    if (wireMeshRef.current) {
      const mat = wireMeshRef.current.material as THREE.MeshBasicMaterial;
      const wireIn = THREE.MathUtils.smoothstep(p, 0.42, 0.68);
      const wireOut = 1 - THREE.MathUtils.smoothstep(p, 0.85, 1.0) * 0.6;
      mat.opacity = wireIn * wireOut * 0.72;
      wireMeshRef.current.visible = mat.opacity > 0.01;
    }

    if (solidMeshRef.current) {
      const mat = solidMeshRef.current.material as THREE.MeshStandardMaterial;
      mat.opacity = THREE.MathUtils.smoothstep(p, 0.68, 0.96);
      solidMeshRef.current.visible = mat.opacity > 0.01;
    }
  });

  return (
    <group ref={groupRef}>
      <ambientLight intensity={0.45} />
      <directionalLight position={[4, 5, 4]} intensity={2.2} color="#ffffff" />
      <pointLight position={[-3, -2, 3]} intensity={2.5} color="#36f0d8" />
      <pointLight position={[3, -3, -2]} intensity={2.0} color="#ff5d3a" />

      {/* Flat input reference frame */}
      <mesh ref={framePlaneRef}>
        <planeGeometry args={[2.8, 2.8, 10, 10]} />
        <meshBasicMaterial
          color="#36f0d8"
          wireframe
          transparent
          opacity={0.35}
        />
      </mesh>

      {/* GPU morphing particle cloud */}
      <points geometry={geometry}>
        <shaderMaterial
          ref={shaderRef}
          vertexShader={PARTICLE_VERT}
          fragmentShader={PARTICLE_FRAG}
          uniforms={initialUniforms}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>

      {/* Reconstructed wireframe mesh */}
      <mesh ref={wireMeshRef} visible={false}>
        <torusKnotGeometry args={[1.1, 0.36, 96, 20]} />
        <meshBasicMaterial
          color="#36f0d8"
          wireframe
          transparent
          opacity={0}
        />
      </mesh>

      {/* Final PBR sculpted mesh */}
      <mesh ref={solidMeshRef} visible={false}>
        <torusKnotGeometry args={[1.1, 0.36, 128, 28]} />
        <meshStandardMaterial
          color="#dce4ee"
          metalness={0.72}
          roughness={0.22}
          transparent
          opacity={0}
        />
      </mesh>
    </group>
  );
}

export function ScrollPipelineSection() {
  const sectionRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<number>(0);
  const [activeStage, setActiveStage] = useState(0);
  const reducedMotion = useReducedMotion();
  const { tier } = useDeviceTier();

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;

    if (reducedMotion) {
      progressRef.current = 0.85;
      return;
    }

    const trigger = ScrollTrigger.create({
      trigger: el,
      start: "top top+=100",
      end: "bottom bottom-=100",
      scrub: 0.4,
      onUpdate: (self) => {
        progressRef.current = self.progress;
        const idx = Math.min(3, Math.floor(self.progress * 4));
        setActiveStage(idx);
      },
    });

    return () => trigger.kill();
  }, [reducedMotion]);

  const particleCount = tier === "lite" ? 900 : 2200;

  return (
    <section
      ref={sectionRef}
      className="relative mx-auto max-w-7xl px-6 py-24"
    >
      <div className="mb-14 max-w-2xl">
        <span className="font-mono text-xs tracking-widest text-[#36f0d8] uppercase">
          Pipeline Architecture
        </span>
        <h2 className="mt-2 font-[family-name:var(--font-display)] text-3xl font-semibold tracking-tight text-white sm:text-5xl">
          From flat pixels to spatial topology
        </h2>
      </div>

      <div className="grid gap-12 lg:grid-cols-12 lg:items-start">
        {/* Scrollable Stage Narrative */}
        <div className="space-y-8 lg:col-span-5">
          {STAGES.map((stage, i) => {
            const isActive = activeStage === i;
            return (
              <button
                key={stage.index}
                type="button"
                onClick={() => {
                  setActiveStage(i);
                  progressRef.current = (i + 0.5) / 4;
                }}
                className={`block w-full rounded-3xl border p-6 text-left transition-all duration-300 ${
                  isActive
                    ? "glass-panel border-[#36f0d8]/45 shadow-[0_18px_50px_rgba(0,0,0,0.6)]"
                    : "border-white/8 bg-white/[0.02] opacity-70 hover:border-white/20 hover:opacity-100"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs text-[#36f0d8]">
                    STAGE {stage.index}
                  </span>
                  <span
                    className={`h-2 w-2 rounded-full ${
                      isActive ? "bg-[#36f0d8]" : "bg-white/20"
                    }`}
                  />
                </div>
                <h3 className="mt-3 font-[family-name:var(--font-display)] text-xl font-semibold text-white">
                  {stage.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#9ba3b4]">
                  {stage.description}
                </p>
              </button>
            );
          })}
        </div>

        {/* Sticky Scroll-Driven 3D Canvas */}
        <div className="lg:sticky lg:top-28 lg:col-span-7">
          <div className="glass-panel specular-border relative h-[420px] w-full overflow-hidden rounded-3xl sm:h-[540px]">
            <div className="pointer-events-none absolute top-5 left-5 z-10 flex items-center gap-2 rounded-full border border-white/15 bg-black/55 px-3 py-1 font-mono text-[11px] text-[#36f0d8] backdrop-blur-md">
              <span className="h-1.5 w-1.5 rounded-full bg-[#36f0d8]" />
              <span>{STAGES[activeStage]?.title}</span>
            </div>

            <Canvas
              dpr={tier === "lite" ? 1 : [1, 1.75]}
              camera={{ position: [0, 0, 4.4], fov: 45 }}
              gl={{ antialias: tier !== "lite", powerPreference: "high-performance" }}
            >
              <color attach="background" args={["#07090e"]} />
              <ScrollSculpture
                progressRef={progressRef}
                particleCount={particleCount}
                reducedMotion={reducedMotion}
              />
              {tier === "high" && !reducedMotion && (
                <EffectComposer>
                  <Bloom
                    intensity={0.65}
                    luminanceThreshold={0.25}
                    luminanceSmoothing={0.85}
                  />
                </EffectComposer>
              )}
            </Canvas>
          </div>
        </div>
      </div>
    </section>
  );
}
