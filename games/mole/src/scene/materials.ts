/** 场景贴图：ComfyUI 无缝贴图（草皮 / 泥土 / 木板）的加载与平铺设置。 */
import { useLoader } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { TEX } from "./assets";

export interface GameTextures {
  /** 整块共享实例：调用方设置 repeat 前先 clone() */
  turf: THREE.Texture;
  soil: THREE.Texture;
  planks: THREE.Texture;
}

export function useGameTextures(): GameTextures {
  const loaded = useLoader(THREE.TextureLoader, [TEX.turf, TEX.soil, TEX.planks]) as THREE.Texture[];
  useEffect(() => {
    loaded.forEach((t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 8;
      t.needsUpdate = true;
    });
  }, [loaded]);
  return useMemo(() => ({ turf: loaded[0], soil: loaded[1], planks: loaded[2] }), [loaded]);
}

/** 把一张贴图按 (rx, ry) 平铺后返回克隆，避免共享实例互相覆盖 repeat */
export function tiled(tex: THREE.Texture, rx: number, ry = rx): THREE.Texture {
  const t = tex.clone();
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.needsUpdate = true;
  return t;
}
