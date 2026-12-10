"use client";

import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OBJLoader } from "three/examples/jsm/loaders/OBJLoader.js";
import { STLLoader } from "three/examples/jsm/loaders/STLLoader.js";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { OBJExporter } from "three/examples/jsm/exporters/OBJExporter.js";
import { STLExporter } from "three/examples/jsm/exporters/STLExporter.js";
import type { OutputFormat } from "./types";

export interface LoadedModelResult {
  group: THREE.Group;
  vertices: number;
  faces: number;
}

export interface SampledCloudData {
  positions: Float32Array;
  colors: Float32Array;
  count: number;
}

export async function sampleImageToPointCloud(
  imageDataUrl: string,
  maxPoints = 3400
): Promise<SampledCloudData> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const size = 64;
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(createPromptCloud(maxPoints));
        return;
      }
      ctx.drawImage(img, 0, 0, size, size);
      const { data } = ctx.getImageData(0, 0, size, size);

      const pts: number[] = [];
      const cols: number[] = [];
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const idx = (y * size + x) * 4;
          const r = data[idx] / 255;
          const g = data[idx + 1] / 255;
          const b = data[idx + 2] / 255;
          const a = data[idx + 3] / 255;
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          if (a < 0.15 || lum < 0.04) continue;

          const nx = (x / size - 0.5) * 2.2;
          const ny = (0.5 - y / size) * 2.2;
          const radial = Math.max(0, 1 - (nx * nx + ny * ny) * 0.45);
          const nz = (lum - 0.35) * 1.15 * radial;

          pts.push(nx, ny, nz);
          cols.push(r, g, b);
          if (pts.length / 3 >= maxPoints) break;
        }
        if (pts.length / 3 >= maxPoints) break;
      }

      if (pts.length < 150) {
        resolve(createPromptCloud(maxPoints));
        return;
      }

      resolve({
        positions: new Float32Array(pts),
        colors: new Float32Array(cols),
        count: pts.length / 3,
      });
    };
    img.onerror = () => resolve(createPromptCloud(maxPoints));
    img.src = imageDataUrl;
  });
}

export function createPromptCloud(count = 3200): SampledCloudData {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const phi = Math.acos(1 - (2 * (i + 0.5)) / count);
    const theta = Math.PI * (1 + Math.sqrt(5)) * i;
    const rad = 0.82 + 0.24 * Math.sin(theta * 3) * Math.cos(phi * 2);
    positions[i * 3] = rad * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = rad * Math.cos(phi);
    positions[i * 3 + 2] = rad * Math.sin(phi) * Math.sin(theta);

    const warm = i % 3 !== 0;
    colors[i * 3] = warm ? 0.96 : 0.4;
    colors[i * 3 + 1] = warm ? 0.73 : 0.91;
    colors[i * 3 + 2] = warm ? 0.39 : 0.98;
  }
  return { positions, colors, count };
}

export function computeMeshStats(root: THREE.Object3D): {
  vertices: number;
  faces: number;
} {
  let vertices = 0;
  let faces = 0;
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.geometry) {
      const geo = obj.geometry;
      const pos = geo.getAttribute("position");
      if (pos) vertices += pos.count;
      if (geo.index) {
        faces += Math.floor(geo.index.count / 3);
      } else if (pos) {
        faces += Math.floor(pos.count / 3);
      }
    }
  });
  return { vertices, faces };
}

export function normalizeModelGroup(group: THREE.Group): THREE.Group {
  const box = new THREE.Box3().setFromObject(group);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const maxDim = Math.max(size.x, size.y, size.z, 0.001);
  const scale = 2.15 / maxDim;

  const wrapper = new THREE.Group();
  group.position.sub(center);
  wrapper.add(group);
  wrapper.scale.setScalar(scale);
  wrapper.updateMatrixWorld(true);
  return wrapper;
}

export async function loadRemoteModel(
  url: string,
  format: OutputFormat
): Promise<LoadedModelResult> {
  let rawGroup: THREE.Group;

  if (format === "obj") {
    rawGroup = await new OBJLoader().loadAsync(url);
  } else if (format === "stl") {
    const geometry = await new STLLoader().loadAsync(url);
    geometry.computeVertexNormals();
    rawGroup = new THREE.Group();
    rawGroup.add(
      new THREE.Mesh(
        geometry,
        new THREE.MeshStandardMaterial({
          color: 0xdbeafe,
          metalness: 0.35,
          roughness: 0.4,
        })
      )
    );
  } else {
    const gltf = await new GLTFLoader().loadAsync(url);
    rawGroup = gltf.scene || new THREE.Group();
  }

  const normalized = normalizeModelGroup(rawGroup);
  const stats = computeMeshStats(normalized);
  return { group: normalized, vertices: stats.vertices, faces: stats.faces };
}

export function buildProceduralSpecimen(
  preset: string = "relic",
  accentHex = "#f5b963"
): LoadedModelResult {
  const group = new THREE.Group();
  const accent = new THREE.Color(accentHex);

  const darkMetal = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.86,
    roughness: 0.25,
  });
  const silverMetal = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    metalness: 0.9,
    roughness: 0.18,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accent,
    metalness: 0.72,
    roughness: 0.22,
    emissive: accent.clone().multiplyScalar(0.16),
  });
  const crystalMat = new THREE.MeshPhysicalMaterial({
    color: 0x67e8f9,
    metalness: 0.1,
    roughness: 0.08,
    transmission: 0.42,
    thickness: 0.8,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
  });

  if (preset === "mech") {
    // Articulated Scout Mech torso, head visor, shoulders & legs
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.78, 0.54), darkMetal);
    torso.position.y = 0.22;
    group.add(torso);

    const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.38, 0.62), accentMat);
    chestPlate.position.set(0, 0.28, 0.05);
    group.add(chestPlate);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 24, 24), silverMetal);
    head.position.set(0, 0.78, 0.02);
    group.add(head);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, 0.22), crystalMat);
    visor.position.set(0, 0.79, 0.16);
    group.add(visor);

    for (const side of [-1, 1]) {
      const shoulder = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.34, 16), accentMat);
      shoulder.position.set(side * 0.56, 0.44, 0);
      shoulder.rotation.z = side * 0.25;
      group.add(shoulder);

      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.72, 16), darkMetal);
      arm.position.set(side * 0.62, -0.02, 0);
      group.add(arm);

      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.82, 0.26), darkMetal);
      leg.position.set(side * 0.24, -0.58, 0);
      group.add(leg);

      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.16, 0.42), silverMetal);
      foot.position.set(side * 0.24, -0.96, 0.08);
      group.add(foot);
    }
  } else if (preset === "creature") {
    // Sculpted Crystalline Guardian
    const body = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55, 1), darkMetal);
    body.scale.set(0.95, 1.25, 1.1);
    group.add(body);

    const crest = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.85, 6), crystalMat);
    crest.position.set(0, 0.88, -0.08);
    crest.rotation.x = -0.25;
    group.add(crest);

    for (let i = 0; i < 6; i++) {
      const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), accentMat);
      const a = (i / 6) * Math.PI * 2;
      shard.position.set(Math.cos(a) * 0.52, 0.12 + (i % 2) * 0.25, Math.sin(a) * 0.52);
      shard.rotation.set(a, a * 0.5, 0.4);
      group.add(shard);
    }
  } else if (preset === "gauntlet") {
    const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.48, 1.55, 24), darkMetal);
    spine.rotation.z = 0.14;
    group.add(spine);
    for (let i = 0; i < 5; i++) {
      const t = i / 4;
      const plate = new THREE.Mesh(
        new THREE.TorusGeometry(0.56 - t * 0.12, 0.085, 16, 36, Math.PI * 1.45),
        i % 2 === 0 ? silverMetal : darkMetal
      );
      plate.position.y = -0.58 + i * 0.29;
      plate.rotation.x = Math.PI / 2 + 0.12;
      plate.rotation.z = -0.7;
      group.add(plate);
    }
    const emitter = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 1), crystalMat);
    emitter.position.set(0, 0.08, 0.46);
    group.add(emitter);
  } else if (preset === "monolith") {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.92, 0.24, 6), darkMetal);
    base.position.y = -0.88;
    group.add(base);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.54, 1.65, 6), darkMetal);
    shaft.position.y = 0.06;
    group.add(shaft);
    const conduit = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.45, 0.56), accentMat);
    conduit.position.y = 0.08;
    group.add(conduit);
    const apex = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), crystalMat);
    apex.position.y = 1.12;
    group.add(apex);
  } else if (preset === "orbital") {
    const hull = new THREE.Mesh(new THREE.IcosahedronGeometry(0.54, 2), darkMetal);
    group.add(hull);
    const equator = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.055, 16, 48), accentMat);
    equator.rotation.x = Math.PI / 2;
    group.add(equator);
    for (const side of [-1, 1]) {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.72, 12), silverMetal);
      strut.rotation.z = Math.PI / 2;
      strut.position.x = side * 0.68;
      group.add(strut);
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.035, 0.92), darkMetal);
      wing.position.x = side * 1.12;
      wing.rotation.x = side * 0.24;
      group.add(wing);
    }
    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.22, 24, 24), crystalMat);
    lens.position.z = 0.46;
    group.add(lens);
  } else {
    // Relic / Astrolabe
    const outerRing = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.055, 24, 72), accentMat);
    outerRing.rotation.x = 0.42;
    group.add(outerRing);
    const midRing = new THREE.Mesh(new THREE.TorusGeometry(0.74, 0.045, 20, 64), silverMetal);
    midRing.rotation.y = 0.85;
    midRing.rotation.x = -0.35;
    group.add(midRing);
    const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.038, 18, 56), darkMetal);
    innerRing.rotation.z = 0.65;
    group.add(innerRing);
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 1), crystalMat);
    group.add(core);
  }

  const normalized = normalizeModelGroup(group);
  const stats = computeMeshStats(normalized);
  return { group: normalized, vertices: stats.vertices, faces: stats.faces };
}

export async function exportGroupToBlob(
  group: THREE.Group,
  format: OutputFormat
): Promise<Blob> {
  if (format === "obj") {
    const objText = new OBJExporter().parse(group);
    return new Blob([objText], { type: "text/plain;charset=utf-8" });
  }
  if (format === "stl") {
    const buffer = new STLExporter().parse(group, { binary: true }) as DataView;
    const copy = new Uint8Array(buffer.byteLength);
    copy.set(new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength));
    return new Blob([copy], { type: "model/stl" });
  }
  return new Promise<Blob>((resolve, reject) => {
    new GLTFExporter().parse(
      group,
      (result) => {
        if (result instanceof ArrayBuffer) {
          resolve(new Blob([result], { type: "model/gltf-binary" }));
        } else {
          resolve(new Blob([JSON.stringify(result)], { type: "model/gltf+json" }));
        }
      },
      (err) => reject(err),
      { binary: true }
    );
  });
}
