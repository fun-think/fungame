import { useGLTF } from "@react-three/drei";
import { useMemo } from "react";
import * as THREE from "three";
import { RELICS, type RelicKind } from "../game/constants";

const BASE = import.meta.env.BASE_URL || "/";
const V2 = `${BASE}models/v2/`;

export const RELIC_PATHS: Record<RelicKind, string> = {
  jade: `${V2}jade.glb`,
  lantern: `${V2}lantern.glb`,
  teapot: `${V2}teapot.glb`,
  ingot: `${V2}ingot.glb`,
  fan: `${V2}fan.glb`,
  gourd: `${V2}gourd.glb`,
  seal: `${V2}seal.glb`,
  coin: `${V2}coin.glb`,
  abacus: `${V2}abacus.glb`,
  bell: `${V2}bell.glb`,
};

export const PROP_PATHS = {
  bonsai: `${V2}bonsai.glb`,
  incenseBurner: `${V2}incense_burner.glb`,
} as const;

export const TEX_PATHS = {
  rosewood: `${BASE}tex/rosewood.jpg`,
  jadeMarble: `${BASE}tex/jade_marble.jpg`,
  brocade: `${BASE}tex/brocade.jpg`,
  sky: `${BASE}art/sky.jpg`,
  backdrop: `${BASE}art/backdrop.jpg`,
} as const;

export function relicThumb(kind: RelicKind): string {
  return `${BASE}art/relic_${kind}.jpg`;
}

export function preloadAll(): void {
  for (const path of Object.values(RELIC_PATHS)) useGLTF.preload(path);
  for (const path of Object.values(PROP_PATHS)) useGLTF.preload(path);
}

export interface TuneOptions {
  emissive?: number;
  emissiveColor?: string;
  metalnessCap?: number;
  roughnessFloor?: number;
  tint?: string;
}

/** 复制一个 ComfyUI Trellis2 模型模板：克隆材质并压低金属度、提亮自发光，避免没有环境贴图时高金属度发黑；克隆出来的每个实例共享几何体与材质。 */
export function prepareTemplate(source: THREE.Object3D, opts: TuneOptions = {}): THREE.Group {
  const root = source.clone(true);
  const { emissive = 0.22, emissiveColor = "#ffe8c6", metalnessCap = 0.22, roughnessFloor = 0.32, tint } = opts;
  const col = tint ? new THREE.Color(tint) : null;
  const em = new THREE.Color(emissiveColor);
  const seen = new Map<THREE.Material, THREE.Material>();
  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    node.castShadow = true;
    node.receiveShadow = true;
    const mats = Array.isArray(node.material) ? node.material : [node.material];
    const out = mats.map((m) => {
      let mapped = seen.get(m);
      if (!mapped) {
        const std = (m as THREE.MeshStandardMaterial).clone();
        std.metalness = Math.min(std.metalness ?? 0, metalnessCap);
        std.roughness = Math.max(std.roughness ?? 0.6, roughnessFloor);
        if (col) std.color.copy(col);
        if (std.map) {
          std.emissiveMap = std.map;
          std.emissive = col ? col.clone() : em.clone();
          std.emissiveIntensity = emissive;
        }
        std.side = THREE.FrontSide;
        std.needsUpdate = true;
        mapped = std;
        seen.set(m, mapped);
      }
      return mapped;
    });
    node.material = Array.isArray(node.material) ? out : out[0];
  });
  return root as THREE.Group;
}

export interface RelicAssets {
  /** 与 constants.RELICS 顺序一致的十种珍宝模板。 */
  relics: THREE.Group[];
  props: { bonsai: THREE.Group; incenseBurner: THREE.Group };
}

/** 在 Suspense 内调用：加载全部 GLB 并准备模板。 */
export function useRelicAssets(): RelicAssets {
  const gltfs = RELICS.map((r) => useGLTF(RELIC_PATHS[r.id]));
  const bonsai = useGLTF(PROP_PATHS.bonsai);
  const burner = useGLTF(PROP_PATHS.incenseBurner);
  return useMemo(
    () => ({
      relics: gltfs.map((g) => prepareTemplate(g.scene, { emissive: 0.22, emissiveColor: "#ffe8c6", metalnessCap: 0.22, roughnessFloor: 0.32 })),
      props: {
        bonsai: prepareTemplate(bonsai.scene, { emissive: 0.12, emissiveColor: "#ffe8c6", metalnessCap: 0.12, roughnessFloor: 0.4 }),
        incenseBurner: prepareTemplate(burner.scene, { emissive: 0.14, emissiveColor: "#ffe0a8", metalnessCap: 0.32, roughnessFloor: 0.36 }),
      },
    }),
    [gltfs, bonsai, burner],
  );
}
