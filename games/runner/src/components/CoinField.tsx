import { useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { engine } from "../game/engine.ts";
import { LANE_XS } from "../game/constants.ts";

const MAX_COINS = 90;

export default function CoinField() {
  const geometry = useMemo(() => new THREE.TorusGeometry(0.28, 0.09, 8, 20), []);
  const material = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#ffcf4d",
        emissive: new THREE.Color("#ffb300"),
        emissiveIntensity: 1.4,
        metalness: 0.9,
        roughness: 0.25,
      }),
    [],
  );

  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useFrame(() => {
    const mesh = meshRef.current;
    if (!mesh) return;

    const spin = engine.travel * 0.6;
    let index = 0;
    for (const coin of engine.coinEntities) {
      if (index >= MAX_COINS) break;
      dummy.position.set(LANE_XS[coin.lane], coin.y, coin.z);
      dummy.rotation.set(0, spin, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);
      index += 1;
    }

    mesh.count = index;
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[geometry, material, MAX_COINS]} frustumCulled={false} />
  );
}
