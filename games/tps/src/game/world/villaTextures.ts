import { useSyncExternalStore } from "react";
import {
  CanvasTexture,
  ClampToEdgeWrapping,
  Color,
  DoubleSide,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshStandardMaterial,
  NoColorSpace,
  RepeatWrapping,
  SRGBColorSpace,
  TextureLoader,
  Vector2,
  type Texture,
} from "three";
import { asset } from "../../asset";

/**
 * 废弃别墅场景贴图（public/world/）：由本地 ComfyUI（z_image_turbo）生成原始材质图，
 * 再经离线脚本无缝化并由亮度派生法线 / 粗糙度贴图后导出为 JPEG。
 * 可平铺表面为一组 albedo + normal + rough；双开门是一整张特写贴图；4 张夜景破窗贴图用作二层假窗。
 */
export type VillaSurfaceKey =
  | "villa_plaster"
  | "villa_brick"
  | "roof_tiles"
  | "yard_ground"
  | "driveway"
  | "floor_wood"
  | "floor_tiles"
  | "wall_interior"
  | "concrete"
  | "rust_metal"
  | "ceiling_plaster";

export const VILLA_SURFACE_KEYS: VillaSurfaceKey[] = [
  "villa_plaster",
  "villa_brick",
  "roof_tiles",
  "yard_ground",
  "driveway",
  "floor_wood",
  "floor_tiles",
  "wall_interior",
  "concrete",
  "rust_metal",
  "ceiling_plaster",
];

export const VILLA_WINDOW_KEYS = ["villa_window_1", "villa_window_2", "villa_window_3", "villa_window_4"] as const;

export type VillaFeatureKey = "door_wood" | (typeof VILLA_WINDOW_KEYS)[number];

export interface VillaTextureSet {
  albedo: Texture;
  normal: Texture | null;
  rough: Texture | null;
}

interface VillaTextureState {
  ready: boolean;
  textures: Partial<Record<VillaSurfaceKey | VillaFeatureKey, VillaTextureSet>>;
  failed: string[];
}

let state: VillaTextureState = { ready: false, textures: {}, failed: [] };
const listeners = new Set<() => void>();
let started = false;

function setState(patch: Partial<VillaTextureState>): void {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const getSnapshot = (): VillaTextureState => state;

/** 订阅场景 PBR 贴图加载状态（加载完成后触发重渲染） */
export function useVillaTextures(): VillaTextureState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

const loader = new TextureLoader();

function configure(texture: Texture, srgb: boolean, repeat: boolean, anisotropy: number): Texture {
  texture.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
  texture.wrapS = repeat ? RepeatWrapping : ClampToEdgeWrapping;
  texture.wrapT = repeat ? RepeatWrapping : ClampToEdgeWrapping;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = anisotropy;
  return texture;
}

/** 开始预加载全部别墅场景贴图（幂等）。 */
export function preloadVillaTextures(): void {
  if (started) return;
  started = true;
  const tasks: Promise<void>[] = [];

  const loadSet = (key: VillaSurfaceKey | VillaFeatureKey, repeat: boolean, withMaps: boolean) => {
    const albedo = loader.loadAsync(asset(`world/${key}_albedo.jpg`)).then((t) => configure(t, true, repeat, 8));
    const normal = withMaps
      ? loader.loadAsync(asset(`world/${key}_normal.jpg`)).then((t) => configure(t, false, repeat, 4))
      : Promise.resolve(null);
    const rough = withMaps
      ? loader.loadAsync(asset(`world/${key}_rough.jpg`)).then((t) => configure(t, false, repeat, 4))
      : Promise.resolve(null);
    tasks.push(
      Promise.all([albedo, normal, rough])
        .then(([a, n, r]) => {
          setState({ textures: { ...state.textures, [key]: { albedo: a, normal: n, rough: r } } });
        })
        .catch((err) => {
          console.error(`[fungame/tps] 场景贴图 ${key} 加载失败`, err);
          setState({ failed: [...state.failed, key] });
        }),
    );
  };

  for (const key of VILLA_SURFACE_KEYS) loadSet(key, true, true);
  loadSet("door_wood", false, true);
  for (const key of VILLA_WINDOW_KEYS) loadSet(key, false, false);

  void Promise.all(tasks).then(() => setState({ ready: true }));
}

export interface VillaMaterials {
  plaster: MeshStandardMaterial;
  brick: MeshStandardMaterial;
  roofTiles: MeshStandardMaterial;
  yardGround: MeshStandardMaterial;
  driveway: MeshStandardMaterial;
  floorWood: MeshStandardMaterial;
  floorTiles: MeshStandardMaterial;
  wallInterior: MeshStandardMaterial;
  concrete: MeshStandardMaterial;
  rustMetal: MeshStandardMaterial;
  ceilingPlaster: MeshStandardMaterial;
  doorWood: MeshStandardMaterial;
  darkWood: MeshStandardMaterial;
  glass: MeshStandardMaterial;
  windows: MeshStandardMaterial[];
}

type SurfaceTarget =
  | "plaster"
  | "brick"
  | "roofTiles"
  | "yardGround"
  | "driveway"
  | "floorWood"
  | "floorTiles"
  | "wallInterior"
  | "concrete"
  | "rustMetal"
  | "ceilingPlaster";

const SURFACE_SPECS: Record<
  VillaSurfaceKey,
  { target: SurfaceTarget; metalness: number; normalScale: number; color?: string }
> = {
  villa_plaster: { target: "plaster", metalness: 0.02, normalScale: 1.1, color: "#d9d4c8" },
  villa_brick: { target: "brick", metalness: 0.02, normalScale: 1.4, color: "#d6cfc6" },
  roof_tiles: { target: "roofTiles", metalness: 0.04, normalScale: 1.6, color: "#d2cec8" },
  yard_ground: { target: "yardGround", metalness: 0.0, normalScale: 1.2, color: "#b9b4a8" },
  driveway: { target: "driveway", metalness: 0.02, normalScale: 1.2, color: "#c9c9c9" },
  floor_wood: { target: "floorWood", metalness: 0.03, normalScale: 1.1, color: "#cdbfae" },
  floor_tiles: { target: "floorTiles", metalness: 0.06, normalScale: 0.9, color: "#cfcac0" },
  wall_interior: { target: "wallInterior", metalness: 0.0, normalScale: 0.9, color: "#c8c0b0" },
  concrete: { target: "concrete", metalness: 0.02, normalScale: 1.1, color: "#c4c2bc" },
  rust_metal: { target: "rustMetal", metalness: 0.45, normalScale: 1.2, color: "#d8d2cc" },
  ceiling_plaster: { target: "ceilingPlaster", metalness: 0.0, normalScale: 1.0, color: "#b9b2a4" },
};

function surfaceMaterial(set: VillaTextureSet, spec: { metalness: number; normalScale: number; color?: string }): MeshStandardMaterial {
  const material = new MeshStandardMaterial({
    map: set.albedo,
    normalMap: set.normal,
    roughnessMap: set.rough,
    roughness: 1,
    metalness: spec.metalness,
    color: spec.color ?? "#ffffff",
  });
  if (material.normalMap) material.normalScale = new Vector2(spec.normalScale, spec.normalScale);
  material.dithering = true;
  return material;
}

/** 所有场景贴图就绪后构建全部材质；任一贴图缺失时返回 null（场景回退到程序化贴图） */
export function buildVillaMaterials(textures: Partial<Record<VillaSurfaceKey | VillaFeatureKey, VillaTextureSet>>): VillaMaterials | null {
  for (const key of VILLA_SURFACE_KEYS) {
    if (!textures[key]) return null;
  }
  const door = textures.door_wood;
  if (!door) return null;
  for (const key of VILLA_WINDOW_KEYS) {
    if (!textures[key]) return null;
  }

  const out = {} as VillaMaterials;
  for (const key of VILLA_SURFACE_KEYS) {
    const spec = SURFACE_SPECS[key];
    out[spec.target] = surfaceMaterial(textures[key] as VillaTextureSet, spec);
  }

  out.doorWood = surfaceMaterial(door, { metalness: 0.02, normalScale: 1.0, color: "#e8e2da" });

  const woodSet = textures.floor_wood as VillaTextureSet;
  out.darkWood = new MeshStandardMaterial({
    map: woodSet.albedo,
    normalMap: woodSet.normal,
    roughnessMap: woodSet.rough,
    roughness: 1,
    metalness: 0.02,
    color: new Color("#5e4a36"),
  });
  if (out.darkWood.normalMap) out.darkWood.normalScale = new Vector2(0.6, 0.6);
  out.darkWood.dithering = true;

  out.glass = new MeshStandardMaterial({
    color: "#0d1a26",
    roughness: 0.08,
    metalness: 0.55,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    side: DoubleSide,
  });

  out.windows = VILLA_WINDOW_KEYS.map((key) => {
    const set = textures[key] as VillaTextureSet;
    const material = new MeshStandardMaterial({
      map: set.albedo,
      emissiveMap: set.albedo,
      emissive: new Color("#ffffff"),
      emissiveIntensity: 0.42,
      color: new Color("#4a4a4a"),
      roughness: 0.5,
      metalness: 0.05,
    });
    material.dithering = true;
    return material;
  });
  return out;
}

/** 贴图加载失败时的程序化回退材质（颜色 + 简单噪声），保证场景仍可游玩 */
function fallbackTexture(base: string, contrast: number, seed: number): CanvasTexture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, size, size);
    let state = seed >>> 0;
    const rand = (): number => {
      state = (state * 1664525 + 1013904223) >>> 0;
      return state / 4294967296;
    };
    for (let i = 0; i < 2600; i += 1) {
      const shade = rand() > 0.5 ? 255 : 0;
      ctx.fillStyle = `rgba(${shade},${shade},${shade},${(rand() * contrast).toFixed(3)})`;
      ctx.fillRect(rand() * size, rand() * size, 1 + rand() * 3, 1 + rand() * 3);
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  return texture;
}

function fallbackMat(base: string, contrast: number, seed: number, metalness: number, roughness: number): MeshStandardMaterial {
  const map = fallbackTexture(base, contrast, seed);
  return new MeshStandardMaterial({ map, metalness, roughness, color: "#ffffff" });
}

export function createFallbackVillaMaterials(): VillaMaterials {
  const windowFallback = (): MeshStandardMaterial =>
    new MeshStandardMaterial({
      color: "#101b2b",
      emissive: "#16263c",
      emissiveIntensity: 0.7,
      roughness: 0.42,
      metalness: 0.1,
    });
  return {
    plaster: fallbackMat("#b8b0a0", 0.07, 11, 0.02, 0.92),
    brick: fallbackMat("#8b4b37", 0.16, 12, 0.02, 0.9),
    roofTiles: fallbackMat("#4b403d", 0.14, 13, 0.04, 0.85),
    yardGround: fallbackMat("#5c5437", 0.16, 14, 0.0, 0.95),
    driveway: fallbackMat("#3b3d40", 0.1, 15, 0.02, 0.86),
    floorWood: fallbackMat("#5b4431", 0.1, 16, 0.03, 0.66),
    floorTiles: fallbackMat("#9a968b", 0.22, 17, 0.06, 0.5),
    wallInterior: fallbackMat("#b4aa90", 0.08, 18, 0.0, 0.9),
    concrete: fallbackMat("#8e8c86", 0.09, 19, 0.02, 0.9),
    rustMetal: fallbackMat("#6b4326", 0.16, 20, 0.4, 0.68),
    ceilingPlaster: fallbackMat("#a8a193", 0.07, 21, 0.0, 0.94),
    doorWood: fallbackMat("#463024", 0.08, 22, 0.02, 0.74),
    darkWood: fallbackMat("#3b2d21", 0.1, 23, 0.02, 0.7),
    glass: new MeshStandardMaterial({
      color: "#0d1a26",
      roughness: 0.08,
      metalness: 0.55,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      side: DoubleSide,
    }),
    windows: VILLA_WINDOW_KEYS.map(windowFallback),
  };
}
