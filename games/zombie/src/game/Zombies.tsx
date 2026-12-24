import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Billboard, useAnimations, useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { ZOMBIES } from "./config";
import { normalizeModel } from "./Model";
import { useGameStore } from "./store";
import type { ZombieEntity, ZombieState } from "./types";

const ZOMBIE_FACING = -Math.PI / 2;

const animationName: Record<ZombieState, string> = {
  walk: "Walk",
  attack: "Attack_1",
  dead: "Dead",
};

function ZombieView({ entity }: { entity: ZombieEntity }) {
  const def = ZOMBIES[entity.defId];
  const { scene, animations } = useGLTF(def.model);
  const model = useMemo(() => normalizeModel(scene, def.height), [scene, def.height]);
  const group = useRef<THREE.Group>(null);
  const bar = useRef<THREE.Group>(null);
  const fill = useRef<THREE.Mesh>(null);
  const currentState = useRef<ZombieState | "">("");
  const currentAction = useRef<THREE.AnimationAction | null>(null);
  const { actions } = useAnimations(animations, group);

  useFrame((state) => {
    const root = group.current;
    if (!root) return;

    root.position.x = entity.x;
    root.position.z = entity.z;
    if (entity.flash > 0) {
      root.position.z += Math.sin(state.clock.elapsedTime * 90) * 0.035;
    }

    if (entity.state !== currentState.current) {
      const action = actions[animationName[entity.state]];
      if (action) {
        currentAction.current?.fadeOut(0.15);
        action.reset().setEffectiveWeight(1).fadeIn(0.15);
        if (entity.state === "dead") {
          action.setLoop(THREE.LoopOnce, 1);
          action.clampWhenFinished = true;
        } else {
          action.setLoop(THREE.LoopRepeat, Infinity);
        }
        action.play();
        currentAction.current = action;
        currentState.current = entity.state;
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
