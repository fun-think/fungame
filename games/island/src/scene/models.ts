/** GLB 模型资源：敌方角色与第一人称武器 / 燃烧瓶视图模型。
 *  敌方角色由 Human Soldier Animations 2.0 FREE（Kevin Iglesias）的模型与动作烘焙而来；
 *  第一人称武器 / 燃烧瓶由本地 ComfyUI 生成（Z-Image 概念图 → TRELLIS.2 重建 → HyMotion 动作）。 */
import { useLoader } from "@react-three/fiber";
import { useMemo } from "react";
import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import type { EnemyType } from "../game/types";

export const MODELS = {
  deagle: "models/fp_deagle.glb",
  m4a1s: "models/fp_m4a1s.glb",
  scorpion: "models/fp_scorpion.glb",
  uzi: "models/fp_uzi.glb",
  molotov: "models/fp_molotov.glb",
  soldierGreen: "models/soldier_green.glb",
  soldierTan: "models/soldier_tan.glb",
  soldierNavy: "models/soldier_navy.glb",
  heavy: "models/heavy.glb",
  sniper: "models/sniper.glb",
  boss: "models/boss.glb",
} as const;

export type ModelKey = keyof typeof MODELS;

export const ALL_MODELS: ModelKey[] = [
  "deagle",
  "m4a1s",
  "scorpion",
  "uzi",
  "molotov",
  "soldierGreen",
  "soldierTan",
  "soldierNavy",
  "heavy",
  "sniper",
  "boss",
];

/** 各敌人类型可用的角色模型（黑鳍帮巡逻兵 / 重装兵 / 狙击手 / 军阀铁鲨） */
export const ENEMY_MODELS: Record<EnemyType, ModelKey[]> = {
  militia: ["soldierGreen", "soldierTan", "soldierNavy"],
  heavy: ["heavy"],
  sniper: ["sniper"],
  boss: ["boss"],
};

export function assetUrl(path: string): string {
  const base = (import.meta.env.BASE_URL || "/").replace(/\/?$/, "/");
  return `${base}${path.replace(/^\/+/, "")}`;
}

function configure(loader: GLTFLoader): void {
  loader.setMeshoptDecoder(MeshoptDecoder);
}

/** 加载全部模型（挂起直到全部就绪；之后由 R3F 缓存复用） */
export function useAllModels(): Record<ModelKey, GLTF> {
  const urls = useMemo(() => ALL_MODELS.map((k) => assetUrl(MODELS[k])), []);
  const gltfs = useLoader(GLTFLoader, urls, configure);
  return useMemo(() => {
    const out = {} as Record<ModelKey, GLTF>;
    ALL_MODELS.forEach((k, i) => {
      out[k] = gltfs[i];
    });
    return out;
  }, [gltfs]);
}

/** 把 glTF 模型转成受场景光照影响的 Standard 材质，可选着色。 */
export function prepareBody(root: THREE.Object3D, tint: number | null, roughness = 0.86, metalness = 0.02): THREE.MeshStandardMaterial[] {
  const mats: THREE.MeshStandardMaterial[] = [];
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const src = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
    const m = new THREE.MeshStandardMaterial({
      map: src.map ?? null,
      color: tint ?? 0xffffff,
      roughness,
      metalness,
      emissive: new THREE.Color(0xff5a2a),
      emissiveIntensity: 0,
    });
    mesh.material = m;
    mesh.castShadow = true;
    mesh.receiveShadow = false;
    if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) mesh.frustumCulled = false;
    mats.push(m);
  });
  return mats;
}
