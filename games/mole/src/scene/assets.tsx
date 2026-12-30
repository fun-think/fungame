import { Clone, useGLTF } from "@react-three/drei";
import type { ThreeElements } from "@react-three/fiber";
import { useMemo } from "react";
import * as THREE from "three";

const BASE = import.meta.env.BASE_URL || "/";
const V2 = `${BASE}models/v2/`;

export const MODELS = {
  mole: `${V2}mole.glb`,
  golden: `${V2}golden_mole.glb`,
  helmet: `${V2}helmet.glb`,
  bomb: `${V2}bomb.glb`,
  hammer: `${V2}hammer.glb`,
  sunflower: `${V2}sunflower.glb`,
  wateringCan: `${V2}watering_can.glb`,
} as const;

export const TEX = {
  turf: `${BASE}tex/turf.jpg`,
  soil: `${BASE}tex/soil.jpg`,
  planks: `${BASE}tex/planks.jpg`,
  sky: `${BASE}art/sky.jpg`,
  backdrop: `${BASE}art/backdrop.jpg`,
} as const;

export function preloadAll(): void {
  for (const path of Object.values(MODELS)) useGLTF.preload(path);
}

/** 地鼠从洞里冒出来：裁掉 y < HOLE_CLIP_Y 的部分（洞口镜面以下），所有地鼠材质共用这一个裁切面 */
export const HOLE_CLIP_Y = 0.44;
export const HOLE_CLIP_PLANE = new THREE.Plane(new THREE.Vector3(0, 1, 0), -HOLE_CLIP_Y);

type ModelProps = { path: string } & Omit<ThreeElements["group"], "ref" | "children">;

/** 统一模型入口：克隆、开启阴影 */
export function Model({ path, ...props }: ModelProps) {
  const { scene } = useGLTF(path);
  return <Clone object={scene} castShadow receiveShadow {...props} />;
}

/** 带自发光提亮 / 着色 / 裁切的模型副本：ComfyUI Trellis2 烘焙贴图在暖光下略暗，用 emissiveMap 自发光提亮；tint 用于狂热金锤、金地鼠等效果； */
export function TintedModel({
  path,
  tint,
  emissive = 0.14,
  emissiveColor = "#fff1d2",
  clip = false,
  metalness,
  roughness,
  ...props
}: {
  path: string;
  tint?: string;
  emissive?: number;
  emissiveColor?: string;
  clip?: boolean;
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
          // 没有环境贴图时金属度高的材质会发黑：压低金属度、保底粗糙度，再靠自发光提亮
          std.metalness = Math.min(std.metalness ?? 0, metalness ?? 0.14);
          std.roughness = Math.max(std.roughness ?? 0.6, roughness ?? 0.42);
          std.color.set(col ? col.clone() : "#ffffff");
          if (std.map) {
            std.emissiveMap = std.map;
            std.emissive = col ? col.clone() : em;
            std.emissiveIntensity = emissive;
          }
          if (clip) {
            std.clippingPlanes = [HOLE_CLIP_PLANE];
            std.clipShadows = true;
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
  }, [scene, tint, emissive, emissiveColor, clip, metalness, roughness]);
  return <Clone object={obj} {...props} />;
}
