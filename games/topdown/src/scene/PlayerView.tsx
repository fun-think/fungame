import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { world } from "../game/instance";
import { createActorInstance, type ActorAsset } from "./actors";
import { glowTexture, shadowTexture } from "./textures";

/**
 * 玩家英雄：骨骼动画（idle / run / dash / hurt）+ 受击闪红、狂暴金色、残影光环与标记。
 */
export function PlayerView({ actor }: { actor: ActorAsset }) {
  const hero = useMemo(() => createActorInstance(actor, actor.def.targetHeight), [actor]);
  const follow = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const glow = useRef<THREE.Mesh>(null);
  const marker = useRef<THREE.Mesh>(null);
  const light = useRef<THREE.PointLight>(null);
  const facing = useRef(Math.PI);
  const wasDashing = useRef(false);
  const prevHurt = useRef(0);

  useFrame((state, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    const p = world.player;
    const frenzy = world.frenzy;
    const t = state.clock.elapsedTime;

    follow.current?.position.set(p.x, 0, p.z);

    const speed = Math.hypot(p.vx, p.vz);
    // 平滑转向瞄准方向（移动时转身更快）
    let diff = p.aim - facing.current;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    facing.current += diff * Math.min(1, dt * (speed > 0.8 ? 11 : 15));

    const b = body.current;
    if (b) {
      b.rotation.order = "YXZ";
      // 在骨骼动画之上叠加轻微的前倾 / 侧倾，让移动方向更有重量感
      const fx = Math.sin(facing.current);
      const fz = Math.cos(facing.current);
      const rx = Math.cos(facing.current);
      const rz = -Math.sin(facing.current);
      const fwd = (p.vx * fx + p.vz * fz) / 8;
      const side = (p.vx * rx + p.vz * rz) / 8;
      b.position.y = 0;
      b.rotation.set(
        Math.max(-0.12, Math.min(0.12, fwd * 0.1)),
        facing.current - actor.def.forward,
        -side * 0.08,
      );
      b.scale.setScalar(1);
    }

    // ------------------------------------------------ 骨骼动画状态机
    const anim = hero.animator;
    const dashing = p.dashTime > 0;
    if (dashing && !wasDashing.current) {
      anim.playOnce("dash", 1.45, 0.04);
    }
    wasDashing.current = dashing;
    if (p.hurt > prevHurt.current + 0.25) {
      anim.playOnce("hurt", 1.35, 0.05);
    }
    prevHurt.current = p.hurt;
    if (speed > 1.2) {
      anim.setLoop("run", Math.min(1.8, Math.max(0.7, speed / 5.2)) * (frenzy ? 1.12 : 1));
    } else {
      anim.setLoop("idle", 1 + (frenzy ? 0.22 : 0));
    }
    anim.update(dt * (frenzy ? 1.15 : 1));

    // 材质反馈：狂暴金色、受击泛红、冲刺更亮
    const mat = hero.material;
    mat.emissive.set(p.hurt > 0 ? "#ff5a7a" : frenzy ? "#ffd257" : "#ffffff");
    mat.emissiveIntensity =
      (actor.def.glow ?? 0.24) + (frenzy ? 0.14 : 0) + (p.hurt > 0 ? 0.9 : 0) + (p.dashTime > 0 ? 0.35 : 0);
    // 无敌帧闪烁
    const blink = p.hurt > 0 && p.invuln > 0.05 && Math.floor(t * 13) % 2 === 0;
    hero.root.visible = !blink;

    if (glow.current) {
      const gm = glow.current.material as THREE.MeshBasicMaterial;
      const hurt = p.invuln > 0;
      gm.color.set(frenzy ? "#ffd257" : hurt ? "#ff4d6d" : "#3fe9ff");
      gm.opacity = 0.3 + Math.sin(t * 4) * 0.06 + (p.dashTime > 0 ? 0.32 : 0) + (hurt ? 0.2 : 0);
      const s = (p.dashTime > 0 ? 1.3 : 1 + Math.sin(t * 3) * 0.04) * (frenzy ? 1.1 : 1);
      glow.current.scale.set(s, s, s);
    }
    if (marker.current) {
      marker.current.rotation.y = t * 1.6;
      marker.current.position.y = 3.1 + Math.sin(t * 2.4) * 0.1;
    }
    if (light.current) {
      light.current.color.set(frenzy ? "#ffd257" : "#59d9ff");
      light.current.intensity = 3.2 + (p.dashTime > 0 ? 2.2 : 0) + (frenzy ? 1.4 : 0);
    }
  });

  return (
    <group ref={follow}>
      <group ref={body}>
        <primitive object={hero.root} />
      </group>

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.035, 0]}>
        <planeGeometry args={[2.1, 2.1]} />
        <meshBasicMaterial map={shadowTexture()} transparent opacity={0.5} depthWrite={false} color="#000000" />
      </mesh>

      <mesh ref={glow} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.045, 0]}>
        <ringGeometry args={[0.5, 0.92, 56]} />
        <meshBasicMaterial
          color="#3fe9ff"
          transparent
          opacity={0.26}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      <sprite position={[0, 0.12, 0]} scale={[2.1, 2.1, 2.1]}>
        <spriteMaterial
          map={glowTexture()}
          color="#1e8cff"
          transparent
          opacity={0.08}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </sprite>

      <mesh ref={marker} position={[0, 3.1, 0]} renderOrder={10}>
        <octahedronGeometry args={[0.18, 0]} />
        <meshBasicMaterial
          color="#8df6ff"
          transparent
          opacity={0.85}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          depthTest={false}
          toneMapped={false}
        />
      </mesh>

      <mesh position={[0, 2.3, 0]} renderOrder={9}>
        <cylinderGeometry args={[0.03, 0.09, 4.6, 8, 1, true]} />
        <meshBasicMaterial
          color="#3fe9ff"
          transparent
          opacity={0.07}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          depthTest={false}
          toneMapped={false}
        />
      </mesh>

      <pointLight ref={light} position={[0, 3.4, 0]} color="#59d9ff" intensity={3.2} distance={12} decay={2} />
    </group>
  );
}
