import { asset } from "../asset";
/**
 * GLB loading + geometry merging. Blender exports one mesh with N material
 * primitives per character, so each model becomes N merged geometries that can
 * be drawn as InstancedMeshes — one draw call per material for the whole horde.
 */
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export const MODEL_NAMES = ["gem", "shard"] as const;

export type ModelName = (typeof MODEL_NAMES)[number];

export interface ModelPart {
  geometry: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
}

export interface ModelAsset {
  name: ModelName;
  scene: THREE.Group;
  parts: ModelPart[];
  height: number;
  radius: number;
}

export type AssetMap = Record<ModelName, ModelAsset>;

const loader = new GLTFLoader();

function extract(scene: THREE.Group): { parts: ModelPart[]; height: number; radius: number } {
  scene.updateMatrixWorld(true);
  const byMaterial = new Map<
    string,
    { material: THREE.MeshStandardMaterial; geos: THREE.BufferGeometry[] }
  >();

  scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    let geo = mesh.geometry.clone();
    geo.applyMatrix4(mesh.matrixWorld);
    if (geo.index) {
      const flat = geo.toNonIndexed();
      geo.dispose();
      geo = flat;
    }
    for (const key of Object.keys(geo.attributes)) {
      // 贴图模型需要保留 uv
      if (key !== "position" && key !== "normal" && key !== "uv") geo.deleteAttribute(key);
    }
    if (!geo.attributes.normal) geo.computeVertexNormals();
    geo.clearGroups();

    const material = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as
      | THREE.MeshStandardMaterial
      | undefined;
    if (!material) return;
    const key = material.uuid;
    let entry = byMaterial.get(key);
    if (!entry) {
      entry = { material, geos: [] };
      byMaterial.set(key, entry);
    }
    entry.geos.push(geo);
  });

  const parts: ModelPart[] = [];
  const box = new THREE.Box3();
  for (const { material, geos } of byMaterial.values()) {
    const merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
    if (!merged) continue;
    merged.computeBoundingBox();
    if (merged.boundingBox) box.union(merged.boundingBox);
    merged.computeBoundingSphere();
    parts.push({ geometry: merged, material });
    if (geos.length > 1) geos.forEach((g) => g.dispose());
  }

  const size = new THREE.Vector3();
  box.getSize(size);
  return {
    parts,
    height: Math.max(size.y, box.max.y),
    radius: Math.max(size.x, size.z) * 0.5,
  };
}

async function loadOne(name: ModelName): Promise<ModelAsset> {
  const gltf = await loader.loadAsync(asset(`/models/${name}.glb`));
  const scene = gltf.scene as THREE.Group;
  scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    const mat = mesh.material as THREE.MeshStandardMaterial;
    if (mat) {
      mat.envMapIntensity = 0.6;
      mat.dithering = true;
      // Blender exports KHR_materials_emissive_strength; clamp it so the bloom
      // pass glows instead of clipping every accent to solid white.
      mat.emissiveIntensity = Math.min(mat.emissiveIntensity ?? 1, 1.35);
      // ComfyUI 烘焙贴图模型：压低金属度，并让亮色贴图自发光产生霓虹感
      mat.metalness = Math.min(mat.metalness ?? 0, 0.18);
      mat.roughness = Math.max(mat.roughness ?? 0.7, 0.55);
      if (mat.map && !mat.emissiveMap) {
        mat.emissiveMap = mat.map;
        mat.emissive = new THREE.Color("#ffffff");
        mat.emissiveIntensity = name === "gem" ? 0.6 : 0.28;
        mat.needsUpdate = true;
      }
    }
  });
  const { parts, height, radius } = extract(scene);
  return { name, scene, parts, height, radius };
}

export async function loadAllAssets(
  onProgress?: (done: number, total: number, name: string) => void,
): Promise<AssetMap> {
  const total = MODEL_NAMES.length;
  let done = 0;
  const entries = await Promise.all(
    MODEL_NAMES.map(async (name) => {
      const asset = await loadOne(name);
      done++;
      onProgress?.(done, total, name);
      return [name, asset] as const;
    }),
  );
  return Object.fromEntries(entries) as AssetMap;
}
