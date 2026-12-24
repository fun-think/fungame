import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import * as THREE from "three";
import { PITCH } from "../game/config";
import { useGame } from "../game/GameContext";
import { input } from "../game/input";
import { clamp, norm, sub } from "../game/math";

const CYAN = new THREE.Color("#4bf3ff");
const GOLD = new THREE.Color("#ffd166");
const RED = new THREE.Color("#fb3b64");

export function AimIndicator() {
  const { world } = useGame();
  const group = useRef<THREE.Group>(null);
  const shaft = useRef<THREE.Mesh>(null);
  const head = useRef<THREE.Mesh>(null);
  const ring = useRef<THREE.Mesh>(null);
  const lineMat = useRef<THREE.MeshBasicMaterial>(null);
  const headMat = useRef<THREE.MeshBasicMaterial>(null);
  const ringMat = useRef<THREE.MeshBasicMaterial>(null);
  const color = useRef(new THREE.Color());

  useFrame(() => {
    if (!group.current) return;
    const p = world.userPlayer;
    const active =
      world.phase === "playing" && world.charging && p !== null && world.ball.ownerId === p.id;
    group.current.visible = active;
    if (!active || !p) return;

    const dir = p.team === "home" ? 1 : -1;
    const move = input.move();
    const goalZ =
      move.z < -0.2
        ? -PITCH.goalWidth / 2 + 0.55
        : move.z > 0.2
          ? PITCH.goalWidth / 2 - 0.55
          : clamp(p.pos.z * 0.12, -0.65, 0.65);
    const goal = { x: dir * PITCH.halfLength, z: goalZ };
    const aim = norm(sub(goal, p.pos));
    const angle = Math.atan2(aim.x, aim.z);
    let length = 3.5 + world.charge * 9;
    const dx = goal.x - p.pos.x;
    if (Math.abs(aim.x) > 0.02) {
      const toLine = dx / aim.x;
      if (toLine > 1.2) length = Math.min(length, toLine);
    }
    length = clamp(length, 1.5, 16);

    group.current.position.set(p.pos.x, 0.035, p.pos.z);
    group.current.rotation.y = angle;
    if (shaft.current) {
      shaft.current.position.z = length * 0.5;
      shaft.current.scale.z = length;
    }
    if (head.current) head.current.position.z = length;
    if (ring.current) ring.current.position.z = length;

    const t = world.charge;
    color.current.copy(t < 0.58 ? CYAN : t < 0.84 ? GOLD : RED);
    if (lineMat.current) {
      lineMat.current.color.copy(color.current);
      lineMat.current.opacity = 0.35 + t * 0.4;
    }
    if (headMat.current) {
      headMat.current.color.copy(color.current);
      headMat.current.opacity = 0.5 + t * 0.4;
    }
    if (ringMat.current) {
      ringMat.current.color.copy(color.current);
      ringMat.current.opacity = 0.45 + t * 0.4;
    }
  });

  return (
    <group ref={group} visible={false}>
      <mesh ref={shaft}>
        <boxGeometry args={[0.11, 0.01, 1]} />
        <meshBasicMaterial
          ref={lineMat}
          color="#4bf3ff"
          transparent
          opacity={0.55}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>
      <mesh ref={head} rotation-x={Math.PI / 2}>
        <coneGeometry args={[0.24, 0.6, 4]} />
        <meshBasicMaterial
          ref={headMat}
          color="#4bf3ff"
          transparent
          opacity={0.7}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>
      <mesh ref={ring} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[0.28, 0.38, 32]} />
        <meshBasicMaterial
          ref={ringMat}
          color="#4bf3ff"
          transparent
          opacity={0.6}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}
