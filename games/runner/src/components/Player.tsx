import { useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { engine } from "../game/engine.ts";
import { LANE_XS } from "../game/constants.ts";

export default function Player() {
  const rootRef = useRef<THREE.Group>(null);
  const bodyRef = useRef<THREE.Group>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const legLeftRef = useRef<THREE.Group>(null);
  const legRightRef = useRef<THREE.Group>(null);
  const armLeftRef = useRef<THREE.Group>(null);
  const armRightRef = useRef<THREE.Group>(null);
  const fallRef = useRef(0);

  useFrame((_, delta) => {
    const root = rootRef.current;
    const body = bodyRef.current;
    if (!root || !body) return;

    const player = engine.player;
    root.position.set(player.x, player.y, 0);
    if (ringRef.current) {
      ringRef.current.position.y = 0.015 - player.y;
    }

    const playing = engine.status === "playing";
    const airborne = !player.grounded;
    const rolling = player.roll > 0;
    const phase = engine.travel * 0.85;
    const smooth = Math.min(1, delta * 12);

    if (legLeftRef.current && legRightRef.current) {
      if (airborne) {
        legLeftRef.current.rotation.x = THREE.MathUtils.lerp(
          legLeftRef.current.rotation.x,
          -0.6,
          smooth,
        );
        legRightRef.current.rotation.x = THREE.MathUtils.lerp(
          legRightRef.current.rotation.x,
          0.9,
          smooth,
        );
      } else if (playing) {
        legLeftRef.current.rotation.x = Math.sin(phase) * 0.95;
        legRightRef.current.rotation.x = -Math.sin(phase) * 0.95;
      } else {
        legLeftRef.current.rotation.x = THREE.MathUtils.lerp(
          legLeftRef.current.rotation.x,
          0,
          smooth,
        );
        legRightRef.current.rotation.x = THREE.MathUtils.lerp(
          legRightRef.current.rotation.x,
          0,
          smooth,
        );
      }
    }

    if (armLeftRef.current && armRightRef.current) {
      if (airborne) {
        armLeftRef.current.rotation.x = THREE.MathUtils.lerp(
          armLeftRef.current.rotation.x,
          -2.3,
          smooth,
        );
        armRightRef.current.rotation.x = THREE.MathUtils.lerp(
          armRightRef.current.rotation.x,
          -2.3,
          smooth,
        );
      } else if (playing) {
        armLeftRef.current.rotation.x = -Math.sin(phase) * 0.8;
        armRightRef.current.rotation.x = Math.sin(phase) * 0.8;
      } else {
        armLeftRef.current.rotation.x = THREE.MathUtils.lerp(
          armLeftRef.current.rotation.x,
          0,
          smooth,
        );
        armRightRef.current.rotation.x = THREE.MathUtils.lerp(
          armRightRef.current.rotation.x,
          0,
          smooth,
        );
      }
    }

    const lean = (LANE_XS[player.lane] - player.x) * 0.2;
    if (engine.status === "over") {
      fallRef.current = Math.min(1, fallRef.current + delta * 3);
    } else {
      fallRef.current = Math.max(0, fallRef.current - delta * 6);
    }

    const targetPitch = rolling ? 1.15 : airborne ? 0.16 : 0;
    body.rotation.x = THREE.MathUtils.lerp(body.rotation.x, targetPitch, smooth);
    body.scale.y = THREE.MathUtils.lerp(body.scale.y, rolling ? 0.62 : 1, smooth);
    body.rotation.z = THREE.MathUtils.lerp(
      body.rotation.z,
      lean - fallRef.current * 1.5,
      Math.min(1, delta * 10),
    );
  });

  const ring = useMemo(() => new THREE.RingGeometry(0.46, 0.58, 32), []);

  return (
    <group ref={rootRef}>
      <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]} geometry={ring}>
        <meshBasicMaterial
          color="#22e6ff"
          transparent
          opacity={0.45}
          toneMapped={false}
          side={THREE.DoubleSide}
        />
      </mesh>

      <group ref={bodyRef}>
        <group ref={legLeftRef} position={[-0.14, 0.82, 0]}>
          <mesh position={[0, -0.4, 0]}>
            <boxGeometry args={[0.19, 0.8, 0.22]} />
            <meshStandardMaterial color="#2a3550" roughness={0.7} />
          </mesh>
          <mesh position={[0, -0.76, -0.07]}>
            <boxGeometry args={[0.22, 0.12, 0.36]} />
            <meshStandardMaterial color="#e9f4ff" emissive="#6ee7ff" emissiveIntensity={0.5} />
          </mesh>
        </group>

        <group ref={legRightRef} position={[0.14, 0.82, 0]}>
          <mesh position={[0, -0.4, 0]}>
            <boxGeometry args={[0.19, 0.8, 0.22]} />
            <meshStandardMaterial color="#2a3550" roughness={0.7} />
          </mesh>
          <mesh position={[0, -0.76, -0.07]}>
            <boxGeometry args={[0.22, 0.12, 0.36]} />
            <meshStandardMaterial color="#e9f4ff" emissive="#6ee7ff" emissiveIntensity={0.5} />
          </mesh>
        </group>

        <mesh position={[0, 1.12, 0]}>
          <boxGeometry args={[0.52, 0.62, 0.34]} />
          <meshStandardMaterial
            color="#22e6ff"
            emissive="#0bbfd6"
            emissiveIntensity={0.55}
            roughness={0.45}
          />
        </mesh>

        <mesh position={[0, 1.14, 0.24]}>
          <boxGeometry args={[0.36, 0.44, 0.2]} />
          <meshStandardMaterial
            color="#ff3ea5"
            emissive="#ff3ea5"
            emissiveIntensity={0.6}
            roughness={0.5}
          />
        </mesh>

        <mesh position={[0, 1.58, 0]}>
          <sphereGeometry args={[0.2, 20, 16]} />
          <meshStandardMaterial color="#f3c99f" roughness={0.65} />
        </mesh>

        <mesh position={[0, 1.76, 0.02]}>
          <boxGeometry args={[0.36, 0.1, 0.36]} />
          <meshStandardMaterial color="#0f1a2c" roughness={0.6} />
        </mesh>

        <mesh position={[0, 1.63, -0.19]}>
          <boxGeometry args={[0.28, 0.08, 0.08]} />
          <meshBasicMaterial color="#8ff8ff" toneMapped={false} />
        </mesh>

        <group ref={armLeftRef} position={[-0.35, 1.33, 0]}>
          <mesh position={[0, -0.3, 0]}>
            <boxGeometry args={[0.15, 0.62, 0.18]} />
            <meshStandardMaterial
              color="#1dc7dc"
              emissive="#0bbfd6"
              emissiveIntensity={0.4}
              roughness={0.5}
            />
          </mesh>
          <mesh position={[0, -0.64, 0]}>
            <boxGeometry args={[0.16, 0.14, 0.2]} />
            <meshStandardMaterial color="#f3c99f" roughness={0.65} />
          </mesh>
        </group>

        <group ref={armRightRef} position={[0.35, 1.33, 0]}>
          <mesh position={[0, -0.3, 0]}>
            <boxGeometry args={[0.15, 0.62, 0.18]} />
            <meshStandardMaterial
              color="#1dc7dc"
              emissive="#0bbfd6"
              emissiveIntensity={0.4}
              roughness={0.5}
            />
          </mesh>
          <mesh position={[0, -0.64, 0]}>
            <boxGeometry args={[0.16, 0.14, 0.2]} />
            <meshStandardMaterial color="#f3c99f" roughness={0.65} />
          </mesh>
        </group>
      </group>
    </group>
  );
}
