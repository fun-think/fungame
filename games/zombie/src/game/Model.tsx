import { useMemo } from "react";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { clone as skeletonClone } from "three/examples/jsm/utils/SkeletonUtils.js";

export function normalizeModel(source: THREE.Object3D, height?: number, fit?: number) {
  const object = skeletonClone(source);
  object.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
  });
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
