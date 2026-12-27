import { useSyncExternalStore } from "react";
import { LinearMipmapLinearFilter, SRGBColorSpace, TextureLoader, type Texture } from "three";
import { asset } from "./asset";

/**
 * 枪口焰 / 曳光 / 弹着火星 / 烟尘 / 弹孔贴花等特效贴图：
 * 由本地 ComfyUI（z_image_turbo）生成原始图，再经脚本裁切、抠黑底、生成透明通道与压缩（public/vfx）。
 * 这里异步预加载，加载完成前不阻塞场景；Effects 会回退到程序化 CanvasTexture。
 */
export type VfxTextureKey =
  | "muzzleFlash"
  | "muzzleBlast"
  | "muzzleSide"
  | "muzzleCone"
  | "impactFlash"
  | "impactFlashSmall"
  | "sparksA"
  | "sparksB"
  | "sparksCone"
  | "sparksSpray"
  | "hitSparks"
  | "hitSparksB"
  | "debrisChips"
  | "metalFragments"
  | "tracer"
  | "smokePuff"
  | "muzzleSmoke"
  | "smokeDust"
  | "smokeDustB"
  | "smokeWisp"
  | "decalConcreteA"
  | "decalConcreteB"
  | "decalMetalA"
  | "decalMetalB";

const FILES: Record<VfxTextureKey, string> = {
  muzzleFlash: "muzzle_flash.png",
  muzzleBlast: "muzzle_flash_blast.png",
  muzzleSide: "muzzle_flash_side.png",
  muzzleCone: "muzzle_flash_cone.png",
  impactFlash: "impact_flash.png",
  impactFlashSmall: "impact_flash_small.png",
  sparksA: "sparks_a.png",
  sparksB: "sparks_b.png",
  sparksCone: "sparks_cone.png",
  sparksSpray: "sparks_spray.png",
  hitSparks: "hit_sparks.png",
  hitSparksB: "hit_sparks_b.png",
  debrisChips: "debris_chips.png",
  metalFragments: "metal_fragments.png",
  tracer: "tracer.png",
  smokePuff: "smoke_puff.png",
  muzzleSmoke: "muzzle_smoke.png",
  smokeDust: "smoke_dust.png",
  smokeDustB: "smoke_dust_b.png",
  smokeWisp: "smoke_wisp.png",
  decalConcreteA: "decal_concrete_a.png",
  decalConcreteB: "decal_concrete_b.png",
  decalMetalA: "decal_metal_a.png",
  decalMetalB: "decal_metal_b.png",
};

interface VfxTextureState {
  ready: boolean;
  textures: Partial<Record<VfxTextureKey, Texture>>;
  failed: string[];
}

let state: VfxTextureState = { ready: false, textures: {}, failed: [] };
const listeners = new Set<() => void>();
let started = false;

function setState(patch: Partial<VfxTextureState>): void {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const getSnapshot = (): VfxTextureState => state;

/** 订阅特效贴图加载状态（加载完成后触发重渲染） */
export function useVfxTextures(): VfxTextureState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/** 非 React 场景下读取已加载的贴图（缺失时返回 undefined，由调用方回退） */
export function getVfxTexture(key: VfxTextureKey): Texture | undefined {
  return state.textures[key];
}

/** 开始预加载全部特效贴图（幂等）。在 App 挂载时调用一次即可。 */
export function preloadVfxTextures(): void {
  if (started) return;
  started = true;
  const loader = new TextureLoader();
  const entries = Object.entries(FILES) as [VfxTextureKey, string][];
  const tasks = entries.map(([key, file]) =>
    loader
      .loadAsync(asset(`vfx/${file}`))
      .then((texture) => {
        texture.colorSpace = SRGBColorSpace;
        texture.minFilter = LinearMipmapLinearFilter;
        texture.generateMipmaps = true;
        setState({ textures: { ...state.textures, [key]: texture } });
      })
      .catch((err) => {
        console.error(`[fungame/fps] 特效贴图 ${file} 加载失败`, err);
        setState({ failed: [...state.failed, key] });
      }),
  );
  void Promise.all(tasks).then(() => setState({ ready: true }));
}
