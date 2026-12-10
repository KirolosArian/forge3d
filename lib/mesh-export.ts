import * as THREE from "three";

/**
 * Exports a Three.js BufferGeometry into real, spec-compliant .GLB (glTF 2.0 binary),
 * .OBJ (Wavefront ASCII), or .STL (Binary STL) blobs for client-side download.
 */

function extractIndexedOrNonIndexedData(geometry: THREE.BufferGeometry) {
  const nonIndexed = geometry.index ? geometry.toNonIndexed() : geometry;
  nonIndexed.computeVertexNormals();

  const posAttr = nonIndexed.getAttribute("position");
  const normAttr = nonIndexed.getAttribute("normal");

  const vertexCount = posAttr.count;
  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);

  let minX = Infinity,
    minY = Infinity,
    minZ = Infinity;
  let maxX = -Infinity,
    maxY = -Infinity,
    maxZ = -Infinity;

  for (let i = 0; i < vertexCount; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const z = posAttr.getZ(i);
    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;

    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (z < minZ) minZ = z;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    if (z > maxZ) maxZ = z;

    normals[i * 3] = normAttr.getX(i);
    normals[i * 3 + 1] = normAttr.getY(i);
    normals[i * 3 + 2] = normAttr.getZ(i);
  }

  return {
    positions,
    normals,
    vertexCount,
    min: [minX, minY, minZ] as [number, number, number],
    max: [maxX, maxY, maxZ] as [number, number, number],
  };
}

export function exportGeometryToOBJ(
  geometry: THREE.BufferGeometry,
  name = "forge3d_mesh"
): Blob {
  const { positions, normals, vertexCount } =
    extractIndexedOrNonIndexedData(geometry);

  const lines: string[] = [
    `# Forge3D Export`,
    `o ${name}`,
  ];

  for (let i = 0; i < vertexCount; i++) {
    lines.push(
      `v ${positions[i * 3].toFixed(6)} ${positions[i * 3 + 1].toFixed(6)} ${positions[i * 3 + 2].toFixed(6)}`
    );
  }
  for (let i = 0; i < vertexCount; i++) {
    lines.push(
      `vn ${normals[i * 3].toFixed(6)} ${normals[i * 3 + 1].toFixed(6)} ${normals[i * 3 + 2].toFixed(6)}`
    );
  }
  for (let i = 1; i <= vertexCount; i += 3) {
    lines.push(`f ${i}//${i} ${i + 1}//${i + 1} ${i + 2}//${i + 2}`);
  }

  return new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
}

export function exportGeometryToSTL(geometry: THREE.BufferGeometry): Blob {
  const { positions, normals, vertexCount } =
    extractIndexedOrNonIndexedData(geometry);
  const triangleCount = Math.floor(vertexCount / 3);
  const bufferLength = 84 + triangleCount * 50;
  const buffer = new ArrayBuffer(bufferLength);
  const view = new DataView(buffer);

  // 80-byte header
  const header = "Forge3D Binary STL Export";
  for (let i = 0; i < header.length; i++) {
    view.setUint8(i, header.charCodeAt(i));
  }
  view.setUint32(80, triangleCount, true);

  let offset = 84;
  for (let t = 0; t < triangleCount; t++) {
    const vIdx = t * 3;
    // Face normal (average of vertex normals)
    const nx = normals[vIdx * 3];
    const ny = normals[vIdx * 3 + 1];
    const nz = normals[vIdx * 3 + 2];
    view.setFloat32(offset, nx, true);
    view.setFloat32(offset + 4, ny, true);
    view.setFloat32(offset + 8, nz, true);
    offset += 12;

    for (let k = 0; k < 3; k++) {
      const idx = (vIdx + k) * 3;
      view.setFloat32(offset, positions[idx], true);
      view.setFloat32(offset + 4, positions[idx + 1], true);
      view.setFloat32(offset + 8, positions[idx + 2], true);
      offset += 12;
    }

    view.setUint16(offset, 0, true);
    offset += 2;
  }

  return new Blob([buffer], { type: "application/octet-stream" });
}

export function exportGeometryToGLB(
  geometry: THREE.BufferGeometry,
  name = "Forge3DMesh"
): Blob {
  const { positions, normals, vertexCount, min, max } =
    extractIndexedOrNonIndexedData(geometry);

  const posByteLength = positions.byteLength;
  const normByteLength = normals.byteLength;
  const binByteLength = posByteLength + normByteLength;
  const binPadding = (4 - (binByteLength % 4)) % 4;
  const paddedBinLength = binByteLength + binPadding;

  const gltf = {
    asset: { version: "2.0", generator: "Forge3D Exporter" },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name }],
    meshes: [
      {
        name,
        primitives: [
          {
            attributes: {
              POSITION: 0,
              NORMAL: 1,
            },
            material: 0,
          },
        ],
      },
    ],
    materials: [
      {
        name: "Forge3D_PBR",
        pbrMetallicRoughness: {
          baseColorFactor: [0.85, 0.88, 0.92, 1.0],
          metallicFactor: 0.25,
          roughnessFactor: 0.4,
        },
      },
    ],
    buffers: [{ byteLength: paddedBinLength }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: posByteLength, target: 34962 },
      {
        buffer: 0,
        byteOffset: posByteLength,
        byteLength: normByteLength,
        target: 34962,
      },
    ],
    accessors: [
      {
        bufferView: 0,
        byteOffset: 0,
        componentType: 5126,
        count: vertexCount,
        type: "VEC3",
        min,
        max,
      },
      {
        bufferView: 1,
        byteOffset: 0,
        componentType: 5126,
        count: vertexCount,
        type: "VEC3",
      },
    ],
  };

  const jsonStr = JSON.stringify(gltf);
  const encoder = new TextEncoder();
  const jsonBytes = encoder.encode(jsonStr);
  const jsonPadding = (4 - (jsonBytes.length % 4)) % 4;
  const paddedJsonLength = jsonBytes.length + jsonPadding;

  const totalLength = 12 + 8 + paddedJsonLength + 8 + paddedBinLength;
  const glbBuffer = new ArrayBuffer(totalLength);
  const view = new DataView(glbBuffer);
  const bytes = new Uint8Array(glbBuffer);

  // GLB Header
  view.setUint32(0, 0x46546c67, true); // 'glTF'
  view.setUint32(4, 2, true); // version 2
  view.setUint32(8, totalLength, true);

  // JSON Chunk
  view.setUint32(12, paddedJsonLength, true);
  view.setUint32(16, 0x4e4f534a, true); // 'JSON'
  bytes.set(jsonBytes, 20);
  for (let i = 0; i < jsonPadding; i++) {
    bytes[20 + jsonBytes.length + i] = 0x20; // space pad
  }

  // BIN Chunk
  const binHeaderOffset = 20 + paddedJsonLength;
  view.setUint32(binHeaderOffset, paddedBinLength, true);
  view.setUint32(binHeaderOffset + 4, 0x004e4942, true); // 'BIN\0'
  const binStart = binHeaderOffset + 8;
  bytes.set(new Uint8Array(positions.buffer), binStart);
  bytes.set(new Uint8Array(normals.buffer), binStart + posByteLength);

  return new Blob([glbBuffer], { type: "model/gltf-binary" });
}
