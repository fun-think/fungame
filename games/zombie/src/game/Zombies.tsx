import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Billboard } from "@react-three/drei";
import * as THREE from "three";
import { ZOMBIES } from "./config";
import { buildZombie, type ZombieRig } from "./zombieModels";
import { useGameStore } from "./store";
import type { ZombieEntity } from "./types";

const ZOMBIE_FACING = -Math.PI / 2;

/**
 * 僵尸全部是原创程序化模型（zombieModels.ts），没有骨骼动画片段，
 * 行走 / 攻击 / 倒地由这里按实体状态直接驱动骨架关节。
 */
function ZombieView({ entity }: { entity: ZombieEntity }) {
  const def = ZOMBIES[entity.defId];
  const model = useMemo(() => buildZombie(entity.defId), [entity.defId]);
  const rig = model.userData.rig as ZombieRig;
  const group = useRef<THREE.Group>(null);
  const bar = useRef<THREE.Group>(null);
  const fill = useRef<THREE.Mesh>(null);
  // 每只僵尸错开步频相位，避免整排同频摆动
  const phase = useMemo(() => Math.random() * Math.PI * 2, []);

  useFrame((state) => {
    const root = group.current;
    if (!root) return;
    const t = state.clock.elapsedTime;

    root.position.x = entity.x;
    root.position.z = entity.z + (entity.flash > 0 ? Math.sin(t * 90) * 0.035 : 0);

    if (entity.state === "dead") {
      // 向前扑倒，随后沉入地面（实体在 deadTimer > 1.35 时移除）
      const fall = Math.min(1, entity.deadTimer / 0.35);
      model.rotation.x = fall * (Math.PI / 2);
      const sink = Math.max(0, (entity.deadTimer - 0.8) / 0.55);
      model.position.y = -sink * def.height * 0.9;
      model.scale.setScalar(1 - sink * 0.2);
    } else {
      model.rotation.x = 0;
      model.position.y = 0;
      model.scale.setScalar(1);

      const attacking = entity.state === "attack";
      const stride = t * (attacking ? 6 : 5 + def.speed * 6) + phase;

      if (rig.kind === "critter") {
        // 爬行怪：小碎步蹦跳，攻击时往前一扑
        rig.body.position.y =
          Math.abs(Math.sin(stride)) * 0.06 + (attacking ? Math.abs(Math.sin(t * 10)) * 0.18 : 0);
        rig.legs.forEach((leg, index) => {
          leg.rotation.x = Math.sin(stride * 2 + index * 1.1) * 0.55;
        });
      } else if (rig.kind === "hover") {
        // 巫师：悬浮起伏，攻击时双手前推
        rig.body.position.y = 0.16 + Math.sin(t * 2.2 + phase) * 0.08;
        rig.body.rotation.z = Math.sin(t * 1.3 + phase) * 0.05;
        rig.arms.forEach((arm, index) => {
          const side = index === 0 ? -1 : 1;
          arm.rotation.x = -0.5 + (attacking ? -0.6 - Math.abs(Math.sin(t * 7)) * 0.5 : Math.sin(stride) * 0.15);
          arm.rotation.y = side * 0.2;
          arm.position.z = 0.16 + (attacking ? Math.abs(Math.sin(t * 7)) * 0.18 : 0);
        });
      } else {
        // 人形：双腿交替迈步、双臂前伸，攻击时高举砸下
        const swing = attacking ? 0.08 : 0.55;
        rig.legs.forEach((leg, index) => {
          leg.rotation.x = Math.sin(stride + index * Math.PI) * swing;
        });
        rig.arms.forEach((arm, index) => {
          const side = index === 0 ? -1 : 1;
          if (attacking) {
            arm.rotation.x = -1.9 - Math.sin(t * 7 + side * 0.2) * 0.45;
          } else {
            arm.rotation.x = -1.15 + Math.sin(stride + index * Math.PI) * 0.18;
            arm.rotation.z = side * 0.05;
          }
        });
        rig.body.position.y = Math.abs(Math.sin(stride)) * def.height * 0.018;
        rig.body.rotation.z = Math.sin(stride) * 0.035;
      }
    }

    const ratio = Math.max(0, Math.min(1, entity.hp / entity.maxHp));
    if (bar.current) {
      bar.current.visible = ratio < 1 && entity.state !== "dead";
    }
    if (fill.current) {
      fill.current.scale.x = Math.max(0.001, ratio);
      fill.current.position.x = -0.45 * (1 - ratio);
      const material = fill.current.material as THREE.MeshBasicMaterial;
      material.color.setHex(ratio > 0.5 ? 0x7ee24f : ratio > 0.25 ? 0xffc93c : 0xff5a4a);
    }
  });

  return (
    <group ref={group} position={[entity.x, 0, entity.z]} rotation={[0, ZOMBIE_FACING, 0]}>
      <primitive object={model} />
      <Billboard ref={bar} position={[0, def.height + 0.3, 0]} visible={false}>
        {/* 两层都是 transparent + depthWrite=false，靠 renderOrder 定死「底衬先画、填充后画」。
            只给填充条设 z 偏移是不够的：不透明材质走 opaque pass，永远排在 transparent 的
            底衬之前，结果深色底衬反过来把血条盖住，看着就是一条永远不变的黑条。 */}
        <mesh renderOrder={1}>
          <planeGeometry args={[0.96, 0.14]} />
          <meshBasicMaterial
            color="#20150d"
            transparent
            opacity={0.8}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
        <mesh ref={fill} position={[-0.45, 0, 0.01]} renderOrder={2}>
          <planeGeometry args={[0.9, 0.09]} />
          <meshBasicMaterial color="#7ee24f" transparent depthWrite={false} toneMapped={false} />
        </mesh>
      </Billboard>
    </group>
  );
}

export function Zombies() {
  const zombies = useGameStore((state) => state.zombies);
  return (
    <>
      {zombies.map((zombie) => (
        <ZombieView key={zombie.id} entity={zombie} />
      ))}
    </>
  );
}
