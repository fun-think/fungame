import { Clone, useGLTF } from "@react-three/drei";
import type { ThreeElements } from "@react-three/fiber";
import { useMemo } from "react";
import * as THREE from "three";

const BASE = import.meta.env.BASE_URL || "/";
const V2 = `${BASE}models/v2/`;

export const MODELS = {
  drummer: `${V2}drummer.glb`,
  bassist: `${V2}bassist.glb`,
  keytarist: `${V2}keytarist.glb`,
  guitarist: `${V2}guitarist.glb`,
  speaker: `${V2}speaker.glb`,
  spotlight: `${V2}spotlight.glb`,
  neonStar: `${V2}neon_star.glb`,
} as const;

export type ModelName = keyof typeof MODELS;

export const TEX = {
  sky: `${BASE}art/sky.jpg`,
  backdrop: `${BASE}art/backdrop.jpg`,
  stageFloor: `${BASE}tex/stage_floor.jpg`,
  stageMetal: `${BASE}tex/stage_metal.jpg`,
  curtain: `${BASE}tex/curtain.jpg`,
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

/** 带自发光提亮 / 着色的模型副本：ComfyUI Trellis2 烘焙贴图在夜色舞台灯光下略暗，用 emissiveMap 自发光提亮；tint 用于狂热 / 星拍等瞬时染色。 */
export function TintedModel({
  path,
  tint,
  emissive = 0.16,
  emissiveColor = "#ffffff",
  metalness,
  roughness,
  ...props
}: {
  path: string;
  tint?: string;
  emissive?: number;
  emissiveColor?: string;
  metalness?: number;
  roughness?: number;
} & Omit<ThreeElements["group"], "ref" | "children">) {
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
          // 没有环境贴图时高金属度会发黑：压低金属度、保底粗糙度，再靠自发光提亮
          std.metalness = Math.min(std.metalness ?? 0, metalness ?? 0.16);
          std.roughness = Math.max(std.roughness ?? 0.55, roughness ?? 0.4);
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
  }, [scene, tint, emissive, emissiveColor, metalness, roughness]);
  return <Clone object={obj} {...props} />;
}
