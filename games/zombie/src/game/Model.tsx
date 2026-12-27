import { useMemo } from "react";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { clone as skeletonClone } from "three/examples/jsm/utils/SkeletonUtils.js";

/** 深拷贝 GLB 场景并开启阴影；带骨骼的模型必须走 SkeletonUtils.clone，否则蒙皮会绑回原骨架 */
export function cloneModel(source: THREE.Object3D) {
  const object = skeletonClone(source);
  object.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      // 蒙皮网格的包围球按绑定姿态算，动画摆幅大时会被视锥误剔除
      if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) mesh.frustumCulled = false;
    }
  });
  return object;
}

export interface AnimatedModel {
  root: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  /** 小写片段名 -> AnimationAction */
  clips: Record<string, THREE.AnimationAction>;
}

/** 克隆带骨骼动画的 GLB，并按片段名预先创建好 AnimationAction */
export function createAnimatedModel(
  source: THREE.Object3D,
  animations: THREE.AnimationClip[]
): AnimatedModel {
  const root = cloneModel(source);
  const mixer = new THREE.AnimationMixer(root);
  const clips: Record<string, THREE.AnimationAction> = {};
  for (const clip of animations) {
    clips[clip.name.toLowerCase()] = mixer.clipAction(clip);
  }
  return { root, mixer, clips };
}

export function normalizeModel(source: THREE.Object3D, height?: number, fit?: number) {
  const object = cloneModel(source);
  object.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(object);
  const size = box.getSize(new THREE.Vector3());
  const longest = Math.max(size.x, size.y, size.z, 0.0001);
  const scale = height ? height / Math.max(size.y, 0.0001) : fit ? fit / longest : 1;

  object.scale.multiplyScalar(scale);
  object.position.set(
    -((box.min.x + box.max.x) / 2) * scale,
    -box.min.y * scale,
    -((box.min.z + box.max.z) / 2) * scale
  );
  return object;
}

interface ModelProps {
  url: string;
  height?: number;
  fit?: number;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
}

export function Model({ url, height, fit, position, rotation, scale }: ModelProps) {
  const { scene } = useGLTF(url);
  const object = useMemo(() => normalizeModel(scene, height, fit), [scene, height, fit]);

  return (
    <group position={position} rotation={rotation} scale={scale}>
      <primitive object={object} />
    </group>
  );
}
