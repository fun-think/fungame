import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { CARDS, MODEL_FRONT_YAW } from "./config";
import { cloneModel, normalizeModel } from "./Model";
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

/**
 * 测量模型底部落脚部件（底座/履带，取最低 22% 高度范围内的顶点）的水平包围盒中心。
 * 炮塔 GLB 的原点在整体包围盒中心，炮管会拉偏原点，导致底座并不在格子上正中。
 */
function measureBaseOffset(object: THREE.Object3D) {
  object.updateMatrixWorld(true);
  const points: { x: number; y: number; z: number }[] = [];
  let minY = Infinity;
  let maxY = -Infinity;
  const v = new THREE.Vector3();
  object.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    const attr = mesh.geometry.getAttribute("position");
    for (let i = 0; i < attr.count; i += 1) {
      v.fromBufferAttribute(attr, i).applyMatrix4(mesh.matrixWorld);
      points.push({ x: v.x, y: v.y, z: v.z });
      if (v.y < minY) minY = v.y;
      if (v.y > maxY) maxY = v.y;
    }
  });
  const floor = minY + (maxY - minY) * 0.22;
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const p of points) {
    if (p.y > floor) continue;
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
  }
  return { x: (minX + maxX) / 2, z: (minZ + maxZ) / 2 };
}

/** 同一个模型文件只量一次底座偏移 */
const baseOffsetCache = new WeakMap<THREE.Object3D, { x: number; z: number }>();

/**
 * 炮塔：GLB 模型（导出时正面约偏向本地 +X/+Z 50°），
 * 绕 Y 转 MODEL_FRONT_YAW 后炮口正对 +X（僵尸来向）；
 * 同时把底座中心平移到格子中心，保证摆放时居中、炮管伸向僵尸一侧；
 * 后坐时轻微后退并随血量缩小。
 */
function TurretView({ entity }: { entity: PlantEntity }) {
  const def = CARDS[entity.defId];
  const { scene } = useGLTF(def.model ?? "");
  const { model, offset } = useMemo(() => {
    const cloned = cloneModel(scene);
    let cached = baseOffsetCache.get(scene);
    if (!cached) {
      cached = measureBaseOffset(cloned);
      baseOffsetCache.set(scene, cached);
    }
    return { model: cloned, offset: cached };
  }, [scene]);
  const ref = useRef<THREE.Group>(null);

  useFrame(() => {
    const group = ref.current;
    if (!group) return;
    const ratio = Math.max(0, entity.hp / entity.maxHp);
    group.position.set(entity.x - (entity.recoil > 0 ? entity.recoil * 0.6 : 0), 0, entity.z);
    group.scale.setScalar(0.8 + 0.2 * ratio);
  });

  return (
    <group ref={ref} position={[entity.x, 0, entity.z]}>
      <group rotation={[0, MODEL_FRONT_YAW, 0]}>
        <primitive object={model} position={[-offset.x, 0, -offset.z]} />
      </group>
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
