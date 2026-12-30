/** 资产路径与模型克隆工具：GLB、楼层贴图与主视觉。 */
import { useGLTF, useTexture } from "@react-three/drei";
import { useMemo } from "react";
import * as THREE from "three";
import { clone as cloneSkeleton } from "three/examples/jsm/utils/SkeletonUtils.js";

const BASE = import.meta.env.BASE_URL || "/";

export const MODELS = {
  ranger: `${BASE}models/ranger.glb`,
  pulse_rifle: `${BASE}models/pulse_rifle.glb`,
  scatter_shotgun: `${BASE}models/scatter_shotgun.glb`,
  rail_sniper: `${BASE}models/rail_sniper.glb`,
  striker: `${BASE}models/striker.glb`,
  gunner: `${BASE}models/gunner.glb`,
  bulwark: `${BASE}models/bulwark.glb`,
  wisp: `${BASE}models/wisp.glb`,
  crawler: `${BASE}models/crawler.glb`,
  sentinel: `${BASE}models/sentinel.glb`,
  reaper: `${BASE}models/reaper.glb`,
  core: `${BASE}models/core.glb`,
  crate: `${BASE}models/crate.glb`,
  reactor: `${BASE}models/reactor.glb`,
  portal: `${BASE}models/portal.glb`,
  terminal: `${BASE}models/terminal.glb`,
  data_chip: `${BASE}models/data_chip.glb`,
  med_canister: `${BASE}models/med_canister.glb`,
} as const;

export type ModelName = keyof typeof MODELS;

export const TEX = {
  floor: `${BASE}tex/tex_f1_floor.jpg`,
  wall: `${BASE}tex/tex_f1_wall.jpg`,
  floor2: `${BASE}tex/tex_f2_floor.jpg`,
  wall2: `${BASE}tex/tex_f2_wall.jpg`,
  floor3: `${BASE}tex/tex_f3_floor.jpg`,
  wall3: `${BASE}tex/tex_f3_wall.jpg`,
  keyart: `${BASE}art/keyart.jpg`,
} as const;

/** 模型导出朝向修正：Blender 四向渲染确认角色正面朝 glTF +Z，先绕 Y 转 π 让其面向 -Z，游戏内 rotation.y = yaw 即可。武器在各自 view.yaw 里单独旋转。 */
export const MODEL_YAW: Record<ModelName, number> = {
  ranger: Math.PI,
  pulse_rifle: 0,
  scatter_shotgun: 0,
  rail_sniper: 0,
  striker: Math.PI,
  gunner: Math.PI,
  bulwark: Math.PI,
  wisp: Math.PI,
  crawler: Math.PI,
  sentinel: Math.PI,
  reaper: Math.PI,
  core: Math.PI,
  crate: 0,
  reactor: 0,
  portal: 0,
  terminal: 0,
  data_chip: 0,
  med_canister: 0,
};

export function preloadAll(): void {
  for (const p of Object.values(MODELS)) useGLTF.preload(p);
  for (const p of Object.values(TEX)) useTexture.preload(p);
}

/** 克隆 GLB 场景（几何共享、材质可选复制），并开启阴影；按 MODEL_YAW 修正朝向。 */
export function cloneModel(name: ModelName, source: THREE.Object3D, cloneMaterials = false): THREE.Group {
  const root = source.clone(true) as THREE.Group;
  root.rotation.y = MODEL_YAW[name];
  root.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      if (cloneMaterials) {
        o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone();
      }
    }
  });
  return root;
}

/** 克隆带骨骼蒙皮的 GLB（SkeletonUtils.clone 会重建骨骼绑定关系；直接 Object3D.clone 会导致蒙皮错位），并按 MODEL_YAW 修正朝向。 */
export function cloneSkinnedModel(name: ModelName, source: THREE.Object3D, cloneMaterials = false): THREE.Group {
  const root = cloneSkeleton(source) as THREE.Group;
  root.rotation.y = MODEL_YAW[name];
  root.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      if (o instanceof THREE.SkinnedMesh) o.frustumCulled = false;
      if (cloneMaterials) {
        o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone();
      }
    }
  });
  return root;
}

export function useModel(name: ModelName): THREE.Group {
  const { scene } = useGLTF(MODELS[name]);
  return useMemo(() => cloneModel(name, scene), [name, scene]);
}
