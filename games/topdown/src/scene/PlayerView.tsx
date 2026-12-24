import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { world } from "../game/instance";
import { snap8 } from "./animated";
import { createUnit, type ActorAsset } from "./actors";
import { glowTexture, shadowTexture } from "./textures";

export function PlayerView({ actor }: { actor: ActorAsset }) {
  const unit = useMemo(() => createUnit(actor), [actor]);
  const follow = useRef<THREE.Group>(null);
  const glow = useRef<THREE.Mesh>(null);
  const marker = useRef<THREE.Mesh>(null);
  const facing = useRef(Math.PI);

  useFrame((state, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    const p = world.player;
    const t = state.clock.elapsedTime;

    follow.current?.position.set(p.x, 0, p.z);
    unit.root.position.set(0, 0, 0);

    // face the aim target (or movement) snapped to the 8 directional sectors
    const desired = snap8(p.aim);
    let diff = desired - facing.current;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    facing.current += diff * Math.min(1, dt * 12);
    unit.root.rotation.y = facing.current - actor.def.forward;

    const speed = Math.hypot(p.vx, p.vz);
    if (speed > 0.6) {
      const moveAngle = Math.atan2(p.vx, p.vz);
      let rel = moveAngle - facing.current;
      rel = Math.atan2(Math.sin(rel), Math.cos(rel));
      const idx = ((Math.round(rel / (Math.PI / 4)) % 8) + 8) % 8;
      unit.play(actor.run8[idx], 0.14);
    } else {
      unit.play(actor.idle, 0.24);
    }
    unit.update(dt);

    unit.root.visible = true;

    if (glow.current) {
      const mat = glow.current.material as THREE.MeshBasicMaterial;
      const hurt = p.invuln > 0;
      mat.color.set(hurt ? "#ff4d6d" : "#3fe9ff");
      mat.opacity = 0.3 + Math.sin(t * 4) * 0.06 + (p.dashTime > 0 ? 0.3 : 0) + (hurt ? 0.2 : 0);
      const s = p.dashTime > 0 ? 1.3 : 1 + Math.sin(t * 3) * 0.04;
      glow.current.scale.set(s, s, s);
    }
    if (marker.current) {
      marker.current.rotation.y = t * 1.6;
      marker.current.position.y = 3.1 + Math.sin(t * 2.4) * 0.1;
    }
  });

  return (
    <group ref={follow}>
      <primitive object={unit.root} />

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

      <pointLight position={[0, 3.4, 0]} color="#59d9ff" intensity={3.2} distance={12} decay={2} />
    </group>
  );
}
