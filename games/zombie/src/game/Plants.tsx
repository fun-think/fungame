import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import type * as THREE from "three";
import { CARDS } from "./config";
import { normalizeModel } from "./Model";
import { useGameStore } from "./store";
import type { PlantEntity } from "./types";

function PlantView({ entity }: { entity: PlantEntity }) {
  const def = CARDS[entity.defId];
  const { scene } = useGLTF(def.model);
  const model = useMemo(() => normalizeModel(scene, def.height), [scene, def.height]);
  const ref = useRef<THREE.Group>(null);

  useFrame((state) => {
    const group = ref.current;
    if (!group) return;
    const ratio = Math.max(0, entity.hp / entity.maxHp);
    if (def.role === "turret") {
      group.position.set(entity.x - (entity.recoil > 0 ? entity.recoil * 0.6 : 0), 0, entity.z);
      group.rotation.z = 0;
      group.scale.setScalar(0.8 + 0.2 * ratio);
      return;
    }
    group.position.set(entity.x, 0, entity.z);
    const pulse = entity.recoil > 0 ? 1 + entity.recoil * 0.35 : 1;
    group.scale.set(pulse, 0.78 + 0.22 * ratio, pulse);
    group.rotation.z = Math.sin(state.clock.elapsedTime * 1.5 + entity.sway) * 0.018;
  });

  return (
    <group
      ref={ref}
      position={[entity.x, 0, entity.z]}
      rotation={[0, def.role === "turret" ? Math.PI / 2 : 0, 0]}
    >
      <primitive object={model} />
    </group>
  );
}

export function Plants() {
  const plants = useGameStore((state) => state.plants);
  return (
    <>
      {plants.map((plant) => (
        <PlantView key={plant.id} entity={plant} />
      ))}
    </>
  );
}
