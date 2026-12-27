import { Color, MeshStandardMaterial, Vector2 } from "three";
import {
  WORLD_SURFACE_KEYS,
  WORLD_WINDOW_KEYS,
  type WorldSurfaceKey,
  type WorldTextureKey,
  type WorldTextureSet,
} from "../assets/worldTextures";

/**
 * 场景 PBR 材质集合。反射率 / 法线 / 粗糙度全部来自 ComfyUI 生成并后处理的贴图
 * （public/world/），这里只指定各表面的金属度、法线强度等风格参数；
 * 贴图重复次数由几何体的世界米制 UV 决定（见 world/geometry.ts）。
 */
export interface WorldMaterials {
  floor: MeshStandardMaterial;
  hazard: MeshStandardMaterial;
  wall: MeshStandardMaterial;
  ceiling: MeshStandardMaterial;
  containerBlue: MeshStandardMaterial;
  containerRed: MeshStandardMaterial;
  containerGreen: MeshStandardMaterial;
  pillar: MeshStandardMaterial;
  barrierConcrete: MeshStandardMaterial;
  crateWood: MeshStandardMaterial;
  metalPlate: MeshStandardMaterial;
  doorShutter: MeshStandardMaterial;
  /** 10 扇厂房窗各自的夜景材质（顺序与 WORLD_WINDOW_KEYS 一致） */
  windows: MeshStandardMaterial[];
}

type MaterialKey = keyof WorldMaterials;
type SurfaceTarget = Exclude<MaterialKey, "windows">;

const SURFACE_SPECS: Record<
  WorldSurfaceKey,
  { target: SurfaceTarget; metalness: number; normalScale: number; color?: string }
> = {
  floor_concrete: { target: "floor", metalness: 0.03, normalScale: 1.0, color: "#a3a5a3" },
  floor_hazard: { target: "hazard", metalness: 0.06, normalScale: 0.7 },
  wall_corrugated: { target: "wall", metalness: 0.28, normalScale: 1.1 },
  ceiling_panel: { target: "ceiling", metalness: 0.3, normalScale: 1.0 },
  container_blue: { target: "containerBlue", metalness: 0.32, normalScale: 1.1 },
  container_red: { target: "containerRed", metalness: 0.32, normalScale: 1.1 },
  container_green: { target: "containerGreen", metalness: 0.32, normalScale: 1.1 },
  pillar_steel: { target: "pillar", metalness: 0.45, normalScale: 0.9 },
  barrier_concrete: { target: "barrierConcrete", metalness: 0.02, normalScale: 0.9, color: "#b0b2af" },
  crate_wood: { target: "crateWood", metalness: 0.02, normalScale: 0.9, color: "#b4b8bc" },
  metal_plate: { target: "metalPlate", metalness: 0.5, normalScale: 1.0 },
};

function surfaceMaterial(
  set: WorldTextureSet,
  spec: { metalness: number; normalScale: number; color?: string },
): MeshStandardMaterial {
  const material = new MeshStandardMaterial({
    map: set.albedo,
    normalMap: set.normal,
    roughnessMap: set.rough,
    // roughnessMap 存在时最终粗糙度 = roughness × 贴图 G 通道，保持 1 让贴图直接决定
    roughness: 1,
    metalness: spec.metalness,
    color: spec.color ?? "#ffffff",
  });
  if (material.normalMap) {
    material.normalScale = new Vector2(spec.normalScale, spec.normalScale);
  }
  material.dithering = true;
  return material;
}

function featureMaterial(
  set: WorldTextureSet,
  spec: { metalness: number; roughness: number; normalScale?: number; emissive?: number },
): MeshStandardMaterial {
  const material = new MeshStandardMaterial({
    map: set.albedo,
    normalMap: set.normal,
    roughness: spec.roughness,
    metalness: spec.metalness,
  });
  if (material.normalMap && spec.normalScale) {
    material.normalScale = new Vector2(spec.normalScale, spec.normalScale);
  }
  if (spec.emissive) {
    // 夜景窗玻璃：让深蓝夜色在 Bloom 下微微发亮
    material.emissiveMap = set.albedo;
    material.emissive = new Color("#ffffff");
    material.emissiveIntensity = spec.emissive;
  }
  material.dithering = true;
  return material;
}

/** 所有场景贴图就绪后构建全部材质；任一贴图缺失时返回 null（场景回退到程序化 Canvas 贴图） */
export function buildWorldMaterials(
  textures: Partial<Record<WorldTextureKey, WorldTextureSet>>,
): WorldMaterials | null {
  for (const key of WORLD_SURFACE_KEYS) {
    if (!textures[key]) return null;
  }
  const shutter = textures.door_shutter;
  if (!shutter) return null;
  for (const key of WORLD_WINDOW_KEYS) {
    if (!textures[key]) return null;
  }

  const out = {} as WorldMaterials;
  for (const key of WORLD_SURFACE_KEYS) {
    const spec = SURFACE_SPECS[key];
    out[spec.target] = surfaceMaterial(textures[key] as WorldTextureSet, spec);
  }
  out.doorShutter = featureMaterial(shutter, { metalness: 0.55, roughness: 1, normalScale: 0.9 });
  // 每扇窗使用一张不同的夜景贴图，带低强度自发光让夜色在 Bloom 下微微发亮
  out.windows = WORLD_WINDOW_KEYS.map((key) =>
    featureMaterial(textures[key] as WorldTextureSet, { metalness: 0.05, roughness: 0.35, emissive: 0.32 }),
  );
  return out;
}
