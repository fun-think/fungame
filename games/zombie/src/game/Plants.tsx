import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import type * as THREE from "three";
import { CARDS } from "./config";
import { normalizeModel } from "./Model";
import { buildTurret } from "./procedural";
import { useGameStore } from "./store";
import type { PlantEntity } from "./types";

/** 生产类植物：外部 CC0 盆栽模型，受伤时变矮、产出时脉冲 */
function ProducerView({ entity }: { entity: PlantEntity }) {
  const def = CARDS[entity.defId];
  const { scene } = useGLTF(def.model ?? "");
  const model = useMemo(() => normalizeModel(scene, def.height), [scene, def.height]);
  const ref = useRef<THREE.Group>(null);

  useFrame((state) => {
    const group = ref.current;
    if (!group) return;
    const ratio = Math.max(0, entity.hp / entity.maxHp);
    group.position.set(entity.x, 0, entity.z);
    const pulse = entity.recoil > 0 ? 1 + entity.recoil * 0.35 : 1;
    group.scale.set(pulse, 0.78 + 0.22 * ratio, pulse);
    group.rotation.z = Math.sin(state.clock.elapsedTime * 1.5 + entity.sway) * 0.018;
  });

  return (
    <group ref={ref} position={[entity.x, 0, entity.z]}>
      <primitive object={model} />
    </group>
  );
}

/** 炮塔：程序化模型，炮口朝 +X，后坐时轻微后退并随血量缩小 */
function TurretView({ entity }: { entity: PlantEntity }) {
  const model = useMemo(() => buildTurret(entity.defId), [entity.defId]);
  const ref = useRef<THREE.Group>(null);

  useFrame((state) => {
    const group = ref.current;
    if (!group) return;
    const ratio = Math.max(0, entity.hp / entity.maxHp);
    group.position.set(entity.x - (entity.recoil > 0 ? entity.recoil * 0.6 : 0), 0, entity.z);
    group.scale.setScalar(0.8 + 0.2 * ratio);
    const spin = model.userData.spin as THREE.Object3D[] | undefined;
    if (spin) {
      for (const item of spin) item.rotation.y = state.clock.elapsedTime * 1.4;
    }
  });

  return (
    <group ref={ref} position={[entity.x, 0, entity.z]}>
      <primitive object={model} />
    </group>
  );
}

function PlantView({ entity }: { entity: PlantEntity }) {
  const def = CARDS[entity.defId];
  if (def.role === "turret") return <TurretView entity={entity} />;
  return <ProducerView entity={entity} />;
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
