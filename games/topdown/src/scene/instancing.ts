import * as THREE from "three";
import type { ModelAsset } from "./assets";

/**
 * One InstancedMesh per material of the model, all sharing the same instance
 * index space. Capacity is fixed; `count` is rewritten every frame.
 */
export function createInstances(asset: ModelAsset, capacity: number): THREE.InstancedMesh[] {
  return asset.parts.map((part) => {
    const material = part.material.clone();
    material.side = THREE.FrontSide;
    const mesh = new THREE.InstancedMesh(part.geometry, material, capacity);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();

    const colors = new Float32Array(capacity * 3).fill(1);
    const attr = new THREE.InstancedBufferAttribute(colors, 3);
    attr.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceColor = attr;
    return mesh;
  });
}

export function flushInstances(meshes: THREE.InstancedMesh[], count: number, colorsDirty: boolean): void {
  for (const mesh of meshes) {
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
    if (colorsDirty && mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
}

/** Small additive blob used for pickups, bolts and glows. */
export function glowMaterial(color: string, opacity = 1): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color: new THREE.Color(color),
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
}
