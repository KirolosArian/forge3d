import * as THREE from "three";
import { retargetClip } from "three/examples/jsm/utils/SkeletonUtils.js";

/**
 * Canonical humanoid bone roles used for clip retargeting, procedural rig motion,
 * and motion trail attachment (hands/feet).
 *
 * Add new aliases here whenever integrating a new rigging convention.
 */
export type CanonicalBoneRole =
  | "hips"
  | "spine"
  | "spine1"
  | "spine2"
  | "neck"
  | "head"
  | "leftShoulder"
  | "leftArm"
  | "leftForeArm"
  | "leftHand"
  | "rightShoulder"
  | "rightArm"
  | "rightForeArm"
  | "rightHand"
  | "leftUpLeg"
  | "leftLeg"
  | "leftFoot"
  | "rightUpLeg"
  | "rightLeg"
  | "rightFoot";

/**
 * Normalized lowercase lookup table covering:
 * - Mixamo (`mixamorigHips`, `mixamorig:Hips`, `mixamorig_Hips`)
 * - Standard Humanoid (`Hips`, `Spine`, `LeftArm`, etc.)
 * - UniRig / Blender / Rigify / Unreal (`pelvis`, `spine_01`, `upperarm_l`, `thigh_l`, `J_Bip_C_Hips`, etc.)
 */
export const BONE_ALIAS_MAP: Record<CanonicalBoneRole, string[]> = {
  hips: [
    "hips",
    "mixamorighips",
    "pelvis",
    "root_hips",
    "hip",
    "j_bip_c_hips",
    "bip01_pelvis",
    "cc_base_hip",
    "rootjoint",
    "bone_0",
  ],
  spine: [
    "spine",
    "mixamorigspine",
    "spine_01",
    "spine1_m",
    "torso",
    "j_bip_c_spine",
    "bip01_spine",
    "abdomen",
  ],
  spine1: [
    "spine1",
    "mixamorigspine1",
    "spine_02",
    "chest",
    "j_bip_c_chest",
    "bip01_spine1",
  ],
  spine2: [
    "spine2",
    "mixamorigspine2",
    "spine_03",
    "upperchest",
    "upper_chest",
    "j_bip_c_upperchest",
    "bip01_spine2",
  ],
  neck: [
    "neck",
    "mixamorigneck",
    "neck_01",
    "j_bip_c_neck",
    "bip01_neck",
  ],
  head: [
    "head",
    "mixamorighead",
    "head_01",
    "j_bip_c_head",
    "bip01_head",
  ],
  leftShoulder: [
    "leftshoulder",
    "mixamorigleftshoulder",
    "clavicle_l",
    "shoulder_l",
    "l_clavicle",
    "j_bip_l_shoulder",
  ],
  leftArm: [
    "leftarm",
    "mixamorigleftarm",
    "upperarm_l",
    "upper_arm_l",
    "arm_l",
    "l_upperarm",
    "j_bip_l_upperarm",
    "bip01_l_upperarm",
  ],
  leftForeArm: [
    "leftforearm",
    "mixamorigleftforearm",
    "lowerarm_l",
    "lower_arm_l",
    "forearm_l",
    "l_forearm",
    "j_bip_l_lowerarm",
    "bip01_l_forearm",
  ],
  leftHand: [
    "lefthand",
    "mixamoriglefthand",
    "hand_l",
    "l_hand",
    "wrist_l",
    "j_bip_l_hand",
    "bip01_l_hand",
  ],
  rightShoulder: [
    "rightshoulder",
    "mixamorigrightshoulder",
    "clavicle_r",
    "shoulder_r",
    "r_clavicle",
    "j_bip_r_shoulder",
  ],
  rightArm: [
    "rightarm",
    "mixamorigrightarm",
    "upperarm_r",
    "upper_arm_r",
    "arm_r",
    "r_upperarm",
    "j_bip_r_upperarm",
    "bip01_r_upperarm",
  ],
  rightForeArm: [
    "rightforearm",
    "mixamorigrightforearm",
    "lowerarm_r",
    "lower_arm_r",
    "forearm_r",
    "r_forearm",
    "j_bip_r_lowerarm",
    "bip01_r_forearm",
  ],
  rightHand: [
    "righthand",
    "mixamorigrighthand",
    "hand_r",
    "r_hand",
    "wrist_r",
    "j_bip_r_hand",
    "bip01_r_hand",
  ],
  leftUpLeg: [
    "leftupleg",
    "mixamorigleftupleg",
    "thigh_l",
    "upperleg_l",
    "upper_leg_l",
    "l_thigh",
    "j_bip_l_upperleg",
    "bip01_l_thigh",
  ],
  leftLeg: [
    "leftleg",
    "mixamorigleftleg",
    "calf_l",
    "shin_l",
    "lowerleg_l",
    "lower_leg_l",
    "l_calf",
    "j_bip_l_lowerleg",
    "bip01_l_calf",
  ],
  leftFoot: [
    "leftfoot",
    "mixamorigleftfoot",
    "foot_l",
    "l_foot",
    "ankle_l",
    "j_bip_l_foot",
    "bip01_l_foot",
  ],
  rightUpLeg: [
    "rightupleg",
    "mixamorigrightupleg",
    "thigh_r",
    "upperleg_r",
    "upper_leg_r",
    "r_thigh",
    "j_bip_r_upperleg",
    "bip01_r_thigh",
  ],
  rightLeg: [
    "rightleg",
    "mixamorigrightleg",
    "calf_r",
    "shin_r",
    "lowerleg_r",
    "lower_leg_r",
    "r_calf",
    "j_bip_r_lowerleg",
    "bip01_r_calf",
  ],
  rightFoot: [
    "rightfoot",
    "mixamorigrightfoot",
    "foot_r",
    "r_foot",
    "ankle_r",
    "j_bip_r_foot",
    "bip01_r_foot",
  ],
};

export function normalizeBoneName(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/^mixamorig[:_]?/, "mixamorig")
    .replace(/[^a-z0-9_]/g, "");
}

export function resolveCanonicalRole(boneName: string): CanonicalBoneRole | null {
  const norm = normalizeBoneName(boneName);
  for (const [role, aliases] of Object.entries(BONE_ALIAS_MAP) as Array<
    [CanonicalBoneRole, string[]]
  >) {
    if (aliases.includes(norm)) return role;
    // Also match suffix like `Armature|Hips` or `rig_left_hand`
    const stripped = norm.replace(/^mixamorig/, "");
    if (aliases.includes(stripped)) return role;
  }
  return null;
}

export function collectRigBones(
  root: THREE.Object3D
): Map<CanonicalBoneRole, THREE.Bone> {
  const result = new Map<CanonicalBoneRole, THREE.Bone>();
  root.traverse((obj) => {
    if ((obj as THREE.Bone).isBone) {
      const bone = obj as THREE.Bone;
      const role = resolveCanonicalRole(bone.name);
      if (role && !result.has(role)) {
        result.set(role, bone);
      }
    }
  });
  return result;
}

/**
 * Builds a `{ [targetBoneName]: sourceBoneName }` map and runs `SkeletonUtils.retargetClip`
 * to transfer a loaded humanoid `.glb` animation clip onto a rigged target model.
 */
export function retargetClipToTarget(
  targetRoot: THREE.Object3D,
  sourceRoot: THREE.Object3D,
  clip: THREE.AnimationClip
): THREE.AnimationClip {
  const targetBones = collectRigBones(targetRoot);
  const sourceBones = collectRigBones(sourceRoot);

  const names: Record<string, string> = {};
  for (const [role, targetBone] of targetBones.entries()) {
    const sourceBone = sourceBones.get(role);
    if (sourceBone) {
      names[targetBone.name] = sourceBone.name;
    }
  }

  const hipBone = targetBones.get("hips");
  return retargetClip(targetRoot, sourceRoot, clip, {
    names,
    hip: hipBone?.name,
    preserveBoneMatrix: true,
    useFirstFramePosition: true,
  });
}
