import * as THREE from "three";

/** 复制一份贴图并设置平铺（不污染 useTexture 的全局缓存）。 */
export function tiledTexture(src: THREE.Texture, repeatX: number, repeatY: number, anisotropy = 8): THREE.Texture {
  const t = src.clone();
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = anisotropy;
  t.needsUpdate = true;
  return t;
}

/** 不带环境贴图时的「仿金」材质参数：中等金属度 + 暖色自发光，避免高金属度发黑。 */
export const GOLD = {
  color: "#f0bd55",
  metalness: 0.42,
  roughness: 0.26,
  emissive: "#6b420c",
  emissiveIntensity: 0.55,
} as const;
