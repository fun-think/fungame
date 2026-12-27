import { useLayoutEffect, useRef, useSyncExternalStore } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { asset } from "../../asset";

/**
 * 别墅外围自然环境资产（public/models/nature/）：
 * - 树皮 / 针叶 / 灌木叶片贴图：本地 ComfyUI（z_image_turbo）生成原始图，经 tps_nature_post.py 无缝化、
 *   派生法线 / 粗糙度，叶片图集抠白底输出 albedo JPG + alpha PNG；
 * - 云杉 / 松树（含 _lod1）/ 枯树 / 灌木网格：tps_nature_models.py 在 Blender 里程序化生成（米制、原点在根部），
 *   GLB 只含几何与 UV，材质按名字（bark_* / foliage_* / shrub_core）在这里绑定到贴图。
 * 异步预加载，加载完成前场景用旧的程序化低模森林回退。
 */
export const NATURE_MODEL_KEYS = [
  "spruce_a",
  "spruce_b",
  "spruce_a_lod1",
  "spruce_b_lod1",
  "pine_a",
  "pine_a_lod1",
  "dead_tree_a",
  "dead_tree_b",
  "shrub_a",
  "shrub_b",
] as const;
export type NatureModelKey = (typeof NATURE_MODEL_KEYS)[number];

type BarkKey = "bark_pine" | "bark_spruce" | "bark_dead";
type FoliageKey = "foliage_spruce" | "foliage_pine" | "foliage_shrub" | "foliage_dry";
export type NatureMaterialKey = BarkKey | FoliageKey | "shrub_core";

export interface NaturePart {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
}

/** 一组实例：矩阵 + 颜色倍率（给每棵树一点明暗 / 色调差异） */
export interface NatureInstance {
  matrix: THREE.Matrix4;
  tint: THREE.Color;
}

interface NatureAssetsState {
  ready: boolean;
  models: Partial<Record<NatureModelKey, NaturePart[]>>;
  failed: string[];
}

let state: NatureAssetsState = { ready: false, models: {}, failed: [] };
const listeners = new Set<() => void>();
let started = false;

function setState(patch: Partial<NatureAssetsState>): void {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const getSnapshot = (): NatureAssetsState => state;

export function useNatureAssets(): NatureAssetsState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

// ---------------------------------------------------------------- 材质参数（夜景下的颜色倍率）

const BARK_SPECS: Record<BarkKey, { color: string; normalScale: number; fallback: string }> = {
  bark_pine: { color: "#d2c0b2", normalScale: 1.25, fallback: "#5a3a26" },
  bark_spruce: { color: "#c6cac2", normalScale: 1.15, fallback: "#4c463d" },
  bark_dead: { color: "#c2bfb8", normalScale: 1.25, fallback: "#6b665d" },
};

const FOLIAGE_SPECS: Record<FoliageKey, { color: string; alphaTest: number; fallback: string }> = {
  foliage_spruce: { color: "#b9c4ae", alphaTest: 0.38, fallback: "#22361f" },
  foliage_pine: { color: "#b4c2a6", alphaTest: 0.38, fallback: "#243a20" },
  foliage_shrub: { color: "#a9ba9b", alphaTest: 0.38, fallback: "#2d4426" },
  foliage_dry: { color: "#b9ab92", alphaTest: 0.3, fallback: "#6a5a42" },
};

const textureLoader = new THREE.TextureLoader();

function loadTexture(path: string, srgb: boolean, repeat: boolean, anisotropy: number): Promise<THREE.Texture> {
  return textureLoader.loadAsync(asset(path)).then((texture) => {
    texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    texture.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    texture.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = true;
    texture.anisotropy = anisotropy;
    return texture;
  });
}

async function buildMaterials(): Promise<Record<NatureMaterialKey, THREE.Material>> {
  const out = {} as Record<NatureMaterialKey, THREE.Material>;
  const barkTasks = (Object.keys(BARK_SPECS) as BarkKey[]).map(async (key) => {
    const spec = BARK_SPECS[key];
    try {
      const [albedo, normal, rough] = await Promise.all([
        loadTexture(`models/nature/tex/${key}_albedo.jpg`, true, true, 8),
        loadTexture(`models/nature/tex/${key}_normal.jpg`, false, true, 4),
        loadTexture(`models/nature/tex/${key}_rough.jpg`, false, true, 4),
      ]);
      const material = new THREE.MeshStandardMaterial({
        map: albedo,
        normalMap: normal,
        roughnessMap: rough,
        roughness: 1,
        metalness: 0,
        color: spec.color,
      });
      material.normalScale = new THREE.Vector2(spec.normalScale, spec.normalScale);
      material.dithering = true;
      out[key] = material;
    } catch (err) {
      console.error(`[fungame/tps] 树皮贴图 ${key} 加载失败`, err);
      setState({ failed: [...state.failed, key] });
      out[key] = new THREE.MeshStandardMaterial({ color: spec.fallback, roughness: 0.94, metalness: 0 });
    }
  });
  const foliageTasks = (Object.keys(FOLIAGE_SPECS) as FoliageKey[]).map(async (key) => {
    const spec = FOLIAGE_SPECS[key];
    try {
      const [albedo, alpha] = await Promise.all([
        loadTexture(`models/nature/tex/${key}_albedo.jpg`, true, false, 4),
        loadTexture(`models/nature/tex/${key}_alpha.png`, false, false, 4),
      ]);
      const material = new THREE.MeshStandardMaterial({
        map: albedo,
        alphaMap: alpha,
        alphaTest: spec.alphaTest,
        side: THREE.DoubleSide,
        roughness: 0.84,
        metalness: 0,
        color: spec.color,
      });
      material.dithering = true;
      out[key] = material;
    } catch (err) {
      console.error(`[fungame/tps] 叶片贴图 ${key} 加载失败`, err);
      setState({ failed: [...state.failed, key] });
      out[key] = new THREE.MeshStandardMaterial({ color: spec.fallback, roughness: 0.9, metalness: 0, side: THREE.DoubleSide });
    }
  });
  await Promise.all([...barkTasks, ...foliageTasks]);
  out.shrub_core = new THREE.MeshStandardMaterial({ color: "#0c140b", roughness: 0.95, metalness: 0 });
  return out;
}

// ---------------------------------------------------------------- GLB → 按材质拆分的几何体

const gltfLoader = new GLTFLoader();

function splitModel(scene: THREE.Object3D, materials: Record<NatureMaterialKey, THREE.Material>): NaturePart[] {
  scene.updateMatrixWorld(true);
  const buckets = new Map<NatureMaterialKey, THREE.BufferGeometry[]>();
  scene.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    const source = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const name = source?.name as NatureMaterialKey | undefined;
    if (!name || !(name in materials)) return;
    // 统一转成非索引、只保留 position / normal / uv，才能合并成一种材质一个 InstancedMesh
    const geometry = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    geometry.applyMatrix4(mesh.matrixWorld);
    for (const attr of Object.keys(geometry.attributes)) {
      if (attr !== "position" && attr !== "normal" && attr !== "uv") geometry.deleteAttribute(attr);
    }
    const list = buckets.get(name) ?? [];
    list.push(geometry);
    buckets.set(name, list);
  });
  const parts: NaturePart[] = [];
  for (const [name, list] of buckets) {
    const merged = list.length === 1 ? list[0] : mergeGeometries(list);
    if (list.length > 1) for (const geometry of list) geometry.dispose();
    if (!merged) continue;
    parts.push({ geometry: merged, material: materials[name] });
  }
  return parts;
}

/** 开始预加载自然环境贴图与模型（幂等）。 */
export function preloadNatureAssets(): void {
  if (started) return;
  started = true;
  void (async () => {
    const materials = await buildMaterials();
    await Promise.all(
      NATURE_MODEL_KEYS.map(async (key) => {
        try {
          const gltf = await gltfLoader.loadAsync(asset(`models/nature/${key}.glb`));
          const parts = splitModel(gltf.scene, materials);
          setState({ models: { ...state.models, [key]: parts } });
        } catch (err) {
          console.error(`[fungame/tps] 自然环境模型 ${key} 加载失败`, err);
          setState({ failed: [...state.failed, key] });
        }
      }),
    );
    setState({ ready: true });
  })();
}

// ---------------------------------------------------------------- 实例化渲染

const noRaycast = (): void => {};

/** 把某个自然模型的全部同材质部件（树干 / 叶片 / 核心）各画成一个 InstancedMesh */
export function NatureInstances({
  model,
  instances,
  castShadow = false,
  receiveShadow = false,
}: {
  model: NatureModelKey;
  instances: NatureInstance[];
  castShadow?: boolean;
  receiveShadow?: boolean;
}) {
  const assets = useNatureAssets();
  const parts = assets.models[model];
  const refs = useRef<Array<THREE.InstancedMesh | null>>([]);

  useLayoutEffect(() => {
    if (!parts) return;
    parts.forEach((_, index) => {
      const mesh = refs.current[index];
      if (!mesh) return;
      instances.forEach((instance, i) => {
        mesh.setMatrixAt(i, instance.matrix);
        mesh.setColorAt(i, instance.tint);
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    });
  }, [parts, instances]);

  if (!parts || instances.length === 0) return null;
  return (
    <>
      {parts.map((part, index) => (
        <instancedMesh
          key={index}
          ref={(node) => {
            refs.current[index] = node;
          }}
          args={[part.geometry, part.material, instances.length]}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
          frustumCulled={false}
          raycast={noRaycast}
        />
      ))}
    </>
  );
}
