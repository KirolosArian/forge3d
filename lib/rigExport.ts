import * as THREE from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";

/**
 * Exports the active 3D model (rigged or unrigged) with baked animation clip(s)
 * as a binary `.glb` file using Three.js `GLTFExporter`.
 */
export function exportAnimatedGLB(
  rootObject: THREE.Object3D,
  clips: THREE.AnimationClip[],
  baseFilename = "forge3d_animated"
): Promise<void> {
  return new Promise((resolve, reject) => {
    const exporter = new GLTFExporter();
    exporter.parse(
      rootObject,
      (result) => {
        const buffer =
          result instanceof ArrayBuffer
            ? result
            : new TextEncoder().encode(JSON.stringify(result)).buffer;
        const blob = new Blob([buffer], { type: "model/gltf-binary" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${baseFilename.replace(/\.[^.]+$/, "")}.glb`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        resolve();
      },
      (err) => {
        reject(err);
      },
      {
        binary: true,
        animations: clips,
      }
    );
  });
}
