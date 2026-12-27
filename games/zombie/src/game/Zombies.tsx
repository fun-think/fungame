import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Billboard, useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { ZOMBIES } from "./config";
import { createAnimatedModel } from "./Model";
import { useGameStore } from "./store";
import type { ZombieEntity } from "./types";

const ZOMBIE_FACING = -Math.PI / 2;

/**
 * 僵尸模型来自 public/models/zombies/*.glb：自带骨骼与 walk / attack / death 三段动画。
 * 出场时从天上掉下来，落地下蹲回弹后进入 walk / attack 循环；
 * 被击杀时实体立即隐藏，由 Effects 里的爆炸特效接管消失过程。
 */
function ZombieView({ entity }: { entity: ZombieEntity }) {
  const def = ZOMBIES[entity.defId];
  const { scene, animations } = useGLTF(def.model);
  const model = useMemo(() => createAnimatedModel(scene, animations), [scene, animations]);
  const group = useRef<THREE.Group>(null);
  const holder = useRef<THREE.Group>(null);
  const bar = useRef<THREE.Group>(null);
  const fill = useRef<THREE.Mesh>(null);
  const current = useRef("");
  const prevState = useRef<ZombieEntity["state"] | "">("");
  const landAt = useRef(-10);
  // 每只僵尸错开步频相位，避免整排同频摆动
  const phase = useMemo(() => Math.random(), []);

  useEffect(() => {
    return () => {
      model.mixer.stopAllAction();
    };
  }, [model]);

  useFrame((state, delta) => {
    const root = group.current;
    if (!root) return;
    const t = state.clock.elapsedTime;

    if (entity.state === "dead") {
      root.visible = false;
      return;
    }
    root.visible = true;
    root.position.set(entity.x, entity.fallY, entity.z + (entity.flash > 0 ? Math.sin(t * 90) * 0.035 : 0));
    // 下落途中左右轻轻摇晃，落地后恢复正立
    root.rotation.x =
      entity.state === "fall" ? Math.sin(t * 5 + phase * Math.PI * 2) * 0.16 : 0;

    // 按状态切换动画片段：落地后 walk / attack 循环；下落途中借用 walk 片段快速手舞足蹈
    const next = entity.state === "attack" ? "attack" : "walk";
    if (next !== current.current) {
      const from = model.clips[current.current];
      const to = model.clips[next];
      if (from) from.fadeOut(0.12);
      if (to) {
        to.reset();
        to.setLoop(THREE.LoopRepeat, Infinity);
        if (next === "walk") to.time = phase * to.getClip().duration;
        to.setEffectiveWeight(1).fadeIn(0.12).play();
      }
      current.current = next;
    }
    const active = model.clips[next];
    if (active) {
      active.timeScale =
        entity.state === "fall" ? 1.8 : next === "walk" ? 0.85 + def.speed * 0.7 : 1.1;
    }
    model.mixer.update(delta);

    // 落地瞬间压扁一下再回弹
    if (prevState.current === "fall" && entity.state === "walk") landAt.current = t;
    prevState.current = entity.state;
    const landing = Math.min(1, (t - landAt.current) / 0.24);
    const bounce = landing < 1 ? Math.sin(landing * Math.PI) : 0;
    if (holder.current) {
      holder.current.position.y = 0;
      holder.current.scale.set(
        def.height * (1 + bounce * 0.14),
        def.height * (1 - bounce * 0.24),
        def.height * (1 + bounce * 0.14)
      );
    }

    const ratio = Math.max(0, Math.min(1, entity.hp / entity.maxHp));
    if (bar.current) {
      bar.current.visible = ratio < 1 && entity.state !== "fall";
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
      <group ref={holder} scale={def.height}>
        <primitive object={model.root} />
      </group>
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
