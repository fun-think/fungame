import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type { Group, Mesh, MeshBasicMaterial } from "three";
import { useGame } from "../game/store";
import type { GameEvent } from "../game/types";

const TAU = Math.PI * 2;
const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

interface BurstProps {
  event: GameEvent;
}

function Burst({ event }: BurstProps) {
  const group = useRef<Group>(null);
  const ring = useRef<Mesh>(null);
  const ringMaterial = useRef<MeshBasicMaterial>(null);
  const startedAt = useRef(performance.now());
  const particleRefs = useRef<Array<Mesh | null>>([]);

  const particles = useMemo(() => {
    const count = event.perfect ? 10 : 6;
    return Array.from({ length: count }, (_, index) => ({
      angle: (index / count) * TAU + Math.random() * 0.5,
      speed: 0.55 + Math.random() * 0.7,
      lift: 0.45 + Math.random() * 0.55,
      scale: event.perfect ? 1.2 : 0.85,
    }));
  }, [event.perfect]);

  useFrame(() => {
    const t = clamp01((performance.now() - startedAt.current) / 720);
    const eased = easeOut(t);
    if (ring.current) {
      ring.current.scale.setScalar(1 + eased * 2.4);
    }
    if (ringMaterial.current) {
      ringMaterial.current.opacity = (1 - t) * 0.75;
    }
    particles.forEach((particle, index) => {
      const mesh = particleRefs.current[index];
      if (!mesh) return;
      const radius = 0.4 + eased * particle.speed * 1.5;
      mesh.position.set(
        Math.cos(particle.angle) * radius,
        0.06 + Math.sin(t * Math.PI) * particle.lift,
        Math.sin(particle.angle) * radius,
      );
      const fade = 1 - t;
      mesh.scale.setScalar(
        Math.max(0.001, fade * particle.scale),
      );
    });
    if (group.current && t >= 1) {
      group.current.visible = false;
    }
  });

  const color = event.perfect ? "#F0BE5D" : "#FFF7E7";

  return (
    <group ref={group} position={[event.x, 0.02, event.z]}>
      <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} renderOrder={4}>
        <ringGeometry args={[0.28, 0.37, 64]} />
        <meshBasicMaterial
          ref={ringMaterial}
          color={color}
          transparent
          opacity={0.75}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      {particles.map((_, index) => (
        <mesh
          key={index}
          ref={(element) => {
            particleRefs.current[index] = element;
          }}
          position={[0, 0.06, 0]}
          renderOrder={4}
        >
          <sphereGeometry args={[event.perfect ? 0.045 : 0.034, 8, 8]} />
          <meshBasicMaterial
            color={color}
            transparent
            opacity={0.9}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      ))}
    </group>
  );
}

export function ImpactBurst() {
  const event = useGame((state) => state.lastEvent);
  if (
    !event ||
    (event.type !== "land" && event.type !== "perfect")
  ) {
    return null;
  }
  return <Burst key={event.id} event={event} />;
}
