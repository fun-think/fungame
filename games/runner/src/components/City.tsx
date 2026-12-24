import { useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { engine } from "../game/engine.ts";
import { makeWindowTexture } from "../game/textures.ts";

const COUNT_PER_SIDE = 26;
const SPACING = 9;
const TOTAL_LENGTH = COUNT_PER_SIDE * SPACING;
const WRAP_Z = 26;

interface Building {
  x: number;
  z: number;
  w: number;
  h: number;
  d: number;
}

export default function City() {
  const windowTexture = useMemo(() => makeWindowTexture(), []);
  const geometry = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  const material = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: windowTexture,
        emissiveMap: windowTexture,
        emissive: new THREE.Color("#ffffff"),
        emissiveIntensity: 0.55,
        color: "#48557a",
        roughness: 0.85,
        metalness: 0.2,
      }),
    [windowTexture],
  );

  const buildings = useMemo(() => {
    const list: Building[] = [];
    for (let side = -1; side <= 1; side += 2) {
      for (let i = 0; i < COUNT_PER_SIDE; i += 1) {
        list.push({
          x: side * (15 + Math.random() * 9),
          z: 24 - i * SPACING - Math.random() * 3,
          w: 4 + Math.random() * 4,
          h: 9 + Math.random() * 24,
          d: 4 + Math.random() * 5,
        });
      }
    }
    return list;
  }, []);

  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const lastTravel = useRef(engine.travel);

  useFrame(() => {
    const mesh = meshRef.current;
    if (!mesh) return;

    let delta = engine.travel - lastTravel.current;
    if (delta < 0) delta = 0;
    lastTravel.current = engine.travel;

    for (let i = 0; i < buildings.length; i += 1) {
      const building = buildings[i];
      building.z += delta;
      if (building.z > WRAP_Z) {
        building.z -= TOTAL_LENGTH;
      }
      dummy.position.set(building.x, building.h / 2, building.z);
      dummy.scale.set(building.w, building.h, building.d);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[geometry, material, buildings.length]} frustumCulled={false} />
  );
}
