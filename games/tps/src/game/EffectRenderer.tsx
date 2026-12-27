import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { getEffects, removeEffect, subscribeEffects, type EffectData } from "./effects";

const PARTICLE_COUNT = 26;

export function EffectRenderer() {
  const [, setTick] = useState(0);

  useEffect(() => subscribeEffects(() => setTick((tick) => tick + 1)), []);

  return (
    <group userData={{ camExcludeCollision: true }}>
      {getEffects().map((effect) =>
        effect.kind === "explosion" ? (
          <ExplosionBurst key={effect.id} effect={effect} />
        ) : (
          <EffectItem key={effect.id} effect={effect} />
        ),
      )}
    </group>
  );
}

function EffectItem({ effect }: { effect: EffectData }) {
  const mesh = useRef<THREE.Mesh>(null);
  const ring = useRef<THREE.Mesh>(null);
  const material = useRef<THREE.MeshBasicMaterial>(null);
  const ringMaterial = useRef<THREE.MeshBasicMaterial>(null);
  const elapsed = useRef(0);

  useEffect(() => {
    const timer = window.setTimeout(() => removeEffect(effect.id), effect.life * 1000);
    return () => window.clearTimeout(timer);
  }, [effect]);

  useFrame((_, delta) => {
    elapsed.current += delta;
    const progress = Math.min(elapsed.current / effect.life, 1);
    if (material.current) material.current.opacity = 1 - progress;
    if (ringMaterial.current) ringMaterial.current.opacity = (1 - progress) * 0.8;
    if (mesh.current) {
      if (effect.kind === "impact") {
        mesh.current.scale.setScalar(0.22 + progress * 0.65);
      } else if (effect.kind === "death") {
        mesh.current.scale.setScalar(0.35 + progress * 2.6);
      } else if (effect.kind === "muzzle") {
        mesh.current.scale.setScalar(0.16 + progress * 0.25);
      }
    }
    if (ring.current) {
      ring.current.scale.setScalar(0.4 + progress * 3.4);
    }
  });

  if (effect.kind === "death") {
    return (
      <group position={effect.to}>
        <mesh ref={mesh}>
          <sphereGeometry args={[0.5, 12, 12]} />
          <meshBasicMaterial
            ref={material}
            color={effect.color}
            transparent
            opacity={0.9}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
        <mesh ref={ring} rotation-x={-Math.PI / 2} position-y={-0.85}>
          <ringGeometry args={[0.5, 0.62, 32]} />
          <meshBasicMaterial
            ref={ringMaterial}
            color={effect.color}
            transparent
            opacity={0.8}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            side={THREE.DoubleSide}
            toneMapped={false}
          />
        </mesh>
      </group>
    );
  }

  return (
    <mesh ref={mesh} position={effect.to}>
      <sphereGeometry args={[0.35, 10, 10]} />
      <meshBasicMaterial
        ref={material}
        color={effect.color}
        transparent
        opacity={0.95}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>
  );
}

function ExplosionBurst({ effect }: { effect: EffectData }) {
  const points = useRef<THREE.Points>(null);
  const material = useRef<THREE.PointsMaterial>(null);
  const core = useRef<THREE.Mesh>(null);
  const coreMaterial = useRef<THREE.MeshBasicMaterial>(null);
  const elapsed = useRef(0);

  const { positions, velocities } = useMemo(() => {
    const positions = new Float32Array(PARTICLE_COUNT * 3);
    const velocities = new Float32Array(PARTICLE_COUNT * 3);
    for (let i = 0; i < PARTICLE_COUNT; i += 1) {
      const direction = new THREE.Vector3(
        Math.random() - 0.5,
        Math.random() * 0.8 + 0.2,
        Math.random() - 0.5,
      ).normalize();
      const speed = 2.2 + Math.random() * 5;
      velocities[i * 3] = direction.x * speed;
      velocities[i * 3 + 1] = direction.y * speed;
      velocities[i * 3 + 2] = direction.z * speed;
    }
    return { positions, velocities };
  }, [effect]);

  useEffect(() => {
    const timer = window.setTimeout(() => removeEffect(effect.id), effect.life * 1000);
    return () => window.clearTimeout(timer);
  }, [effect]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    elapsed.current += dt;
    const progress = Math.min(elapsed.current / effect.life, 1);

    const attribute = points.current?.geometry.getAttribute("position") as
      | THREE.BufferAttribute
      | undefined;
    if (attribute) {
      const array = attribute.array as Float32Array;
      for (let i = 0; i < PARTICLE_COUNT; i += 1) {
        const index = i * 3;
        array[index] += velocities[index] * dt;
        array[index + 1] += velocities[index + 1] * dt;
        array[index + 2] += velocities[index + 2] * dt;
        velocities[index + 1] -= 7 * dt;
      }
      attribute.needsUpdate = true;
    }

    if (material.current) {
      material.current.opacity = 1 - progress;
      material.current.size = 0.18 * (1 - progress * 0.55);
    }
    if (core.current) core.current.scale.setScalar(0.2 + progress * 1.1);
    if (coreMaterial.current) coreMaterial.current.opacity = (1 - progress) * 0.85;
  });

  return (
    <group position={effect.to}>
      <points ref={points} frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        </bufferGeometry>
        <pointsMaterial
          ref={material}
          color={effect.color}
          size={0.18}
          transparent
          opacity={1}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </points>
      <mesh ref={core}>
        <sphereGeometry args={[0.32, 10, 10]} />
        <meshBasicMaterial
          ref={coreMaterial}
          color={effect.color}
          transparent
          opacity={0.85}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}
