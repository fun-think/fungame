import { useSyncExternalStore, useMemo } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { asset } from "../../asset";
import type { ModelProp, VillaPropKey } from "../arenaData";

/**
 * 别墅道具模型库：由本地 ComfyUI（z_image_turbo 概念图 → Trellis2 重建网格）生成，
 * 再经 Blender 归一化到真实米制（原点在底面中心、正面朝 +Z），导出到 public/models/villa/。
 * 异步预加载，通过 useVillaModels() 通知组件刷新；未加载完成时渲染占位方块。
 */
export const VILLA_PROP_KEYS: VillaPropKey[] = [
  "sofa",
  "dining_table",
  "bookcase",
  "fridge",
  "barrel",
  "crate",
  "bench",
  "garden_lamp",
  "bed",
  "wrecked_car",
];

/** 颜色压暗系数：白家电 / 浅色布艺在夜景里不至于过曝 */
const MODEL_TINT: Partial<Record<VillaPropKey, number>> = {
  fridge: 0.8,
  sofa: 0.84,
  bed: 0.86,
};

interface VillaModelsState {
  ready: boolean;
  templates: Partial<Record<VillaPropKey, THREE.Object3D>>;
  failed: string[];
}

let state: VillaModelsState = { ready: false, templates: {}, failed: [] };
const listeners = new Set<() => void>();
let started = false;

function setState(patch: Partial<VillaModelsState>): void {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const getSnapshot = (): VillaModelsState => state;

export function useVillaModels(): VillaModelsState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

function tuneModel(root: THREE.Object3D, key: VillaPropKey): void {
  const tint = MODEL_TINT[key];
  root.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const raw of materials) {
      const mat = raw as THREE.MeshStandardMaterial;
      if (!mat.isMeshStandardMaterial) continue;
      mat.metalness = Math.min(mat.metalness ?? 0, 0.15);
      mat.roughness = Math.max(mat.roughness ?? 0.6, 0.55);
      if (mat.map) {
        mat.map.colorSpace = THREE.SRGBColorSpace;
        mat.map.anisotropy = 8;
        mat.emissiveMap = mat.map;
        mat.emissive = new THREE.Color("#ffffff");
        mat.emissiveIntensity = 0.05;
      }
      if (tint) mat.color.multiplyScalar(tint);
      mat.side = THREE.FrontSide;
      mat.needsUpdate = true;
    }
  });
}

const loader = new GLTFLoader();

export function preloadVillaModels(): void {
  if (started) return;
  started = true;
  const tasks = VILLA_PROP_KEYS.map((key) =>
    loader
      .loadAsync(asset(`models/villa/${key}.glb`))
      .then((gltf) => {
        tuneModel(gltf.scene, key);
        setState({ templates: { ...state.templates, [key]: gltf.scene } });
      })
      .catch((err) => {
        console.error(`[fungame/tps] 别墅道具模型 ${key} 加载失败`, err);
        setState({ failed: [...state.failed, key] });
      }),
  );
  void Promise.all(tasks).then(() => setState({ ready: true }));
}

function FallbackBox({ prop }: { prop: ModelProp }) {
  const [w, h, d] = prop.size;
  return (
    <mesh position={[prop.x, (prop.y ?? 0) + h / 2, prop.z]} castShadow receiveShadow>
      <boxGeometry args={[w, h, d]} />
      <meshStandardMaterial color="#4d453b" roughness={0.92} metalness={0.02} />
    </mesh>
  );
}

/** 单个道具实例：克隆模板（几何体与材质共享），未加载时显示占位方块 */
export function VillaModelProp({ prop }: { prop: ModelProp }) {
  const models = useVillaModels();
  const template = models.templates[prop.model];
  const object = useMemo(() => (template ? template.clone(true) : null), [template]);
  if (!object) return <FallbackBox prop={prop} />;
  return <primitive object={object} position={[prop.x, prop.y ?? 0, prop.z]} rotation={[0, prop.rotY, 0]} />;
}
