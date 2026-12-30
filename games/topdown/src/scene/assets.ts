/** 资源清单与 GLB 合并工具：把每个 GLB 合成单几何 + 单材质，供实例化渲染。 */
import { useGLTF, useTexture } from "@react-three/drei";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const BASE = (import.meta.env.BASE_URL || "/").replace(/\/?$/, "/");

export const ART = {
  keyart: `${BASE}art/keyart.jpg`,
};

export const TEX = {
  ground: `${BASE}tex/ground.jpg`,
  stone: `${BASE}tex/stone.jpg`,
};

export type ModelName = "hero" | "gloop" | "spikebug" | "gloomstone" | "spitter" | "boss";

export const MODELS: Record<ModelName, string> = {
  hero: `${BASE}models/hero.glb`,
  gloop: `${BASE}models/gloop.glb`,
  spikebug: `${BASE}models/spikebug.glb`,
  gloomstone: `${BASE}models/gloomstone.glb`,
  spitter: `${BASE}models/spitter.glb`,
  boss: `${BASE}models/boss.glb`,
};

/** 模型正面朝向修正（弧度）：Trellis2 概念图均为面朝预览相机的 3/4 视角，统一回正约 30°。 */
export const MODEL_YAW: Record<ModelName, number> = {
  hero: -0.52,
  gloop: -0.52,
  spikebug: -0.52,
  gloomstone: -0.52,
  spitter: -0.52,
  boss: -0.52,
};

export function preloadAll(): void {
  (Object.values(MODELS) as string[]).forEach((url) => useGLTF.preload(url));
  useTexture.preload(TEX.ground);
  useTexture.preload(TEX.stone);
}

export interface MergedModel {
  geometry: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
}

/** 合并 glTF 场景为单几何 + 单标准材质（不修改 drei 缓存的原始数据）。 */
export function mergeScene(scene: THREE.Object3D): MergedModel {
  scene.updateMatrixWorld(true);
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.MeshStandardMaterial[] = [];
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!(mesh as unknown as { isMesh?: boolean }).isMesh) return;
    const g = mesh.geometry.clone();
    g.applyMatrix4(mesh.matrixWorld);
    const ng = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(ng.attributes)) {
      if (k !== "position" && k !== "normal" && k !== "uv") ng.deleteAttribute(k);
    }
    if (!ng.attributes.normal) ng.computeVertexNormals();
    if (!ng.attributes.uv) ng.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(ng.attributes.position.count * 2), 2));
    geos.push(ng);
    if (mats.length === 0) {
      const m = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
      if ((m as THREE.MeshStandardMaterial).isMeshStandardMaterial) mats.push(m as THREE.MeshStandardMaterial);
    }
  });
  if (geos.length === 0) throw new Error("empty glTF scene");
  const geometry = geos.length > 1 ? mergeGeometries(geos, false) ?? geos[0] : geos[0];
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  const material: THREE.MeshStandardMaterial = mats.length > 0
    ? (mats[0].clone() as THREE.MeshStandardMaterial)
    : new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.55, metalness: 0.05 });
  material.roughness = Math.max(0.36, Math.min(0.8, material.roughness ?? 0.6));
  material.metalness = Math.min(0.25, material.metalness ?? 0);
  material.envMapIntensity = 0.9;
  material.side = THREE.FrontSide;
  return { geometry, material };
}
