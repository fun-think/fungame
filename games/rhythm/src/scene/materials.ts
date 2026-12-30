/** 场景贴图：ComfyUI 无缝贴图（舞台地板 / 金属桁架 / 天鹅绒幕布）的加载与平铺设置。 */
import { useLoader } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { TEX } from "./assets";

export interface GameTextures {
  floor: THREE.Texture;
  metal: THREE.Texture;
  curtain: THREE.Texture;
}

export function useGameTextures(): GameTextures {
  const loaded = useLoader(THREE.TextureLoader, [TEX.stageFloor, TEX.stageMetal, TEX.curtain]) as THREE.Texture[];
  useEffect(() => {
    loaded.forEach((t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 8;
      t.needsUpdate = true;
    });
  }, [loaded]);
  return useMemo(() => ({ floor: loaded[0], metal: loaded[1], curtain: loaded[2] }), [loaded]);
}

/** 把一张贴图按 (rx, ry) 平铺后返回克隆，避免共享实例互相覆盖 repeat */
export function tiled(tex: THREE.Texture, rx: number, ry = rx): THREE.Texture {
  const t = tex.clone();
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.needsUpdate = true;
  return t;
}
