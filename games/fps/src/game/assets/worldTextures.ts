import { useSyncExternalStore } from "react";
import {
  ClampToEdgeWrapping,
  LinearFilter,
  LinearMipmapLinearFilter,
  NoColorSpace,
  RepeatWrapping,
  SRGBColorSpace,
  TextureLoader,
  type Texture,
} from "three";
import { asset } from "./asset";

/**
 * 仓库场景 PBR 表面贴图（public/world/）：由本地 ComfyUI（z_image_turbo）生成原始材质图，
 * 再经离线脚本无缝化（周期化）并由亮度派生法线 / 粗糙度贴图后导出为 JPEG。
 * 可平铺表面（floor / wall / container ...）为一组 albedo + normal + rough；
 * 特性贴图包括非平铺的卷帘门（albedo + normal）与 10 种不同夜景的厂房窗（albedo）。
 */
export type WorldSurfaceKey =
  | "floor_concrete"
  | "floor_hazard"
  | "wall_corrugated"
  | "ceiling_panel"
  | "container_blue"
  | "container_red"
  | "container_green"
  | "pillar_steel"
  | "barrier_concrete"
  | "crate_wood"
  | "metal_plate";

export type WorldFeatureKey = "door_shutter";

export const WORLD_WINDOW_KEYS = [
  "window_1",
  "window_2",
  "window_3",
  "window_4",
  "window_5",
  "window_6",
  "window_7",
  "window_8",
  "window_9",
  "window_10",
] as const;

export type WorldWindowKey = (typeof WORLD_WINDOW_KEYS)[number];

export type WorldTextureKey = WorldSurfaceKey | WorldFeatureKey | WorldWindowKey;

export interface WorldTextureSet {
  albedo: Texture;
  normal: Texture | null;
  rough: Texture | null;
}

export const WORLD_SURFACE_KEYS: WorldSurfaceKey[] = [
  "floor_concrete",
  "floor_hazard",
  "wall_corrugated",
  "ceiling_panel",
  "container_blue",
  "container_red",
  "container_green",
  "pillar_steel",
  "barrier_concrete",
  "crate_wood",
  "metal_plate",
];

const WORLD_FEATURE_FILES: Record<WorldFeatureKey, { albedo: string; normal?: string }> = {
  door_shutter: { albedo: "door_shutter_albedo.jpg", normal: "door_shutter_normal.jpg" },
};

interface WorldTextureState {
  ready: boolean;
  textures: Partial<Record<WorldTextureKey, WorldTextureSet>>;
  failed: string[];
}

let state: WorldTextureState = { ready: false, textures: {}, failed: [] };
const listeners = new Set<() => void>();
let started = false;

function setState(patch: Partial<WorldTextureState>): void {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const getSnapshot = (): WorldTextureState => state;

/** 订阅场景 PBR 贴图加载状态（加载完成后触发重渲染） */
export function useWorldTextures(): WorldTextureState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/** 非 React 场景下读取已加载的贴图组（缺失时返回 undefined） */
export function getWorldTexture(key: WorldTextureKey): WorldTextureSet | undefined {
  return state.textures[key];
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

/** 开始预加载全部场景贴图（幂等）。在 App 挂载时调用一次即可。 */
export function preloadWorldTextures(): void {
  if (started) return;
  started = true;
  const tasks: Promise<void>[] = [];

  const loadSet = (
    key: WorldTextureKey,
    albedoFile: string,
    normalFile: string | undefined,
    roughFile: string | undefined,
    repeat: boolean,
  ) => {
    const albedo = loader.loadAsync(asset(`world/${albedoFile}`)).then((t) => configure(t, true, repeat, 8));
    const normal = normalFile
      ? loader.loadAsync(asset(`world/${normalFile}`)).then((t) => configure(t, false, repeat, 4))
      : Promise.resolve(null);
    const rough = roughFile
      ? loader.loadAsync(asset(`world/${roughFile}`)).then((t) => configure(t, false, repeat, 4))
      : Promise.resolve(null);
    tasks.push(
      Promise.all([albedo, normal, rough])
        .then(([a, n, r]) => {
          setState({ textures: { ...state.textures, [key]: { albedo: a, normal: n, rough: r } } });
        })
        .catch((err) => {
          console.error(`[fungame/fps] 场景贴图 ${key} 加载失败`, err);
          setState({ failed: [...state.failed, key] });
        }),
    );
  };

  for (const key of WORLD_SURFACE_KEYS) {
    loadSet(key, `${key}_albedo.jpg`, `${key}_normal.jpg`, `${key}_rough.jpg`, true);
  }
  for (const [key, files] of Object.entries(WORLD_FEATURE_FILES) as [WorldFeatureKey, { albedo: string; normal?: string }][]) {
    loadSet(key, files.albedo, files.normal, undefined, false);
  }
  for (const key of WORLD_WINDOW_KEYS) {
    loadSet(key, `${key}_albedo.jpg`, undefined, undefined, false);
  }

  void Promise.all(tasks).then(() => setState({ ready: true }));
}
