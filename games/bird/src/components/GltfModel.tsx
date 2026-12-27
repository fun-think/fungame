import { asset } from "../asset";
import { useGLTF } from "@react-three/drei";
import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { AnimationMixer, type AnimationClip, type Mesh, type Object3D, type SkinnedMesh } from "three";
import { clone as skeletonClone } from "three/examples/jsm/utils/SkeletonUtils.js";

export function useModel(url: string, cloneMaterials = false, castShadow = true) {
  const { scene } = useGLTF(url);
  return useMemo(() => {
    // 带骨骼的 GLB 必须用 SkeletonUtils.clone 深拷贝，否则蒙皮仍绑在原骨架上
    const model = skeletonClone(scene);
    model.traverse((child) => {
      const mesh = child as Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      if ((mesh as SkinnedMesh).isSkinnedMesh) mesh.frustumCulled = false;
      if (cloneMaterials) {
        mesh.material = Array.isArray(mesh.material)
          ? mesh.material.map((material) => material.clone())
          : mesh.material.clone();
      }
    });
    return model;
  }, [scene, cloneMaterials, castShadow]);
}

/** 按名称（忽略大小写）找动画片段，找不到时退回第一个片段 */
export function findClip(animations: AnimationClip[], name: string): AnimationClip | undefined {
  const lower = name.toLowerCase();
  return animations.find((clip) => clip.name.toLowerCase() === lower) ?? animations[0];
}

/** 在克隆出来的模型上循环播放指定动画片段 */
export function useClip(model: Object3D, url: string, clipName: string, speed = 1) {
  const { animations } = useGLTF(url);
  const mixer = useMemo(() => new AnimationMixer(model), [model]);
  useEffect(() => {
    const clip = findClip(animations, clipName);
    if (!clip) return;
    const action = mixer.clipAction(clip);
    action.timeScale = speed;
    action.play();
    return () => {
      action.stop();
      mixer.stopAllAction();
    };
  }, [mixer, animations, clipName, speed]);
  useFrame((_, delta) => mixer.update(delta));
  return mixer;
}

/**
 * 预加载模型。文件短暂不可用（如正在重新构建）时开发服务器会回退成 index.html，
 * 这里吞掉失败，避免未捕获异常打断游戏，真正用到时会重新请求。
 */
function preload(url: string) {
  try {
    Promise.resolve(useGLTF.preload(url) as unknown).catch(() => {});
  } catch {
    // 忽略预加载失败
  }
}

preload(asset("/models/bird.glb"));
preload(asset("/models/pig.glb"));
preload(asset("/models/block_wood.glb"));
preload(asset("/models/block_stone.glb"));
preload(asset("/models/block_glass.glb"));
preload(asset("/models/slingshot.glb"));
preload(asset("/models/shrub_a.glb"));
preload(asset("/models/shrub_b.glb"));
preload(asset("/models/hills.glb"));
preload(asset("/models/trees.glb"));
