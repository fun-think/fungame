import { Clone, useGLTF } from "@react-three/drei";
import type { ThreeElements } from "@react-three/fiber";
import { useMemo } from "react";
import * as THREE from "three";

const BASE = import.meta.env.BASE_URL || "/";
const V2 = `${BASE}models/v2/`;

export const MODELS = {
  hero: `${V2}hero.glb`,
  heroAnims: `${V2}hero_anims.glb`,
  sprout: `${V2}sprout.glb`,
  shellbug: `${V2}shellbug.glb`,
  flutter: `${V2}flutter.glb`,
  spiky: `${V2}spiky.glb`,
  fruit: `${V2}fruit.glb`,
  bell: `${V2}bell.glb`,
  coin: `${V2}coin.glb`,
  flag: `${V2}flag.glb`,
  tree: `${V2}tree.glb`,
} as const;

export const TEX = {
  grass: `${BASE}tex/grass_top.jpg`,
  dirt: `${BASE}tex/dirt.jpg`,
  brick: `${BASE}tex/brick.jpg`,
  stone: `${BASE}tex/stone.jpg`,
  skyDay: `${BASE}art/sky_day.jpg`,
  skySunset: `${BASE}art/sky_sunset.jpg`,
  skyNight: `${BASE}art/sky_night.jpg`,
  backdrop: `${BASE}art/backdrop.jpg`,
} as const;

export function preloadAll(): void {
  for (const path of Object.values(MODELS)) useGLTF.preload(path);
}

type ModelProps = { path: string } & Omit<ThreeElements["group"], "ref" | "children">;

/** 统一模型入口：克隆、开启阴影 */
export function Model({ path, ...props }: ModelProps) {
  const { scene } = useGLTF(path);
  return <Clone object={scene} castShadow receiveShadow {...props} />;
}

/** 带自发光提亮 / 着色的模型副本：ComfyUI Trellis2 烘焙贴图在晴空下略暗，用 emissiveMap 自发光让金色 / 符文更亮；tint 用于彩虹无敌等效果。 */
export function TintedModel({
  path,
  tint,
  emissive = 0.14,
  emissiveColor = "#fff1d2",
  ...props
}: { path: string; tint?: string; emissive?: number; emissiveColor?: string } & Omit<ThreeElements["group"], "ref" | "children">) {
  const { scene } = useGLTF(path);
  const obj = useMemo(() => {
    const c = scene.clone(true);
    const col = tint ? new THREE.Color(tint) : null;
    const em = new THREE.Color(emissiveColor);
    const seen = new Map<THREE.Material, THREE.Material>();
    c.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      node.castShadow = true;
      node.receiveShadow = true;
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      const out = mats.map((m) => {
        let mapped = seen.get(m);
        if (!mapped) {
          const std = (m as THREE.MeshStandardMaterial).clone();
          // 没有环境贴图时金属度高的材质会发黑：统一压低金属度、保底粗糙度，再靠自发光提亮
          std.metalness = Math.min(std.metalness ?? 0, 0.12);
          std.roughness = Math.max(std.roughness ?? 0.6, 0.42);
          std.color.set(col ? col.clone() : "#ffffff");
          if (std.map) {
            std.emissiveMap = std.map;
            std.emissive = col ? col.clone() : em;
            std.emissiveIntensity = emissive;
          }
          std.needsUpdate = true;
          mapped = std;
          seen.set(m, mapped);
        }
        return mapped;
      });
      node.material = Array.isArray(node.material) ? out : out[0];
    });
    return c;
  }, [scene, tint, emissive, emissiveColor]);
  return <Clone object={obj} {...props} />;
}
