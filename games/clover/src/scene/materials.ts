/** 关卡材质：ComfyUI 无缝卡通贴图（草皮 / 泥土 / 砖块 / 石砖）的加载与设置。 */
import { useLoader } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { TEX } from "./assets";

export interface LevelTextures {
  grass: THREE.Texture;
  dirt: THREE.Texture;
  brick: THREE.Texture;
  stone: THREE.Texture;
}

export function useLevelTextures(): LevelTextures {
  const loaded = useLoader(THREE.TextureLoader, [TEX.grass, TEX.dirt, TEX.brick, TEX.stone]) as THREE.Texture[];
  useEffect(() => {
    loaded.forEach((t, i) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 8;
      // 砖块 / 石砖每个方块面只取贴图中央的一部分（砖块显得更大更卡通）
      const k = i === 2 ? 0.5 : i === 3 ? 0.5 : 0.5;
      t.repeat.set(k, k);
      t.offset.set((1 - k) / 2, (1 - k) / 2);
      t.needsUpdate = true;
    });
    return () => {
      loaded.forEach((t) => t.dispose());
    };
  }, [loaded]);
  return useMemo(() => ({ grass: loaded[0], dirt: loaded[1], brick: loaded[2], stone: loaded[3] }), [loaded]);
}
