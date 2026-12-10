import * as THREE from "three";
import { collectRigBones, type CanonicalBoneRole } from "@/lib/boneMap";
import type { AnimationCategory } from "@/lib/animations";

export type ProceduralAnimId =
  | "groove"
  | "hype-jump"
  | "float"
  | "march"
  | "head-bob"
  | "wobble"
  | "spin-showcase";

export interface ProceduralPreset {
  id: ProceduralAnimId;
  title: string;
  category: AnimationCategory;
  description: string;
}

export const PROCEDURAL_PRESETS: ProceduralPreset[] = [
  {
    id: "groove",
    title: "Groove",
    category: "Dance",
    description: "Hip sway and bounce synced to BPM",
  },
  {
    id: "hype-jump",
    title: "Hype Jump",
    category: "Dance",
    description: "Anticipation squat, jump peak, and landing shockwave",
  },
  {
    id: "float",
    title: "Float",
    category: "Idle",
    description: "Weightless levitation with gentle tilt",
  },
  {
    id: "march",
    title: "March",
    category: "Walk/Run",
    description: "Beat-locked stride cycle",
  },
  {
    id: "head-bob",
    title: "Head Bob",
    category: "Fun",
    description: "Rhythmic head and upper-body nod on the beat",
  },
  {
    id: "wobble",
    title: "Wobble",
    category: "Fun",
    description: "Springy squash-stretch and playful sway",
  },
  {
    id: "spin-showcase",
    title: "Spin Showcase",
    category: "Object FX",
    description: "360° turntable rotation with beat pulse",
  },
];

function buildQuatTrack(
  nodeName: string,
  restQuat: THREE.Quaternion,
  times: number[],
  eulerAt: (phase: number) => THREE.Euler
): THREE.QuaternionKeyframeTrack {
  const values = new Float32Array(times.length * 4);
  const deltaQ = new THREE.Quaternion();
  const outQ = new THREE.Quaternion();
  const duration = times[times.length - 1] || 1;

  for (let i = 0; i < times.length; i++) {
    const phase = times[i] / duration;
    deltaQ.setFromEuler(eulerAt(phase));
    outQ.copy(restQuat).multiply(deltaQ);
    values[i * 4] = outQ.x;
    values[i * 4 + 1] = outQ.y;
    values[i * 4 + 2] = outQ.z;
    values[i * 4 + 3] = outQ.w;
  }

  return new THREE.QuaternionKeyframeTrack(`${nodeName}.quaternion`, times, values);
}

function buildVecTrack(
  nodeName: string,
  property: "position" | "scale",
  restVec: THREE.Vector3,
  times: number[],
  offsetAt: (phase: number) => [number, number, number]
): THREE.VectorKeyframeTrack {
  const values = new Float32Array(times.length * 3);
  const duration = times[times.length - 1] || 1;

  for (let i = 0; i < times.length; i++) {
    const phase = times[i] / duration;
    const [ox, oy, oz] = offsetAt(phase);
    if (property === "scale") {
      values[i * 3] = restVec.x * ox;
      values[i * 3 + 1] = restVec.y * oy;
      values[i * 3 + 2] = restVec.z * oz;
    } else {
      values[i * 3] = restVec.x + ox;
      values[i * 3 + 1] = restVec.y + oy;
      values[i * 3 + 2] = restVec.z + oz;
    }
  }

  return new THREE.VectorKeyframeTrack(`${nodeName}.${property}`, times, values);
}

/**
 * Generates a real `THREE.AnimationClip` synced to `bpm` (60-180) and `intensity`
 * that drives humanoid/generic bones if present AND root transforms on unrigged objects.
 * Because it outputs a standard `AnimationClip`, it plays via `AnimationMixer` and
 * bakes cleanly into exported `.glb` files via `GLTFExporter`.
 */
export function buildProceduralClip(
  presetId: ProceduralAnimId,
  targetRoot: THREE.Object3D,
  bpm: number,
  intensity: number
): THREE.AnimationClip {
  const safeBpm = Math.min(180, Math.max(60, bpm));
  const beatSec = 60 / safeBpm;
  // 4-beat bar duration for musical loops
  const barDuration = beatSec * 4;
  const steps = 48;
  const times: number[] = [];
  for (let i = 0; i <= steps; i++) {
    times.push((i / steps) * barDuration);
  }

  const rootName = targetRoot.name || "Forge3D_RigRoot";
  const restPos = targetRoot.position.clone();
  const restQuat = targetRoot.quaternion.clone();
  const restScale = targetRoot.scale.clone();

  const bones = collectRigBones(targetRoot);
  const tracks: THREE.KeyframeTrack[] = [];

  const addBoneRot = (
    role: CanonicalBoneRole,
    eulerAt: (phase: number) => THREE.Euler
  ) => {
    const bone = bones.get(role);
    if (!bone) return;
    tracks.push(buildQuatTrack(bone.name, bone.quaternion.clone(), times, eulerAt));
  };

  const k = Math.max(0.15, Math.min(2.0, intensity));

  switch (presetId) {
    case "groove": {
      tracks.push(
        buildVecTrack(rootName, "position", restPos, times, (p) => {
          const bounce = Math.abs(Math.sin(p * Math.PI * 4)) * 0.1 * k;
          const swayX = Math.sin(p * Math.PI * 2) * 0.08 * k;
          return [swayX, bounce, 0];
        }),
        buildQuatTrack(rootName, restQuat, times, (p) =>
          new THREE.Euler(
            0.04 * k * Math.sin(p * Math.PI * 4),
            0.16 * k * Math.sin(p * Math.PI * 2),
            0.09 * k * Math.sin(p * Math.PI * 2)
          )
        )
      );
      addBoneRot("hips", (p) => new THREE.Euler(0, 0.14 * k * Math.sin(p * Math.PI * 2), 0.12 * k * Math.sin(p * Math.PI * 2)));
      addBoneRot("spine", (p) => new THREE.Euler(0.08 * k * Math.sin(p * Math.PI * 4), 0, -0.1 * k * Math.sin(p * Math.PI * 2)));
      addBoneRot("head", (p) => new THREE.Euler(0.1 * k * Math.sin(p * Math.PI * 4), 0, 0));
      addBoneRot("leftArm", (p) => new THREE.Euler(0.22 * k * Math.sin(p * Math.PI * 2), 0, 0.18 * k));
      addBoneRot("rightArm", (p) => new THREE.Euler(-0.22 * k * Math.sin(p * Math.PI * 2), 0, -0.18 * k));
      break;
    }

    case "hype-jump": {
      tracks.push(
        buildVecTrack(rootName, "position", restPos, times, (p) => {
          // 2 jumps per 4-beat bar (each cycle 0..0.5, 0.5..1.0)
          const c = (p * 2) % 1;
          let y = 0;
          if (c < 0.18) {
            // Anticipation squat
            y = -0.09 * k * Math.sin((c / 0.18) * Math.PI);
          } else if (c < 0.72) {
            // Parabolic jump arc
            const air = (c - 0.18) / 0.54;
            y = Math.sin(air * Math.PI) * 0.62 * k;
          } else {
            // Landing dip
            const land = (c - 0.72) / 0.28;
            y = -0.07 * k * Math.sin(land * Math.PI);
          }
          return [0, y, 0];
        }),
        buildVecTrack(rootName, "scale", restScale, times, (p) => {
          const c = (p * 2) % 1;
          if (c < 0.18 || c > 0.72) {
            const sq = c < 0.18 ? Math.sin((c / 0.18) * Math.PI) : Math.sin(((c - 0.72) / 0.28) * Math.PI);
            return [1 + 0.09 * sq * k, 1 - 0.1 * sq * k, 1 + 0.09 * sq * k];
          }
          const air = (c - 0.18) / 0.54;
          const stretch = Math.sin(air * Math.PI) * 0.06 * k;
          return [1 - stretch * 0.5, 1 + stretch, 1 - stretch * 0.5];
        })
      );
      addBoneRot("leftArm", (p) => {
        const c = (p * 2) % 1;
        const air = c >= 0.18 && c <= 0.72 ? Math.sin(((c - 0.18) / 0.54) * Math.PI) : 0;
        return new THREE.Euler(-0.4 * air * k, 0, -0.75 * air * k);
      });
      addBoneRot("rightArm", (p) => {
        const c = (p * 2) % 1;
        const air = c >= 0.18 && c <= 0.72 ? Math.sin(((c - 0.18) / 0.54) * Math.PI) : 0;
        return new THREE.Euler(-0.4 * air * k, 0, 0.75 * air * k);
      });
      break;
    }

    case "float": {
      tracks.push(
        buildVecTrack(rootName, "position", restPos, times, (p) => [
          0,
          0.16 * k + Math.sin(p * Math.PI * 2) * 0.14 * k,
          0,
        ]),
        buildQuatTrack(rootName, restQuat, times, (p) =>
          new THREE.Euler(
            0.05 * k * Math.sin(p * Math.PI * 2),
            0.12 * k * Math.sin(p * Math.PI * 2),
            0.06 * k * Math.cos(p * Math.PI * 2)
          )
        )
      );
      addBoneRot("spine", (p) => new THREE.Euler(0.05 * k * Math.sin(p * Math.PI * 2), 0, 0));
      addBoneRot("leftArm", (p) => new THREE.Euler(0, 0, 0.18 * k + 0.08 * k * Math.sin(p * Math.PI * 2)));
      addBoneRot("rightArm", (p) => new THREE.Euler(0, 0, -0.18 * k - 0.08 * k * Math.sin(p * Math.PI * 2)));
      break;
    }

    case "march": {
      tracks.push(
        buildVecTrack(rootName, "position", restPos, times, (p) => [
          0,
          Math.abs(Math.sin(p * Math.PI * 4)) * 0.09 * k,
          0,
        ]),
        buildQuatTrack(rootName, restQuat, times, (p) =>
          new THREE.Euler(
            0.05 * k,
            0.14 * k * Math.sin(p * Math.PI * 2),
            0.06 * k * Math.sin(p * Math.PI * 2)
          )
        )
      );
      addBoneRot("leftUpLeg", (p) => new THREE.Euler(0.45 * k * Math.sin(p * Math.PI * 4), 0, 0));
      addBoneRot("rightUpLeg", (p) => new THREE.Euler(-0.45 * k * Math.sin(p * Math.PI * 4), 0, 0));
      addBoneRot("leftLeg", (p) => new THREE.Euler(Math.max(0, -0.5 * k * Math.sin(p * Math.PI * 4)), 0, 0));
      addBoneRot("rightLeg", (p) => new THREE.Euler(Math.max(0, 0.5 * k * Math.sin(p * Math.PI * 4)), 0, 0));
      addBoneRot("leftArm", (p) => new THREE.Euler(-0.38 * k * Math.sin(p * Math.PI * 4), 0, 0));
      addBoneRot("rightArm", (p) => new THREE.Euler(0.38 * k * Math.sin(p * Math.PI * 4), 0, 0));
      break;
    }

    case "head-bob": {
      tracks.push(
        buildQuatTrack(rootName, restQuat, times, (p) => {
          const nod = Math.pow(Math.abs(Math.sin(p * Math.PI * 4)), 1.4) * 0.14 * k;
          return new THREE.Euler(nod, 0.08 * k * Math.sin(p * Math.PI * 2), 0);
        })
      );
      addBoneRot("head", (p) => {
        const nod = Math.pow(Math.abs(Math.sin(p * Math.PI * 4)), 1.3) * 0.34 * k;
        return new THREE.Euler(nod, 0, 0);
      });
      addBoneRot("neck", (p) => {
        const nod = Math.pow(Math.abs(Math.sin(p * Math.PI * 4)), 1.3) * 0.16 * k;
        return new THREE.Euler(nod, 0, 0);
      });
      break;
    }

    case "wobble": {
      tracks.push(
        buildVecTrack(rootName, "scale", restScale, times, (p) => {
          const w = Math.sin(p * Math.PI * 4) * 0.12 * k;
          return [1 + w, 1 - w * 0.85, 1 + w];
        }),
        buildQuatTrack(rootName, restQuat, times, (p) =>
          new THREE.Euler(
            0.12 * k * Math.sin(p * Math.PI * 4),
            0,
            0.18 * k * Math.cos(p * Math.PI * 2)
          )
        )
      );
      break;
    }

    case "spin-showcase": {
      tracks.push(
        buildQuatTrack(rootName, restQuat, times, (p) =>
          new THREE.Euler(0, p * Math.PI * 2, 0)
        ),
        buildVecTrack(rootName, "scale", restScale, times, (p) => {
          const pulse = Math.pow(Math.max(0, Math.sin(p * Math.PI * 4)), 6) * 0.06 * k;
          return [1 + pulse, 1 + pulse, 1 + pulse];
        })
      );
      break;
    }
  }

  return new THREE.AnimationClip(presetId, barDuration, tracks);
}
