import { useGLTF } from "@react-three/drei";
import { useMemo } from "react";
import * as THREE from "three";

const BASE = import.meta.env.BASE_URL || "/";

export const MODELS = {
  hero: `${BASE}models/v2/hero.glb`,
  buoy: `${BASE}models/v2/buoy.glb`,
  ring: `${BASE}models/v2/ring.glb`,
  barricade: `${BASE}models/v2/barricade.glb`,
  starfish: `${BASE}models/v2/starfish.glb`,
  duck: `${BASE}models/v2/duck.glb`,
  palm: `${BASE}models/v2/palm.glb`,
  tower: `${BASE}models/v2/tower.glb`,
} as const;

export type ModelName = keyof typeof MODELS;

export const TEX = {
  sky: `${BASE}art/sky.jpg`,
  backdrop: `${BASE}art/backdrop.jpg`,
  slideFloor: `${BASE}tex/slide_floor.jpg`,
  slidePanel: `${BASE}tex/slide_panel.jpg`,
  poolWater: `${BASE}tex/pool_water.jpg`,
  deckWood: `${BASE}tex/deck_wood.jpg`,
} as const;

export function preloadAll(): void {
  for (const path of Object.values(MODELS)) useGLTF.preload(path);
}

export interface ModelPart {
  geometry: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
}

export interface PartOptions {
  /** 自发光贴图提亮（白天场景里让金色收集物更亮） */
  emissive?: string;
  emissiveIntensity?: number;
  /** 颜色叠加（例如金鸭染成更暖的金色） */
  tint?: string;
  metalnessMax?: number;
  roughnessMin?: number;
}

/** 把 GLB 拆成「烘焙好变换的几何体 + 独立材质」分片，供 InstancedMesh 按材质各画一次。 */
export function useModelParts(path: string, options: PartOptions = {}): ModelPart[] {
  const { scene } = useGLTF(path);
  const { emissive, emissiveIntensity, tint, metalnessMax = 0.1, roughnessMin = 0.34 } = options;
  return useMemo(() => {
    scene.updateMatrixWorld(true);
    const parts: ModelPart[] = [];
    const seen = new Map<THREE.Material, THREE.MeshStandardMaterial>();
    scene.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const geo = obj.geometry.clone();
      geo.applyMatrix4(obj.matrixWorld);
      const source = (Array.isArray(obj.material) ? obj.material[0] : obj.material) as THREE.MeshStandardMaterial;
      let mat = seen.get(source);
      if (!mat) {
        mat = source.clone();
        mat.metalness = Math.min(mat.metalness ?? 0, metalnessMax);
        mat.roughness = Math.max(mat.roughness ?? 0.5, roughnessMin);
        mat.side = THREE.FrontSide;
        if (tint) mat.color.multiply(new THREE.Color(tint));
        if (emissive && mat.map) {
          mat.emissiveMap = mat.map;
          mat.emissive = new THREE.Color(emissive);
          mat.emissiveIntensity = emissiveIntensity ?? 0.3;
        }
        mat.needsUpdate = true;
        seen.set(source, mat);
      }
      parts.push({ geometry: geo, material: mat });
    });
    return parts;
  }, [scene, emissive, emissiveIntensity, tint, metalnessMax, roughnessMin]);
}
