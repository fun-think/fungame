import { useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { engine } from "../game/engine.ts";
import { LANE_XS, OBSTACLE_SPECS, type ObstacleKind } from "../game/constants.ts";
import { makeHazardTexture, makeTrainTexture } from "../game/textures.ts";

const MAX_COUNT: Record<ObstacleKind, number> = {
  barrier: 24,
  gate: 24,
  train: 10,
};

function KindMesh({ kind, material }: { kind: ObstacleKind; material: THREE.Material }) {
  const geometry = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const spec = OBSTACLE_SPECS[kind];

  useFrame(() => {
    const mesh = meshRef.current;
    if (!mesh) return;

    let index = 0;
    for (const obstacle of engine.obstacles) {
      if (obstacle.kind !== kind) continue;
      if (index >= MAX_COUNT[kind]) break;
      dummy.position.set(LANE_XS[obstacle.lane], spec.y0 + spec.h / 2, obstacle.z);
      dummy.scale.set(spec.w, spec.h, spec.d);
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);
      index += 1;
    }

    mesh.count = index;
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, material, MAX_COUNT[kind]]}
      frustumCulled={false}
    />
  );
}

export default function ObstacleField() {
  const barrierMaterial = useMemo(() => {
    const texture = makeHazardTexture("#160e0a", "#ff7a1a");
    return new THREE.MeshStandardMaterial({
      map: texture,
      emissiveMap: texture,
      emissive: new THREE.Color("#ff8a2a"),
      emissiveIntensity: 0.45,
      roughness: 0.6,
      metalness: 0.2,
    });
  }, []);

  const gateMaterial = useMemo(() => {
    const texture = makeHazardTexture("#140f04", "#ffd93d");
    return new THREE.MeshStandardMaterial({
      map: texture,
      emissiveMap: texture,
      emissive: new THREE.Color("#ffd93d"),
      emissiveIntensity: 0.75,
      roughness: 0.55,
      metalness: 0.25,
    });
  }, []);

  const trainMaterial = useMemo(() => {
    const texture = makeTrainTexture();
    return new THREE.MeshStandardMaterial({
      map: texture,
      emissiveMap: texture,
      emissive: new THREE.Color("#ffffff"),
      emissiveIntensity: 0.85,
      roughness: 0.4,
      metalness: 0.6,
    });
  }, []);

  return (
    <group>
      <KindMesh kind="barrier" material={barrierMaterial} />
      <KindMesh kind="gate" material={gateMaterial} />
      <KindMesh kind="train" material={trainMaterial} />
    </group>
  );
}
