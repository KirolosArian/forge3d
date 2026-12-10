"use client";

import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { useAppShell } from "./AppShellContext";
import { useMotionTier } from "@/lib/motion-tier";

export default function CosmicCanvas() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const tier = useMotionTier();
  const { isGeneratingGlobal, generationProgressGlobal, isWarping } =
    useAppShell();

  const stateRef = useRef({
    generating: isGeneratingGlobal,
    progress: generationProgressGlobal,
    warping: isWarping,
    tier,
  });

  useEffect(() => {
    stateRef.current = {
      generating: isGeneratingGlobal,
      progress: generationProgressGlobal,
      warping: isWarping,
      tier,
    };
  }, [isGeneratingGlobal, generationProgressGlobal, isWarping, tier]);

  useEffect(() => {
    if (tier === "reduced") return;
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: tier === "full",
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      return;
    }

    const width = window.innerWidth;
    const height = window.innerHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, tier === "full" ? 1.75 : 1.2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;

    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x020307, 0.032);

    const camera = new THREE.PerspectiveCamera(58, width / Math.max(1, height), 0.1, 160);
    camera.position.set(0, 0, 14);

    // Optional HDR Bloom Post-Processing on Desktop ("full")
    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    if (tier === "full") {
      composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      bloomPass = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        0.58,
        0.55,
        0.45
      );
      composer.addPass(bloomPass);
      composer.addPass(new OutputPass());
    }

    // 1. Custom GLSL Living Horizon Backdrop Shader
    const horizonUniforms = {
      uTime: { value: 0 },
      uMouse: { value: new THREE.Vector2(0.5, 0.5) },
      uScroll: { value: 0 },
      uSurge: { value: 0 },
    };

    const horizonPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(72, 46, 1, 1),
      new THREE.ShaderMaterial({
        uniforms: horizonUniforms,
        transparent: true,
        depthWrite: false,
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform vec2 uMouse;
          uniform float uScroll;
          uniform float uSurge;
          varying vec2 vUv;

          float wave(vec2 p, float t) {
            return sin(p.x * 3.2 + t) * cos(p.y * 2.6 - t * 0.7) * 0.5 +
                   sin((p.x + p.y) * 5.0 - t * 1.3) * 0.25;
          }

          void main() {
            vec2 uv = vUv;
            vec2 m = uMouse;
            float distM = length((uv - m) * vec2(1.6, 1.0));

            float n = wave(uv * 2.4 + vec2(0.0, uScroll * 1.8), uTime * 0.45);
            float ribbon = smoothstep(0.32, 0.0, abs(uv.y - 0.52 + n * 0.14));
            float ribbon2 = smoothstep(0.28, 0.0, abs(uv.y - 0.44 - n * 0.12));

            vec3 obsidian = vec3(0.008, 0.012, 0.028);
            vec3 amber = vec3(0.96, 0.72, 0.38);
            vec3 cryo = vec3(0.40, 0.91, 0.98);

            vec3 col = obsidian;
            col += amber * ribbon * (0.14 + uSurge * 0.22);
            col += cryo * ribbon2 * (0.11 + uSurge * 0.24);
            col += mix(amber, cryo, 0.5) * smoothstep(0.45, 0.0, distM) * 0.16;

            float vignette = smoothstep(0.95, 0.15, length(uv - 0.5));
            gl_FragColor = vec4(col * vignette, 0.92);
          }
        `,
      })
    );
    horizonPlane.position.z = -28;
    scene.add(horizonPlane);

    // 2. 3D Quantum Tunnel Lattice Rings (fly past camera as user scrolls / warps)
    const ringCount = tier === "full" ? 16 : 9;
    const ringsGroup = new THREE.Group();
    const ringGeos: THREE.TorusGeometry[] = [];
    const ringMats: THREE.MeshBasicMaterial[] = [];

    for (let i = 0; i < ringCount; i++) {
      const geo = new THREE.TorusGeometry(4.4 + (i % 3) * 0.85, 0.016, 8, 64);
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xf5b963 : 0x67e8f9,
        transparent: true,
        opacity: 0.16,
      });
      ringGeos.push(geo);
      ringMats.push(mat);

      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.z = -i * 5.2;
      mesh.rotation.z = i * 0.45;
      ringsGroup.add(mesh);
    }
    scene.add(ringsGroup);

    // 3. 3D Volumetric Starfield Shader Particles flying in Z-depth
    const starCount = tier === "full" ? 2200 : 750;
    const positions = new Float32Array(starCount * 3);
    const colors = new Float32Array(starCount * 3);
    const seeds = new Float32Array(starCount);

    for (let i = 0; i < starCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 2.6 + Math.pow(Math.random(), 0.7) * 20;
      positions[i * 3] = Math.cos(angle) * radius;
      positions[i * 3 + 1] = Math.sin(angle) * radius * 0.72;
      positions[i * 3 + 2] = -Math.random() * 85 + 12;
      seeds[i] = Math.random();

      const cChoice = i % 5;
      if (cChoice === 0) {
        colors[i * 3] = 0.96;
        colors[i * 3 + 1] = 0.72;
        colors[i * 3 + 2] = 0.39;
      } else if (cChoice === 1) {
        colors[i * 3] = 0.4;
        colors[i * 3 + 1] = 0.91;
        colors[i * 3 + 2] = 0.98;
      } else {
        colors[i * 3] = 0.88;
        colors[i * 3 + 1] = 0.92;
        colors[i * 3 + 2] = 1.0;
      }
    }

    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    starGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    starGeo.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));

    const starUniforms = {
      uTime: { value: 0 },
      uTravel: { value: 0 },
      uSize: { value: renderer.getPixelRatio() * (tier === "full" ? 18 : 14) },
      uSurge: { value: 0 },
    };

    const starMat = new THREE.ShaderMaterial({
      uniforms: starUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute vec3 color;
        attribute float aSeed;
        uniform float uTime;
        uniform float uTravel;
        uniform float uSize;
        uniform float uSurge;
        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          vColor = color;
          vec3 p = position;
          // Continuous forward Z travel + scroll/warp offset
          float zRange = 95.0;
          float zMod = mod(p.z + uTravel + uTime * (1.2 + uSurge * 6.5) + 75.0, zRange) - 75.0;
          p.z = zMod;
          p.x += sin(uTime * 0.45 + aSeed * 6.28) * 0.25;
          p.y += cos(uTime * 0.38 + aSeed * 6.28) * 0.22;

          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float distFade = smoothstep(-72.0, -12.0, zMod) * (1.0 - smoothstep(4.0, 14.0, zMod));
          vAlpha = distFade * (0.45 + 0.35 * sin(uTime * 2.0 + aSeed * 10.0) + uSurge * 0.3);
          gl_PointSize = clamp(uSize / max(1.0, -mv.z), 1.0, 7.5);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - vec2(0.5));
          if (d > 0.5) discard;
          gl_FragColor = vec4(vColor, smoothstep(0.5, 0.04, d) * vAlpha);
        }
      `,
    });

    const stars = new THREE.Points(starGeo, starMat);
    scene.add(stars);

    // Track pointer & scroll smoothly
    const targetMouse = { x: 0.5, y: 0.5 };
    const smoothMouse = { x: 0.5, y: 0.5 };
    let targetScroll = 0;
    let smoothScroll = 0;
    let warpAccum = 0;
    let surgeSmooth = 0;

    const onPointer = (e: PointerEvent) => {
      targetMouse.x = e.clientX / Math.max(1, window.innerWidth);
      targetMouse.y = 1 - e.clientY / Math.max(1, window.innerHeight);
    };

    const onScroll = () => {
      const doc = document.documentElement;
      const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
      targetScroll = window.scrollY / maxScroll;
    };

    const onResize = () => {
      const w = window.innerWidth;
      const h = Math.max(1, window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      composer?.setSize(w, h);
      bloomPass?.setSize(w, h);
    };

    window.addEventListener("pointermove", onPointer, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);
    onScroll();

    const clock = new THREE.Clock();
    let rafId = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, clock.getDelta());
      const elapsed = clock.elapsedTime;
      const st = stateRef.current;

      smoothMouse.x += (targetMouse.x - smoothMouse.x) * 0.06;
      smoothMouse.y += (targetMouse.y - smoothMouse.y) * 0.06;
      smoothScroll += (targetScroll - smoothScroll) * 0.08;

      const targetSurge = st.generating ? 1.0 : st.warping ? 0.85 : 0.0;
      surgeSmooth += (targetSurge - surgeSmooth) * 0.09;

      if (st.warping) warpAccum += dt * 42;
      if (st.generating) warpAccum += dt * 14;

      horizonUniforms.uTime.value = elapsed;
      horizonUniforms.uMouse.value.set(smoothMouse.x, smoothMouse.y);
      horizonUniforms.uScroll.value = smoothScroll;
      horizonUniforms.uSurge.value = surgeSmooth;

      starUniforms.uTime.value = elapsed;
      starUniforms.uTravel.value = smoothScroll * 38 + warpAccum;
      starUniforms.uSurge.value = surgeSmooth;

      // Camera parallax + forward dive on scroll
      camera.position.x = (smoothMouse.x - 0.5) * 1.45;
      camera.position.y = (smoothMouse.y - 0.5) * 0.95;
      camera.position.z = 14 - smoothScroll * 4.5 - surgeSmooth * 1.6;
      camera.lookAt(0, 0, -14);

      // Rotate and loop tunnel rings
      const span = ringCount * 5.2;
      ringsGroup.children.forEach((child, idx) => {
        const baseZ = -idx * 5.2;
        const zTravel = (baseZ + smoothScroll * 38 + warpAccum + elapsed * 1.4) % span;
        child.position.z = zTravel > 10 ? zTravel - span : zTravel;
        child.rotation.z = elapsed * (0.08 + idx * 0.01) * (idx % 2 === 0 ? 1 : -1);
        const mat = (child as THREE.Mesh).material as THREE.MeshBasicMaterial;
        mat.opacity = 0.09 + surgeSmooth * 0.16;
      });

      if (bloomPass) {
        bloomPass.strength = 0.54 + surgeSmooth * 0.55;
      }

      if (composer) {
        composer.render();
      } else {
        renderer.render(scene, camera);
      }
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      composer?.dispose();
      renderer.dispose();
      horizonPlane.geometry.dispose();
      (horizonPlane.material as THREE.Material).dispose();
      ringGeos.forEach((g) => g.dispose());
      ringMats.forEach((m) => m.dispose());
      starGeo.dispose();
      starMat.dispose();
      container.innerHTML = "";
    };
  }, [tier]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      style={{
        background:
          "radial-gradient(ellipse 80% 60% at 50% 0%, rgba(245,185,99,0.08), transparent 65%), #020307",
      }}
    />
  );
}
