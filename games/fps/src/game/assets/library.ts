/**
 * FPS 模型资源库：敌人模型由本地 ComfyUI（Pixal3D）生成基础网格，枪械与子弹由
 * ComfyUI（z_image_turbo 概念图 → Trellis2）重建网格，再经 Blender 归一化、合成涂装 /
 * 绑定骨骼并烘焙关键帧动画后导出为 GLB（public/models）。
 * 场景道具（吊灯 / 水泥路障 / 叉车）同为由 z_image_turbo 概念图经 Trellis2 重建，
 * 按真实米制归一化并设定原点后导出。
 * 这里统一异步预加载，并通过 useModelLibrary() 以外部 store 形式通知组件刷新。
 */
import { useSyncExternalStore } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { asset } from "./asset";

export type ActorKey = "grunt" | "runner" | "marksman" | "foreman" | "warden";
export type PropKey = "pistol" | "rifle" | "shotgun" | "slug" | "fireball";
export type WorldPropKey = "lamp" | "barrier" | "forklift";

export const ACTOR_KEYS: ActorKey[] = ["grunt", "runner", "marksman", "foreman", "warden"];
export const PROP_KEYS: PropKey[] = ["pistol", "rifle", "shotgun", "slug", "fireball"];
export const WORLD_PROP_KEYS: WorldPropKey[] = ["lamp", "barrier", "forklift"];

/** 自发光强度：让烘焙贴图里的橙色灯带在 Bloom 下更醒目 */
const ACTOR_GLOW: Record<ActorKey, number> = {
  grunt: 0.24,
  runner: 0.24,
  marksman: 0.28,
  foreman: 0.3,
  warden: 0.36,
};

export interface ActorAsset {
  key: ActorKey;
  /** 归一化模板：脚底 y=0、身高 1、正面 +Z */
  template: THREE.Object3D;
  clips: Map<string, THREE.AnimationClip>;
  material: THREE.MeshStandardMaterial;
  radius: number;
  glow: number;
}

export interface PropAsset {
  key: PropKey;
  /** 归一化模板：bbox 居中；枪械枪口朝 -Z，子弹弹头朝 +Z */
  template: THREE.Object3D;
  size: THREE.Vector3;
  /** 首个网格的烘焙贴图 */
  map: THREE.Texture | null;
  /** 首个网格的 PBR 材质（已调低金属度） */
  material: THREE.MeshStandardMaterial;
}

export interface ModelLibrary {
  ready: boolean;
  actors: Partial<Record<ActorKey, ActorAsset>>;
  props: Partial<Record<PropKey, PropAsset>>;
  world: Partial<Record<WorldPropKey, WorldPropAsset>>;
  failed: string[];
}

export interface WorldPropAsset {
  key: WorldPropKey;
  /** 已按真实米制归一化并烘焙到原点的模板：灯具原点在吊杆顶端，路障 / 叉车原点在底面中心 */
  template: THREE.Object3D;
  size: THREE.Vector3;
}

let state: ModelLibrary = { ready: false, actors: {}, props: {}, world: {}, failed: [] };
const listeners = new Set<() => void>();
let started = false;

function setState(patch: Partial<ModelLibrary>): void {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const getSnapshot = (): ModelLibrary => state;

/** 订阅模型资源库状态（加载完成 / 单个模型就绪时触发重渲染） */
export function useModelLibrary(): ModelLibrary {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/** 非 React 场景下读取当前资源（如特效池初始化） */
export function getModelLibrary(): ModelLibrary {
  return state;
}

/** 覆盖烘焙贴图材质：默认压低金属度、加少量自发光，避免无环境贴图时发黑；
 *  写实涂装的枪械可放宽金属度/粗糙度上限以获得钢件高光 */
export function tuneBakedMaterial(
  material: THREE.MeshStandardMaterial,
  glow: number,
  limits?: { maxMetalness?: number; minRoughness?: number },
): THREE.MeshStandardMaterial {
  const mat = material.clone();
  mat.side = THREE.FrontSide;
  mat.metalness = Math.min(mat.metalness ?? 0, limits?.maxMetalness ?? 0.2);
  mat.roughness = Math.max(mat.roughness ?? 0.7, limits?.minRoughness ?? 0.55);
  mat.dithering = true;
  if (mat.map) {
    mat.map.colorSpace = THREE.SRGBColorSpace;
    mat.emissiveMap = mat.map;
    mat.emissive = new THREE.Color("#ffffff");
    mat.emissiveIntensity = glow;
  }
  mat.needsUpdate = true;
  return mat;
}

function firstStandardMaterial(root: THREE.Object3D): THREE.MeshStandardMaterial | null {
  let found: THREE.MeshStandardMaterial | null = null;
  root.traverse((obj) => {
    if (found) return;
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const src = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    if ((src as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
      found = src as THREE.MeshStandardMaterial;
    }
  });
  return found;
}

function normalizeClipName(name: string): string {
  return name.split("|").pop()!.trim().toLowerCase();
}

const loader = new GLTFLoader();

async function loadActor(key: ActorKey): Promise<ActorAsset> {
  const gltf = await loader.loadAsync(asset(`models/${key}.glb`));
  const template = gltf.scene;
  template.updateMatrixWorld(true);
  const srcMat = firstStandardMaterial(template);
  if (!srcMat) throw new Error(`模型 ${key} 缺少 PBR 材质`);
  const glow = ACTOR_GLOW[key];
  const material = tuneBakedMaterial(srcMat, glow);
  template.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.frustumCulled = false;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
  });
  const box = new THREE.Box3().setFromObject(template);
  const size = new THREE.Vector3();
  box.getSize(size);
  const clips = new Map<string, THREE.AnimationClip>();
  for (const clip of gltf.animations) clips.set(normalizeClipName(clip.name), clip);
  return {
    key,
    template,
    clips,
    material,
    radius: Math.max(size.x, size.z) * 0.5,
    glow,
  };
}

async function loadProp(key: PropKey): Promise<PropAsset> {
  const gltf = await loader.loadAsync(asset(`models/${key}.glb`));
  const template = gltf.scene;
  template.updateMatrixWorld(true);
  const srcMat = firstStandardMaterial(template);
  if (!srcMat) throw new Error(`模型 ${key} 缺少 PBR 材质`);
  // 枪械贴图为独立的 albedo / ORM（AO·粗糙度·金属度）/ 法线三张图：
  // 保留 glTF 默认的 metallicFactor/roughnessFactor=1，让金属度与粗糙度完全由 ORM 贴图逐像素决定
  // （哑光聚合物 ≈ 0.1 金属度 / 0.65 粗糙度，磨亮钢件更高），自发光压低避免发灰
  const isGun = key === "pistol" || key === "rifle" || key === "shotgun";
  const material = tuneBakedMaterial(
    srcMat,
    isGun ? 0.06 : 0.12,
    isGun ? { maxMetalness: 1, minRoughness: 0.3 } : undefined,
  );
  template.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.frustumCulled = false;
    if (Array.isArray(mesh.material)) mesh.material = mesh.material.map(() => material);
    else mesh.material = material;
  });
  const box = new THREE.Box3().setFromObject(template);
  const size = new THREE.Vector3();
  box.getSize(size);
  return {
    key,
    template,
    size,
    map: srcMat.map ?? material.map ?? null,
    material,
  };
}

/** 场景道具材质：Trellis2 烘焙的 PBR 贴图（albedo / metallic-roughness / normal）。
 *  场景没有环境贴图，金属度全开会让钢件发黑，因此压低金属度上限；其余交给贴图。 */
function tuneWorldMaterial(material: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  const mat = material.clone();
  mat.side = THREE.FrontSide;
  mat.metalness = Math.min(mat.metalness ?? 0, 0.35);
  mat.dithering = true;
  mat.needsUpdate = true;
  return mat;
}

async function loadWorldProp(key: WorldPropKey): Promise<WorldPropAsset> {
  const gltf = await loader.loadAsync(asset(`models/${key}.glb`));
  const template = gltf.scene;
  template.updateMatrixWorld(true);
  const tuned = new Map<THREE.MeshStandardMaterial, THREE.MeshStandardMaterial>();
  template.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const next = list.map((src) => {
      const std = src as THREE.MeshStandardMaterial;
      if (!std.isMeshStandardMaterial) return src;
      let mat = tuned.get(std);
      if (!mat) {
        mat = tuneWorldMaterial(std);
        tuned.set(std, mat);
      }
      return mat;
    });
    mesh.material = Array.isArray(mesh.material) ? next : next[0];
  });
  const box = new THREE.Box3().setFromObject(template);
  const size = new THREE.Vector3();
  box.getSize(size);
  return { key, template, size };
}

/** 开始预加载全部模型（幂等）。在 App 挂载时调用一次即可。 */
export function preloadModelLibrary(): void {
  if (started) return;
  started = true;
  const tasks: Promise<void>[] = [];
  for (const key of WORLD_PROP_KEYS) {
    tasks.push(
      loadWorldProp(key)
        .then((assetData) => {
          setState({ world: { ...state.world, [key]: assetData } });
        })
        .catch((err) => {
          console.error(`[fungame/fps] 场景模型 ${key} 加载失败`, err);
          setState({ failed: [...state.failed, `world:${key}`] });
        }),
    );
  }
  for (const key of ACTOR_KEYS) {
    tasks.push(
      loadActor(key)
        .then((assetData) => {
          setState({ actors: { ...state.actors, [key]: assetData } });
        })
        .catch((err) => {
          console.error(`[fungame/fps] 敌人模型 ${key} 加载失败`, err);
          setState({ failed: [...state.failed, key] });
        }),
    );
  }
  for (const key of PROP_KEYS) {
    tasks.push(
      loadProp(key)
        .then((assetData) => {
          setState({ props: { ...state.props, [key]: assetData } });
        })
        .catch((err) => {
          console.error(`[fungame/fps] 道具模型 ${key} 加载失败`, err);
          setState({ failed: [...state.failed, key] });
        }),
    );
  }
  void Promise.all(tasks).then(() => setState({ ready: true }));
}
