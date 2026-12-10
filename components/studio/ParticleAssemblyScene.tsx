"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, useFrame } from "@react-three/fiber";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { useDeviceTier } from "@/hooks/useDeviceTier";

const MAX_POINTS = 25000;

const RELIEF_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uProgress;
  uniform float uPointScale;
  uniform float uScanY;
  uniform float uCardHeight;
  uniform float uReduced;

  attribute vec3 aColor;
  attribute float aDepth;
  attribute float aSeed;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vScanGlow;
  varying float vBright;

  void main() {
    // Progress 0..20%: flat card + first top->bottom scan
    // Progress 20..75%: relief builds and deepens
    // Progress 75..100%: points tighten and brighten
    float scanned = smoothstep(uScanY + 0.16, uScanY - 0.04, position.y);
    float scanFactor = mix(scanned, 1.0, smoothstep(0.20, 0.28, uProgress));

    float depthGrow = mix(0.16, 0.95, smoothstep(0.18, 0.75, uProgress));
    float tighten = smoothstep(0.75, 1.0, uProgress);

    // Subtle shimmer & gentle micro-lift
    float shimmer = sin(uTime * 2.8 + aSeed * 28.0) * 0.5 + 0.5;
    float zLift = aDepth * depthGrow * scanFactor;
    vec3 pos = vec3(position.x, position.y, position.z + zLift);

    // Subtle scanline glow as beam crosses point
    float beamDist = abs(position.y - uScanY);
    float scanHit = exp(-beamDist * 14.0) * (1.0 - smoothstep(0.22, 0.34, uProgress));

    vColor = aColor;
    vAlpha = clamp(scanFactor * (0.85 + 0.15 * tighten), 0.0, 1.0);
    vScanGlow = scanHit;
    vBright = 1.0 + tighten * 0.22 + shimmer * 0.08 * (1.0 - uReduced) * (1.0 - tighten * 0.6);

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    float sizeFactor = mix(1.05, 0.82, tighten) + scanHit * 0.45;
    gl_PointSize = (uPointScale * sizeFactor) / max(-mvPos.z, 0.8);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const RELIEF_FRAG = /* glsl */ `
  precision mediump float;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vScanGlow;
  varying float vBright;

  void main() {
    if (vAlpha <= 0.01) discard;
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;

    float disc = smoothstep(0.5, 0.12, d);
    vec3 scanCol = vec3(0.55, 0.88, 1.0);
    vec3 col = vColor * vBright + scanCol * vScanGlow * 0.65;
    gl_FragColor = vec4(col, disc * vAlpha);
  }
`;

const CARD_VERT = /* glsl */ `
  varying vec2 vUv;
  varying float vLocalY;
  void main() {
    vUv = uv;
    vLocalY = position.y;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const CARD_FRAG = /* glsl */ `
  precision mediump float;

  uniform sampler2D uTex;
  uniform float uHasTex;
  uniform float uScanY;
  uniform float uProgress;

  varying vec2 vUv;
  varying float vLocalY;

  void main() {
    vec4 tex = uHasTex > 0.5 ? texture2D(uTex, vUv) : vec4(0.16, 0.18, 0.24, 1.0);
    // Card stays visible ahead of the scan line; dims behind it and fades out after 25%
    float ahead = smoothstep(uScanY + 0.06, uScanY - 0.06, vLocalY);
    float cardFade = 1.0 - smoothstep(0.18, 0.34, uProgress);
    float alpha = tex.a * mix(0.22, 0.96, ahead) * cardFade;
    if (alpha < 0.01) discard;

    // Soft studio lighting gradient on card
    float light = 0.88 + 0.18 * (vUv.y - 0.5) + 0.12 * (0.5 - abs(vUv.x - 0.5));
    gl_FragColor = vec4(tex.rgb * light, alpha);
  }
`;

interface ReliefData {
  positions: Float32Array;
  colors: Float32Array;
  depths: Float32Array;
  seeds: Float32Array;
  count: number;
  cardWidth: number;
  cardHeight: number;
}

function createFallbackRelief(gridSize: number): ReliefData {
  const count = Math.min(MAX_POINTS, gridSize * gridSize);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const depths = new Float32Array(count);
  const seeds = new Float32Array(count);

  const side = Math.floor(Math.sqrt(count));
  let idx = 0;
  for (let y = 0; y < side && idx < count; y++) {
    for (let x = 0; x < side && idx < count; x++) {
      const u = x / (side - 1) - 0.5;
      const v = 0.5 - y / (side - 1);
      const r = Math.hypot(u, v);
      if (r > 0.44) continue;

      positions[idx * 3] = u * 2.0;
      positions[idx * 3 + 1] = v * 2.0;
      positions[idx * 3 + 2] = 0;

      colors[idx * 3] = 0.45 + 0.35 * (0.5 - u);
      colors[idx * 3 + 1] = 0.62 + 0.25 * (0.5 + v);
      colors[idx * 3 + 2] = 0.95;

      depths[idx] = Math.max(0, 0.48 - r) * 1.4;
      seeds[idx] = (idx * 0.6180339887) % 1;
      idx++;
    }
  }

  return {
    positions: positions.slice(0, idx * 3),
    colors: colors.slice(0, idx * 3),
    depths: depths.slice(0, idx),
    seeds: seeds.slice(0, idx),
    count: idx,
    cardWidth: 2.0,
    cardHeight: 2.0,
  };
}

function PhotoReliefStage({
  relief,
  cardTexture,
  progress,
  reducedMotion,
  pointScale,
}: {
  relief: ReliefData;
  cardTexture: THREE.Texture | null;
  progress: number;
  reducedMotion: boolean;
  pointScale: number;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const scanLineRef = useRef<THREE.Mesh>(null);
  const pointsShaderRef = useRef<THREE.ShaderMaterial>(null);
  const cardShaderRef = useRef<THREE.ShaderMaterial>(null);

  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(relief.positions, 3));
    geo.setAttribute("aColor", new THREE.BufferAttribute(relief.colors, 3));
    geo.setAttribute("aDepth", new THREE.BufferAttribute(relief.depths, 1));
    geo.setAttribute("aSeed", new THREE.BufferAttribute(relief.seeds, 1));
    return geo;
  }, [relief]);

  useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  const pointUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uPointScale: { value: pointScale },
      uScanY: { value: relief.cardHeight / 2 },
      uCardHeight: { value: relief.cardHeight },
      uReduced: { value: reducedMotion ? 1 : 0 },
    }),
    [pointScale, relief.cardHeight, reducedMotion]
  );

  const cardUniforms = useMemo(
    () => ({
      uTex: { value: cardTexture },
      uHasTex: { value: cardTexture ? 1 : 0 },
      uScanY: { value: relief.cardHeight / 2 },
      uProgress: { value: 0 },
    }),
    [cardTexture, relief.cardHeight]
  );

  useFrame((state) => {
    const t = state.clock.getElapsedTime();
    const halfH = relief.cardHeight / 2;

    // 0 -> 20% progress drives the top -> bottom horizontal scan sweep
    const scanT = THREE.MathUtils.clamp(progress / 0.22, 0, 1);
    const scanY = THREE.MathUtils.lerp(halfH + 0.08, -halfH - 0.08, scanT);

    if (pointsShaderRef.current) {
      const u = pointsShaderRef.current.uniforms;
      u.uTime.value = reducedMotion ? 0 : t;
      u.uProgress.value = progress;
      u.uPointScale.value = pointScale;
      u.uScanY.value = scanY;
      u.uCardHeight.value = relief.cardHeight;
      u.uReduced.value = reducedMotion ? 1 : 0;
    }

    if (cardShaderRef.current) {
      const u = cardShaderRef.current.uniforms;
      u.uTex.value = cardTexture;
      u.uHasTex.value = cardTexture ? 1 : 0;
      u.uScanY.value = scanY;
      u.uProgress.value = progress;
    }

    if (scanLineRef.current) {
      scanLineRef.current.position.y = scanY;
      const lineVisible = progress < 0.28;
      scanLineRef.current.visible = lineVisible;
      const mat = scanLineRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = lineVisible
        ? (1 - THREE.MathUtils.smoothstep(progress, 0.2, 0.28)) * 0.92
        : 0;
    }

    if (groupRef.current) {
      if (reducedMotion) {
        groupRef.current.rotation.y = 0.24;
        groupRef.current.rotation.x = 0.06;
      } else {
        // Starts slightly tilted as a card, then gently orbits ±25° (~0.436 rad)
        const maxAngle = (25 * Math.PI) / 180;
        const orbitMix = THREE.MathUtils.smoothstep(progress, 0.12, 0.35);
        const startTilt = -0.22;
        const osc = Math.sin(t * 0.72) * maxAngle;
        groupRef.current.rotation.y = THREE.MathUtils.lerp(
          startTilt,
          osc,
          orbitMix
        );
        groupRef.current.rotation.x = 0.08;
      }
    }
  });

  return (
    <group ref={groupRef}>
      <ambientLight intensity={0.65} />
      <directionalLight position={[3, 4, 5]} intensity={1.2} color="#ffffff" />

      {/* Input photo card */}
      <mesh position={[0, 0, -0.01]}>
        <planeGeometry args={[relief.cardWidth, relief.cardHeight]} />
        <shaderMaterial
          ref={cardShaderRef}
          vertexShader={CARD_VERT}
          fragmentShader={CARD_FRAG}
          uniforms={cardUniforms}
          transparent
          depthWrite={false}
        />
      </mesh>

      {/* Thin glowing horizontal scan line */}
      <mesh ref={scanLineRef} position={[0, relief.cardHeight / 2, 0.03]}>
        <planeGeometry args={[relief.cardWidth * 1.06, 0.024]} />
        <meshBasicMaterial
          color="#93c5fd"
          transparent
          opacity={0.9}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>

      {/* Single THREE.Points relief cloud (max ~25k points) */}
      <points geometry={geometry}>
        <shaderMaterial
          ref={pointsShaderRef}
          vertexShader={RELIEF_VERT}
          fragmentShader={RELIEF_FRAG}
          uniforms={pointUniforms}
          transparent
          depthWrite={false}
        />
      </points>
    </group>
  );
}

export function ParticleAssemblyScene({
  imageUrl,
  progress,
}: {
  imageUrl: string | null;
  progress: number; // 0..1
}) {
  const reducedMotion = useReducedMotion();
  const { tier } = useDeviceTier();
  const gridSize = tier === "lite" ? 120 : 160;

  const fallbackRelief = useMemo(
    () => createFallbackRelief(gridSize),
    [gridSize]
  );

  const [sampled, setSampled] = useState<{
    url: string;
    gridSize: number;
    relief: ReliefData;
    texture: THREE.Texture;
  } | null>(null);

  useEffect(() => {
    if (!imageUrl) return;

    let cancelled = false;
    let createdTex: THREE.Texture | null = null;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (cancelled) return;

      const aspect = img.width / Math.max(img.height, 1);
      const cardHeight = aspect >= 1 ? 2.1 / aspect : 2.1;
      const cardWidth = cardHeight * aspect;

      const canvas = document.createElement("canvas");
      canvas.width = gridSize;
      canvas.height = gridSize;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      ctx.drawImage(img, 0, 0, gridSize, gridSize);
      const data = ctx.getImageData(0, 0, gridSize, gridSize).data;

      // Sample 4 corners to identify background color for foreground isolation
      const cornerIndices = [
        0,
        (gridSize - 1) * 4,
        (gridSize - 1) * gridSize * 4,
        (gridSize * gridSize - 1) * 4,
      ];
      let bgR = 0;
      let bgG = 0;
      let bgB = 0;
      let opaqueCorners = 0;
      for (const ci of cornerIndices) {
        if (data[ci + 3] > 26) {
          bgR += data[ci] / 255;
          bgG += data[ci + 1] / 255;
          bgB += data[ci + 2] / 255;
          opaqueCorners++;
        }
      }
      const hasCornerBg = opaqueCorners >= 2;
      if (opaqueCorners > 0) {
        bgR /= opaqueCorners;
        bgG /= opaqueCorners;
        bgB /= opaqueCorners;
      }

      const maxCap = Math.min(MAX_POINTS, gridSize * gridSize);
      const tempPos = new Float32Array(maxCap * 3);
      const tempCol = new Float32Array(maxCap * 3);
      const tempDepth = new Float32Array(maxCap);
      const tempSeed = new Float32Array(maxCap);

      let count = 0;
      for (let y = 0; y < gridSize && count < maxCap; y++) {
        for (let x = 0; x < gridSize && count < maxCap; x++) {
          const i = y * gridSize + x;
          const idx4 = i * 4;
          const a = data[idx4 + 3] / 255;
          if (a < 0.1) continue;

          const r = data[idx4] / 255;
          const g = data[idx4 + 1] / 255;
          const b = data[idx4 + 2] / 255;

          if (hasCornerBg) {
            const distCorner = Math.hypot(r - bgR, g - bgG, b - bgB);
            if (distCorner < 0.11) continue;
          }

          const u = x / (gridSize - 1) - 0.5;
          const v = 0.5 - y / (gridSize - 1);
          const luma = r * 0.299 + g * 0.587 + b * 0.114;
          const seed = (i * 0.6180339887) % 1;

          tempPos[count * 3] = u * cardWidth;
          tempPos[count * 3 + 1] = v * cardHeight;
          tempPos[count * 3 + 2] = 0;

          tempCol[count * 3] = r;
          tempCol[count * 3 + 1] = g;
          tempCol[count * 3 + 2] = b;

          // Luminance + small deterministic noise pushes subject forward into relief
          tempDepth[count] = luma * 0.72 + (seed - 0.5) * 0.08 + 0.06;
          tempSeed[count] = seed;
          count++;
        }
      }

      // If strict corner filter stripped almost everything, fall back to alpha-only sampling
      if (count < 200) {
        count = 0;
        for (let y = 0; y < gridSize && count < maxCap; y++) {
          for (let x = 0; x < gridSize && count < maxCap; x++) {
            const i = y * gridSize + x;
            const idx4 = i * 4;
            if (data[idx4 + 3] / 255 < 0.1) continue;

            const r = data[idx4] / 255;
            const g = data[idx4 + 1] / 255;
            const b = data[idx4 + 2] / 255;
            const u = x / (gridSize - 1) - 0.5;
            const v = 0.5 - y / (gridSize - 1);
            const luma = r * 0.299 + g * 0.587 + b * 0.114;
            const seed = (i * 0.6180339887) % 1;

            tempPos[count * 3] = u * cardWidth;
            tempPos[count * 3 + 1] = v * cardHeight;
            tempPos[count * 3 + 2] = 0;
            tempCol[count * 3] = r;
            tempCol[count * 3 + 1] = g;
            tempCol[count * 3 + 2] = b;
            tempDepth[count] = luma * 0.72 + (seed - 0.5) * 0.08 + 0.06;
            tempSeed[count] = seed;
            count++;
          }
        }
      }

      const tex = new THREE.Texture(img);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      createdTex = tex;

      setSampled({
        url: imageUrl,
        gridSize,
        texture: tex,
        relief: {
          positions: tempPos.slice(0, count * 3),
          colors: tempCol.slice(0, count * 3),
          depths: tempDepth.slice(0, count),
          seeds: tempSeed.slice(0, count),
          count,
          cardWidth,
          cardHeight,
        },
      });
    };
    img.src = imageUrl;

    return () => {
      cancelled = true;
      createdTex?.dispose();
    };
  }, [imageUrl, gridSize]);

  const active =
    imageUrl && sampled?.url === imageUrl && sampled.gridSize === gridSize
      ? sampled
      : null;

  const relief = active ? active.relief : fallbackRelief;
  const cardTexture = active ? active.texture : null;

  return (
    <Canvas
      dpr={tier === "lite" ? 1 : [1, 1.75]}
      camera={{ position: [0, 0.9, 3.3], fov: 42 }}
      gl={{ antialias: true, powerPreference: "high-performance" }}
    >
      <color attach="background" args={["#080a10"]} />
      <PhotoReliefStage
        relief={relief}
        cardTexture={cardTexture}
        progress={progress}
        reducedMotion={reducedMotion}
        pointScale={tier === "lite" ? 10 : 12}
      />
    </Canvas>
  );
}
