import { useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { world } from "../game/instance";

const CAPACITY = 260;

export function BoltField() {
  const mesh = useMemo(() => {
    const geo = new THREE.CapsuleGeometry(0.085, 0.62, 3, 7);
    geo.rotateX(Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: "#a8ffcc",
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const inst = new THREE.InstancedMesh(geo, mat, CAPACITY);
    inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    inst.frustumCulled = false;
    inst.count = 0;
    return inst;
  }, []);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useFrame(() => {
    let n = 0;
    for (let i = 0; i < world.bolts.length; i++) {
      const b = world.bolts[i];
      if (!b.alive || n >= CAPACITY) continue;
      dummy.position.set(b.x, 0.85, b.z);
      dummy.rotation.set(0, Math.atan2(b.vx, b.vz), 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(n, dummy.matrix);
      n++;
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
  });

  return <primitive object={mesh} />;
}
