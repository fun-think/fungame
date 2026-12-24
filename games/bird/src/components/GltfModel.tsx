import { asset } from "../asset";
import { useGLTF } from "@react-three/drei";
import { useMemo } from "react";
import type { Mesh } from "three";

export function useModel(url: string, cloneMaterials = false, castShadow = true) {
  const { scene } = useGLTF(url);
  return useMemo(() => {
    const model = scene.clone(true);
    model.traverse((child) => {
      const mesh = child as Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      if (cloneMaterials) {
        mesh.material = Array.isArray(mesh.material)
          ? mesh.material.map((material) => material.clone())
          : mesh.material.clone();
      }
    });
    return model;
  }, [scene, cloneMaterials, castShadow]);
}

useGLTF.preload(asset("/models/bird.glb"));
useGLTF.preload(asset("/models/pig.glb"));
useGLTF.preload(asset("/models/block_wood.glb"));
useGLTF.preload(asset("/models/block_stone.glb"));
useGLTF.preload(asset("/models/block_glass.glb"));
useGLTF.preload(asset("/models/slingshot.glb"));
useGLTF.preload(asset("/models/shrub_a.glb"));
useGLTF.preload(asset("/models/shrub_b.glb"));
useGLTF.preload(asset("/models/hills.glb"));
useGLTF.preload(asset("/models/trees.glb"));
