"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { Canvas, useFrame, type ThreeEvent } from "@react-three/fiber";
import type { ShowcaseItem } from "@/lib/showcase";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { useDeviceTier } from "@/hooks/useDeviceTier";

const FRAMES_PER_STRIP = 12;
const FRAME_PX_W = 256;
const STRIP_PX_H = 256;

const CATEGORY_HEX: Record<string, [string, string]> = {
  Food: ["#fb923c", "#c2410c"],
  Objects: ["#60a5fa", "#312e81"],
  Fashion: ["#f472b6", "#6b21a8"],
  Home: ["#34d399", "#115e59"],
  Sports: ["#38bdf8", "#1e3a8a"],
  Nature: ["#4ade80", "#14532d"],
  Vehicles: ["#f87171", "#881337"],
};

const CATEGORY_RGB: Record<
  string,
  [[number, number, number], [number, number, number]]
> = {
  Food: [
    [0.98, 0.56, 0.24],
    [0.76, 0.25, 0.05],
  ],
  Objects: [
    [0.38, 0.65, 0.98],
    [0.19, 0.18, 0.51],
  ],
  Fashion: [
    [0.96, 0.45, 0.71],
    [0.42, 0.13, 0.66],
  ],
  Home: [
    [0.2, 0.83, 0.6],
    [0.07, 0.37, 0.35],
  ],
  Sports: [
    [0.22, 0.74, 0.97],
    [0.12, 0.23, 0.54],
  ],
  Nature: [
    [0.29, 0.87, 0.5],
    [0.08, 0.33, 0.18],
  ],
  Vehicles: [
    [0.97, 0.44, 0.44],
    [0.53, 0.07, 0.22],
  ],
};

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/**
 * Draws the classic solid BLACK movie filmstrip texture:
 * - Solid black celluloid base
 * - Bright white rounded-rectangle sprocket holes along top & bottom edges
 * - Side-by-side frames on vivid category studio gradients separated by thin black lines
 */
function buildFilmstripTexture(
  items: ShowcaseItem[],
  maxAnisotropy: number
): { tex: THREE.CanvasTexture; modelTextures: Map<string, THREE.Texture> } {
  const count = items.length;
  const width = count * FRAME_PX_W;
  const height = STRIP_PX_H;
  const modelTextures = new Map<string, THREE.Texture>();

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = maxAnisotropy;

  const paintBase = () => {
    if (!ctx) return;
    ctx.fillStyle = "#08080a";
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = "rgba(255,255,255,0.03)";
    ctx.fillRect(0, 0, width, 3);
    ctx.fillRect(0, height - 3, width, 3);

    const holesCount = count * 4;
    const holeStep = width / holesCount;
    const holeW = 28;
    const holeH = 20;

    for (let h = 0; h < holesCount; h++) {
      const hx = h * holeStep + (holeStep - holeW) / 2;
      ctx.fillStyle = "#f4f6fb";
      roundRectPath(ctx, hx, 8, holeW, holeH, 5);
      ctx.fill();
      roundRectPath(ctx, hx, height - 8 - holeH, holeW, holeH, 5);
      ctx.fill();
    }
  };

  const paintFrameBg = (i: number, item: ShowcaseItem) => {
    if (!ctx) return;
    const padX = 9;
    const fx = i * FRAME_PX_W + padX;
    const fy = 36;
    const fw = FRAME_PX_W - padX * 2;
    const fh = height - 72;

    const [colA, colB] = CATEGORY_HEX[item.category] || ["#818cf8", "#312e81"];
    const grad = ctx.createLinearGradient(fx, fy, fx + fw, fy + fh);
    grad.addColorStop(0, colA);
    grad.addColorStop(1, colB);
    ctx.fillStyle = grad;
    roundRectPath(ctx, fx, fy, fw, fh, 6);
    ctx.fill();

    const rad = ctx.createRadialGradient(
      fx + fw * 0.5,
      fy + fh * 0.42,
      8,
      fx + fw * 0.5,
      fy + fh * 0.45,
      fw * 0.65
    );
    rad.addColorStop(0, "rgba(255,255,255,0.34)");
    rad.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = rad;
    roundRectPath(ctx, fx, fy, fw, fh, 6);
    ctx.fill();
  };

  paintBase();
  items.forEach((item, i) => paintFrameBg(i, item));
  tex.needsUpdate = true;

  items.forEach((item, i) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (ctx) {
        paintFrameBg(i, item);
        const padX = 9;
        const fx = i * FRAME_PX_W + padX + 14;
        const fy = 36 + 10;
        const fw = FRAME_PX_W - padX * 2 - 28;
        const fh = height - 72 - 20;

        const scale = Math.min(fw / img.width, fh / img.height);
        const dw = img.width * scale;
        const dh = img.height * scale;
        const dx = fx + (fw - dw) / 2;
        const dy = fy + (fh - dh) / 2;

        ctx.save();
        ctx.shadowColor = "rgba(0,0,0,0.45)";
        ctx.shadowBlur = 14;
        ctx.shadowOffsetY = 8;
        ctx.drawImage(img, dx, dy, dw, dh);
        ctx.restore();
        tex.needsUpdate = true;
      }

      const indTex = new THREE.Texture(img);
      indTex.colorSpace = THREE.SRGBColorSpace;
      indTex.needsUpdate = true;
      modelTextures.set(item.image, indTex);
    };
    img.src = item.image;
  });

  return { tex, modelTextures };
}

/**
 * Builds a real 3D flexible ribbon BufferGeometry with constant width and real thickness
 * along a smooth 3D CatmullRomCurve3 S-curve with gentle curl and twist.
 */
function buildThickSCurveRibbonGeometry(
  controlPoints: THREE.Vector3[],
  width: number,
  thickness: number,
  segments: number,
  twistFn: (t: number) => number,
  uTiles: number
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(controlPoints, false, "catmullrom", 0.5);
  const halfW = width / 2;
  const halfT = thickness / 2;

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const frames: Array<{
    pos: THREE.Vector3;
    right: THREE.Vector3;
    up: THREE.Vector3;
    normal: THREE.Vector3;
  }> = [];

  let prevTangent = curve.getTangentAt(0).normalize();
  let upVec = new THREE.Vector3(0, 1, 0);
  if (Math.abs(prevTangent.dot(upVec)) > 0.92) {
    upVec = new THREE.Vector3(0, 0, 1);
  }
  const binormal = new THREE.Vector3().crossVectors(prevTangent, upVec).normalize();

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const pos = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t).normalize();

    const rotAxis = new THREE.Vector3().crossVectors(prevTangent, tangent);
    if (rotAxis.lengthSq() > 1e-8) {
      rotAxis.normalize();
      const angle = Math.acos(
        THREE.MathUtils.clamp(prevTangent.dot(tangent), -1, 1)
      );
      binormal.applyAxisAngle(rotAxis, angle).normalize();
    }
    prevTangent = tangent.clone();

    const normal = new THREE.Vector3()
      .crossVectors(binormal, tangent)
      .normalize();

    const twistAngle = twistFn(t);
    const twistedUp = normal
      .clone()
      .multiplyScalar(Math.cos(twistAngle))
      .add(binormal.clone().multiplyScalar(Math.sin(twistAngle)))
      .normalize();
    const twistedNormal = new THREE.Vector3()
      .crossVectors(tangent, twistedUp)
      .normalize();

    frames.push({
      pos,
      right: tangent,
      up: twistedUp,
      normal: twistedNormal,
    });
  }

  const pushFaceStrip = (
    getCorners: (f: (typeof frames)[number]) => [THREE.Vector3, THREE.Vector3],
    getNormal: (f: (typeof frames)[number]) => THREE.Vector3,
    vMin: number,
    vMax: number,
    flipWinding: boolean
  ) => {
    const baseVertex = positions.length / 3;
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const f = frames[i];
      const [pTop, pBot] = getCorners(f);
      const n = getNormal(f);

      positions.push(pTop.x, pTop.y, pTop.z);
      positions.push(pBot.x, pBot.y, pBot.z);
      normals.push(n.x, n.y, n.z, n.x, n.y, n.z);

      const u = t * uTiles;
      uvs.push(u, vMax, u, vMin);
    }

    for (let i = 0; i < segments; i++) {
      const a = baseVertex + i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      if (!flipWinding) {
        indices.push(a, b, c, b, d, c);
      } else {
        indices.push(a, c, b, b, c, d);
      }
    }
  };

  pushFaceStrip(
    (f) => [
      f.pos
        .clone()
        .addScaledVector(f.up, halfW)
        .addScaledVector(f.normal, halfT),
      f.pos
        .clone()
        .addScaledVector(f.up, -halfW)
        .addScaledVector(f.normal, halfT),
    ],
    (f) => f.normal.clone(),
    0,
    1,
    false
  );

  pushFaceStrip(
    (f) => [
      f.pos
        .clone()
        .addScaledVector(f.up, halfW)
        .addScaledVector(f.normal, -halfT),
      f.pos
        .clone()
        .addScaledVector(f.up, -halfW)
        .addScaledVector(f.normal, -halfT),
    ],
    (f) => f.normal.clone().negate(),
    0,
    1,
    true
  );

  pushFaceStrip(
    (f) => [
      f.pos
        .clone()
        .addScaledVector(f.up, halfW)
        .addScaledVector(f.normal, -halfT),
      f.pos
        .clone()
        .addScaledVector(f.up, halfW)
        .addScaledVector(f.normal, halfT),
    ],
    (f) => f.up.clone(),
    0.005,
    0.012,
    false
  );

  pushFaceStrip(
    (f) => [
      f.pos
        .clone()
        .addScaledVector(f.up, -halfW)
        .addScaledVector(f.normal, halfT),
      f.pos
        .clone()
        .addScaledVector(f.up, -halfW)
        .addScaledVector(f.normal, -halfT),
    ],
    (f) => f.up.clone().negate(),
    0.005,
    0.012,
    false
  );

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

const RIBBON_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uSwayAmp;
  uniform float uSeed;
  uniform float uReduced;

  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vPosView;
  varying float vWorldZ;

  void main() {
    vUv = uv;

    // Gentle organic unspooling sway along the curve — frames NEVER lift or detach on hover
    float sway = sin(position.x * 0.45 + uTime * 0.85 * (1.0 - uReduced) + uSeed) * uSwayAmp;
    vec3 displaced = position + vec3(0.0, sway, sway * 0.45);

    vec4 worldPosition = modelMatrix * vec4(displaced, 1.0);
    vec4 mvPos = viewMatrix * worldPosition;
    vNormalView = normalize(normalMatrix * normal);
    vPosView = mvPos.xyz;
    vWorldZ = worldPosition.z;
    gl_Position = projectionMatrix * mvPos;
  }
`;

const RIBBON_FRAG = /* glsl */ `
  precision highp float;

  uniform sampler2D uMap;
  uniform sampler2D uHoveredModelTex;
  uniform float uHasHoveredTex;
  uniform float uHoveredImgAspect;
  uniform vec3 uHoveredCatA;
  uniform vec3 uHoveredCatB;

  uniform float uScroll;
  uniform float uFrameCount;
  uniform float uHoveredSlot;
  uniform float uHoverStrength;
  uniform float uClickedSlot;
  uniform float uAnyClicked;
  uniform float uDepthDim;

  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vPosView;
  varying float vWorldZ;

  void main() {
    float u = fract(vUv.x + uScroll);
    vec4 texCol = texture2D(uMap, vec2(u, vUv.y));

    float slotFloat = u * uFrameCount;
    float slot = floor(slotFloat);
    float localU = fract(slotFloat);

    float hasAnyHover = step(0.0, uHoveredSlot) * uHoverStrength;
    float isHoveredSlot = (1.0 - step(0.5, abs(slot - uHoveredSlot))) * step(0.0, uHoveredSlot);
    float isClickedSlot = (1.0 - step(0.5, abs(slot - uClickedSlot))) * step(0.0, uClickedSlot);

    // Frame aperture boundaries matching buildFilmstripTexture (padX = 9/256 ≈ 0.035, y = 36/256 ≈ 0.141)
    float inFrameX = step(0.036, localU) * step(localU, 0.964);
    float inFrameY = step(0.141, vUv.y) * step(vUv.y, 0.859);
    float inFrame = inFrameX * inFrameY;
    float inSprocketZone = 1.0 - step(0.135, vUv.y) * step(vUv.y, 0.865);

    vec3 col = texCol.rgb;

    // Inside hovered frame window: render zoomed (1.08x) & slightly rotated model clipped cleanly inside borders,
    // lit from behind like a warm projector focusing through the film frame
    if (isHoveredSlot > 0.5 && uHoverStrength > 0.01 && inFrame > 0.5 && uHasHoveredTex > 0.5) {
      vec2 fUv = vec2((localU - 0.036) / 0.928, (vUv.y - 0.141) / 0.718);

      // Rich backlit studio gradient
      float gMix = clamp(fUv.x * 0.45 + (1.0 - fUv.y) * 0.55, 0.0, 1.0);
      vec3 bg = mix(uHoveredCatA, uHoveredCatB, gMix);
      float backlightSpot = exp(-length(fUv - vec2(0.5, 0.46)) * 2.1);
      bg += vec3(0.42, 0.36, 0.28) * backlightSpot * (0.7 + uHoverStrength * 0.55);

      // Zoom 1.0 -> 1.08x and subtle rotation clipped strictly inside frame borders
      vec2 p = fUv - 0.5;
      float zoom = mix(1.0, 1.08, uHoverStrength);
      float ang = uHoverStrength * 0.065;
      float ca = cos(ang);
      float sa = sin(ang);
      vec2 rotP = vec2(p.x * ca - p.y * sa, p.x * sa + p.y * ca) / zoom;

      // Preserve model aspect inside 238x184 frame (aspect ~ 1.29)
      float frameAspect = 1.293;
      float rel = frameAspect / max(uHoveredImgAspect, 0.01);
      if (rel > 1.0) rotP.x *= rel;
      else rotP.y /= max(rel, 0.01);

      vec2 imgUv = rotP * 1.26 + 0.5;
      float insideImg = step(0.0, imgUv.x) * step(imgUv.x, 1.0) * step(0.0, imgUv.y) * step(imgUv.y, 1.0);
      vec4 mSample = texture2D(uHoveredModelTex, clamp(imgUv, 0.0, 1.0));

      vec3 innerCol = mix(bg, mSample.rgb, mSample.a * insideImg);
      // Warm projector backlight passes through -> richer, brighter colors
      innerCol = mix(col, innerCol * (1.0 + uHoverStrength * 0.26) + vec3(0.06, 0.04, 0.015) * uHoverStrength, uHoverStrength);
      col = innerCol;
    }

    // Thin soft warm glow along the hovered frame's inner border lines
    if (isHoveredSlot > 0.5 && uHoverStrength > 0.01) {
      float dxEdge = min(abs(localU - 0.036), abs(localU - 0.964));
      float dyEdge = min(abs(vUv.y - 0.141), abs(vUv.y - 0.859));
      float nearX = exp(-dxEdge * 95.0) * step(0.132, vUv.y) * step(vUv.y, 0.868);
      float nearY = exp(-dyEdge * 75.0) * step(0.028, localU) * step(localU, 0.972);
      float borderGlow = clamp(max(nearX, nearY), 0.0, 1.0) * uHoverStrength;
      col += vec3(1.0, 0.9, 0.72) * borderGlow * 0.55;

      // Sprocket holes right next to the hovered frame shine brighter from backlight
      if (inSprocketZone > 0.5) {
        float lum = dot(texCol.rgb, vec3(0.333));
        float holeBright = smoothstep(0.4, 0.85, lum);
        col += vec3(1.0, 0.94, 0.82) * holeBright * uHoverStrength * 0.48;
      }
    }

    // Glossy specular studio highlight on the black celluloid bends & twists
    vec3 viewDir = normalize(-vPosView);
    vec3 keyLight = normalize(vec3(-0.35, 0.6, 0.8));
    vec3 rimLight = normalize(vec3(0.55, -0.3, 0.65));
    vec3 H1 = normalize(keyLight + viewDir);
    vec3 H2 = normalize(rimLight + viewDir);
    float spec1 = pow(max(dot(vNormalView, H1), 0.0), 48.0);
    float spec2 = pow(max(dot(vNormalView, H2), 0.0), 28.0);
    float fresnel = pow(1.0 - max(dot(vNormalView, viewDir), 0.0), 3.0);

    col += vec3(0.95, 0.97, 1.0) * spec1 * 0.34;
    col += vec3(0.55, 0.72, 1.0) * spec2 * 0.14;
    col += vec3(0.85, 0.88, 1.0) * fresnel * 0.09;

    // Neighboring frames on the hovered strip dim softly
    float neighborDim = mix(1.0, 0.52, hasAnyHover * (1.0 - isHoveredSlot));

    // Depth of field: near curve sharp & bright, far curve softer/dimmer
    float dof = smoothstep(-5.2, 0.7, vWorldZ);
    col *= mix(0.48, 1.0, dof) * uDepthDim * neighborDim;

    // When a frame is clicked, all other frames dim down for cinema lights-down while clicked frame glows warmly
    if (uAnyClicked > 0.5) {
      if (isClickedSlot > 0.5) {
        col = col * 1.45 + vec3(0.28, 0.18, 0.07) * inFrame;
      } else {
        col *= 0.08;
      }
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;

interface RibbonConfig {
  id: number;
  items: ShowcaseItem[];
  controlPoints: THREE.Vector3[];
  width: number;
  thickness: number;
  uTiles: number;
  baseSpeed: number; // + = flows LEFT, - = flows RIGHT
  depthDim: number;
  seed: number;
  twistFn: (t: number) => number;
}

export interface ProjectorClickTarget {
  item: ShowcaseItem;
  ribbonId: number;
  slot: number;
  clientX: number;
  clientY: number;
}

function FilmRibbonMesh({
  config,
  segments,
  maxAnisotropy,
  reducedMotion,
  clickedTarget,
  dragRef,
  hoveredRibbonRef,
  onSelectModel,
}: {
  config: RibbonConfig;
  segments: number;
  maxAnisotropy: number;
  reducedMotion: boolean;
  clickedTarget: ProjectorClickTarget | null;
  dragRef: React.MutableRefObject<{
    activeRibbon: number | null;
    du: number;
    lastVel: number;
    dragDist: number;
  }>;
  hoveredRibbonRef: React.MutableRefObject<number | null>;
  onSelectModel: (target: ProjectorClickTarget) => void;
}) {
  const shaderRef = useRef<THREE.ShaderMaterial>(null);

  const geometry = useMemo(
    () =>
      buildThickSCurveRibbonGeometry(
        config.controlPoints,
        config.width,
        config.thickness,
        segments,
        config.twistFn,
        config.uTiles
      ),
    [config, segments]
  );

  const { tex: texture, modelTextures } = useMemo(
    () => buildFilmstripTexture(config.items, maxAnisotropy),
    [config.items, maxAnisotropy]
  );

  useEffect(() => {
    return () => {
      geometry.dispose();
      texture.dispose();
      modelTextures.forEach((t) => t.dispose());
      modelTextures.clear();
    };
  }, [geometry, texture, modelTextures]);

  const initialUniforms = useMemo(
    () => ({
      uMap: { value: texture },
      uHoveredModelTex: { value: null as THREE.Texture | null },
      uHasHoveredTex: { value: 0 },
      uHoveredImgAspect: { value: 1 },
      uHoveredCatA: { value: new THREE.Color(0.5, 0.55, 0.97) },
      uHoveredCatB: { value: new THREE.Color(0.19, 0.18, 0.51) },
      uTime: { value: 0 },
      uSwayAmp: { value: reducedMotion ? 0 : 0.036 },
      uSeed: { value: config.seed },
      uReduced: { value: reducedMotion ? 1 : 0 },
      uScroll: { value: 0 },
      uFrameCount: { value: config.items.length },
      uHoveredSlot: { value: -1 },
      uHoverStrength: { value: 0 },
      uClickedSlot: { value: -1 },
      uAnyClicked: { value: 0 },
      uDepthDim: { value: config.depthDim },
    }),
    [texture, config, reducedMotion]
  );

  const stateRef = useRef({
    scroll: 0,
    vel: config.baseSpeed,
    speedMult: 1,
    hoveredSlot: -1,
    lastValidSlot: -1,
    hoverStrength: 0,
  });

  const isFrozen = Boolean(clickedTarget);

  useFrame((state, delta) => {
    const s = stateRef.current;
    const drag = dragRef.current;
    const dt = Math.min(delta, 0.05);

    const isHovered = s.hoveredSlot >= 0;
    const targetMult = isFrozen || isHovered ? 0 : 1;
    const easeRate = isHovered ? 8.5 : 5.5;
    s.speedMult += (targetMult - s.speedMult) * (1 - Math.exp(-dt * easeRate));

    const targetHover = isHovered && !isFrozen ? 1 : 0;
    s.hoverStrength += (targetHover - s.hoverStrength) * (1 - Math.exp(-dt * 11));

    if (!isFrozen) {
      if (drag.activeRibbon === config.id) {
        s.scroll = (s.scroll + drag.du + 10) % 1;
        s.vel = drag.lastVel;
        drag.du = 0;
      } else if (!reducedMotion) {
        const targetVel = config.baseSpeed * s.speedMult;
        s.vel = s.vel * 0.9 + targetVel * 0.1;
        s.scroll = (s.scroll + s.vel * dt + 10) % 1;
      }
    }

    if (shaderRef.current) {
      const u = shaderRef.current.uniforms;
      if (!isFrozen) {
        u.uTime.value = state.clock.getElapsedTime();
      }
      u.uScroll.value = s.scroll;
      u.uHoveredSlot.value = s.hoverStrength > 0.01 ? s.lastValidSlot : -1;
      u.uHoverStrength.value = s.hoverStrength;
      u.uAnyClicked.value = clickedTarget ? 1.0 : 0.0;
      u.uClickedSlot.value =
        clickedTarget && clickedTarget.ribbonId === config.id
          ? clickedTarget.slot
          : -1;
      u.uReduced.value = reducedMotion ? 1 : 0;
      u.uSwayAmp.value = reducedMotion || isFrozen ? 0 : 0.036;
    }
  });

  const getSlotAtUV = (uvX: number) => {
    const u = (((uvX + stateRef.current.scroll) % 1) + 1) % 1;
    return Math.min(
      config.items.length - 1,
      Math.max(0, Math.floor(u * config.items.length))
    );
  };

  const applyHoverSlot = (slot: number) => {
    const s = stateRef.current;
    if (s.hoveredSlot === slot) return;
    s.hoveredSlot = slot;
    s.lastValidSlot = slot;

    const item = config.items[slot];
    if (!item || !shaderRef.current) return;

    const u = shaderRef.current.uniforms;
    const pair = CATEGORY_RGB[item.category] || [
      [0.5, 0.55, 0.97],
      [0.19, 0.18, 0.51],
    ];
    (u.uHoveredCatA.value as THREE.Color).setRGB(...pair[0]);
    (u.uHoveredCatB.value as THREE.Color).setRGB(...pair[1]);

    const tex = modelTextures.get(item.image);
    if (tex) {
      u.uHoveredModelTex.value = tex;
      u.uHasHoveredTex.value = 1;
      const img = tex.image as HTMLImageElement | undefined;
      if (img?.width && img?.height) {
        u.uHoveredImgAspect.value = img.width / img.height;
      }
    } else {
      u.uHasHoveredTex.value = 0;
    }
  };

  return (
    <mesh
      geometry={geometry}
      onPointerMove={(e: ThreeEvent<PointerEvent>) => {
        if (!e.uv || isFrozen) return;
        e.stopPropagation();
        hoveredRibbonRef.current = config.id;
        applyHoverSlot(getSlotAtUV(e.uv.x));
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        if (hoveredRibbonRef.current === config.id) {
          hoveredRibbonRef.current = null;
        }
        stateRef.current.hoveredSlot = -1;
        document.body.style.cursor = "";
      }}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        if (!e.uv || isFrozen || dragRef.current.dragDist > 7) return;
        e.stopPropagation();
        const slot = getSlotAtUV(e.uv.x);
        const item = config.items[slot];
        if (!item) return;
        document.body.style.cursor = "";
        onSelectModel({
          item,
          ribbonId: config.id,
          slot,
          clientX: e.nativeEvent.clientX,
          clientY: e.nativeEvent.clientY,
        });
      }}
    >
      <shaderMaterial
        ref={shaderRef}
        vertexShader={RIBBON_VERT}
        fragmentShader={RIBBON_FRAG}
        uniforms={initialUniforms}
      />
    </mesh>
  );
}

function MovieFilmstripScene({
  items,
  tier,
  reducedMotion,
  clickedTarget,
  dragRef,
  hoveredRibbonRef,
  onSelectModel,
}: {
  items: ShowcaseItem[];
  tier: "high" | "lite";
  reducedMotion: boolean;
  clickedTarget: ProjectorClickTarget | null;
  dragRef: React.MutableRefObject<{
    activeRibbon: number | null;
    du: number;
    lastVel: number;
    dragDist: number;
  }>;
  hoveredRibbonRef: React.MutableRefObject<number | null>;
  onSelectModel: (target: ProjectorClickTarget) => void;
}) {
  const ribbons: RibbonConfig[] = useMemo(() => {
    const slice0 = items.slice(0, FRAMES_PER_STRIP);
    const slice1 = items.slice(FRAMES_PER_STRIP, FRAMES_PER_STRIP * 2);
    const slice2 = items.slice(FRAMES_PER_STRIP * 2, FRAMES_PER_STRIP * 3);
    const list0 = slice0.length ? slice0 : items.slice(0, 12);
    const list1 = slice1.length ? slice1 : list0;
    const list2 = slice2.length ? slice2 : list0;

    const topRibbon: RibbonConfig = {
      id: 0,
      items: list0,
      controlPoints: [
        new THREE.Vector3(-8.8, 1.72, -1.65),
        new THREE.Vector3(-4.4, 1.38, -0.55),
        new THREE.Vector3(0.0, 1.62, -0.75),
        new THREE.Vector3(4.3, 1.28, -0.45),
        new THREE.Vector3(8.8, 1.68, -1.7),
      ],
      width: 1.06,
      thickness: 0.032,
      uTiles: 0.9,
      baseSpeed: 0.024,
      depthDim: 0.95,
      seed: 0.0,
      twistFn: (t) => -0.22 + Math.sin(t * Math.PI * 2.0) * 0.28,
    };

    const middleRibbon: RibbonConfig = {
      id: 1,
      items: list1,
      controlPoints: [
        new THREE.Vector3(-8.8, -0.18, -2.25),
        new THREE.Vector3(-4.2, 0.18, -1.25),
        new THREE.Vector3(0.2, -0.06, -1.55),
        new THREE.Vector3(4.4, -0.24, -1.15),
        new THREE.Vector3(8.8, 0.14, -2.3),
      ],
      width: 1.08,
      thickness: 0.032,
      uTiles: 0.92,
      baseSpeed: -0.031,
      depthDim: 0.82,
      seed: 2.1,
      twistFn: (t) => 0.18 + Math.cos(t * Math.PI * 1.9) * 0.26,
    };

    const bottomRibbon: RibbonConfig = {
      id: 2,
      items: list2,
      controlPoints: [
        new THREE.Vector3(-8.8, -1.72, -1.4),
        new THREE.Vector3(-4.3, -1.36, -0.35),
        new THREE.Vector3(0.1, -1.58, -0.45),
        new THREE.Vector3(4.3, -1.28, -0.25),
        new THREE.Vector3(8.8, -1.68, -1.45),
      ],
      width: 1.08,
      thickness: 0.034,
      uTiles: 0.88,
      baseSpeed: 0.02,
      depthDim: 1.0,
      seed: 4.3,
      twistFn: (t) => 0.24 + Math.sin(t * Math.PI * 2.1 + 1.0) * 0.3,
    };

    return [topRibbon, middleRibbon, bottomRibbon];
  }, [items]);

  const segments = tier === "lite" ? 88 : 150;
  const maxAnisotropy = tier === "lite" ? 2 : 8;

  return (
    <>
      {ribbons.map((cfg) => (
        <FilmRibbonMesh
          key={cfg.id}
          config={cfg}
          segments={segments}
          maxAnisotropy={maxAnisotropy}
          reducedMotion={reducedMotion}
          clickedTarget={clickedTarget}
          dragRef={dragRef}
          hoveredRibbonRef={hoveredRibbonRef}
          onSelectModel={onSelectModel}
        />
      ))}
    </>
  );
}

export function CinemaFilmReels3D({
  items,
  clickedTarget = null,
  onSelectModel,
}: {
  items: ShowcaseItem[];
  clickedTarget?: ProjectorClickTarget | null;
  onSelectModel: (target: ProjectorClickTarget) => void;
}) {
  const reducedMotion = useReducedMotion();
  const { tier } = useDeviceTier();

  const hoveredRibbonRef = useRef<number | null>(null);
  const dragRef = useRef<{
    activeRibbon: number | null;
    du: number;
    lastVel: number;
    dragDist: number;
    lastX: number;
  }>({
    activeRibbon: null,
    du: 0,
    lastVel: 0,
    dragDist: 0,
    lastX: 0,
  });

  useEffect(() => {
    const onWinMove = (e: PointerEvent) => {
      if (dragRef.current.activeRibbon === null) return;
      const dx = e.clientX - dragRef.current.lastX;
      dragRef.current.lastX = e.clientX;
      dragRef.current.dragDist += Math.abs(dx);

      const du = -dx * 0.0009;
      dragRef.current.du += du;
      dragRef.current.lastVel = du * 24;
    };

    const onWinUp = () => {
      dragRef.current.activeRibbon = null;
    };

    window.addEventListener("pointermove", onWinMove, { passive: true });
    window.addEventListener("pointerup", onWinUp);
    window.addEventListener("pointercancel", onWinUp);
    return () => {
      window.removeEventListener("pointermove", onWinMove);
      window.removeEventListener("pointerup", onWinUp);
      window.removeEventListener("pointercancel", onWinUp);
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (clickedTarget) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relY = (e.clientY - rect.top) / Math.max(rect.height, 1);
    const fallbackRibbon = relY < 0.34 ? 0 : relY < 0.67 ? 1 : 2;
    dragRef.current.activeRibbon =
      hoveredRibbonRef.current !== null
        ? hoveredRibbonRef.current
        : fallbackRibbon;
    dragRef.current.lastX = e.clientX;
    dragRef.current.dragDist = 0;
    dragRef.current.du = 0;
  };

  return (
    <div
      onPointerDown={handlePointerDown}
      className="absolute inset-0 cursor-grab active:cursor-grabbing"
    >
      <Canvas
        dpr={tier === "lite" ? 1 : [1, 1.75]}
        camera={{ position: [0, 0, 5.6], fov: 44 }}
        gl={{ alpha: true, antialias: true, powerPreference: "high-performance" }}
      >
        <MovieFilmstripScene
          items={items}
          tier={tier}
          reducedMotion={reducedMotion}
          clickedTarget={clickedTarget}
          dragRef={dragRef}
          hoveredRibbonRef={hoveredRibbonRef}
          onSelectModel={onSelectModel}
        />
      </Canvas>
    </div>
  );
}
