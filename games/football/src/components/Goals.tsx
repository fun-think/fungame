import { useMemo } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import { PITCH } from "../game/config";
import { useGame } from "../game/GameContext";

function makeNetGeometry(side: number) {
  const positions: number[] = [];
  const x0 = side * PITCH.halfLength;
  const x1 = side * (PITCH.halfLength + PITCH.netDepth);
  const z0 = -PITCH.goalWidth / 2;
  const z1 = PITCH.goalWidth / 2;
  const frontTop = PITCH.goalHeight;
  const backTop = 1.15;
  const push = (a: THREE.Vector3, b: THREE.Vector3) => {
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z);
  };
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

  // back wall
  const cols = 10;
  const rows = 7;
  for (let i = 0; i <= cols; i++) {
    const z = z0 + ((z1 - z0) * i) / cols;
    push(v(x1, 0, z), v(x1, backTop, z));
  }
  for (let j = 0; j <= rows; j++) {
    const y = (backTop * j) / rows;
    push(v(x1, y, z0), v(x1, y, z1));
  }
  // side walls
  for (const z of [z0, z1]) {
    for (let i = 0; i <= 7; i++) {
      const x = x0 + ((x1 - x0) * i) / 7;
      push(v(x, 0, z), v(x, backTop, z));
    }
    for (let j = 0; j <= rows; j++) {
      const y = (backTop * j) / rows;
      push(v(x0, y, z), v(x1, y, z));
    }
  }
  // sloped roof
  for (let i = 0; i <= cols; i++) {
    const z = z0 + ((z1 - z0) * i) / cols;
    push(v(x0, frontTop, z), v(x1, backTop, z));
  }
  for (let j = 0; j <= 5; j++) {
    const t = j / 5;
    const x = x0 + (x1 - x0) * t;
    const y = frontTop + (backTop - frontTop) * t;
    push(v(x, y, z0), v(x, y, z1));
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  return geometry;
}

function Goal({ side }: { side: -1 | 1 }) {
  const { world } = useGame();
  const netRef = useRef<THREE.Group>(null);
  const netGeo = useMemo(() => makeNetGeometry(side), [side]);
  const ripple = useRef(0);
  const lastPhase = useRef(world.phase);

  useFrame((_, delta) => {
    if (world.phase === "celebrating" && lastPhase.current !== "celebrating") {
      const scoredHere =
        (world.goalTeam === "home" && side === 1) || (world.goalTeam === "away" && side === -1);
      if (scoredHere) ripple.current = 1.4;
    }
    lastPhase.current = world.phase;
    ripple.current = Math.max(0, ripple.current - delta * 2.2);
    if (netRef.current) {
      netRef.current.position.x = Math.sin(ripple.current * 26) * 0.035 * ripple.current;
      netRef.current.scale.y = 1 - Math.sin(ripple.current * 18) * 0.015 * ripple.current;
    }
  });

  const x = side * PITCH.halfLength;
  const backX = side * (PITCH.halfLength + PITCH.netDepth);
  const postZ = PITCH.goalWidth / 2;
  const white = "#f2ffff";

  return (
    <group>
      <group ref={netRef}>
        <lineSegments geometry={netGeo}>
          <lineBasicMaterial
            color={white}
            transparent
            opacity={0.3}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </lineSegments>
      </group>

      {/* posts + crossbar */}
      {[-1, 1].map((sz) => (
        <mesh key={sz} position={[x, PITCH.goalHeight / 2, sz * postZ]} castShadow>
          <cylinderGeometry args={[0.065, 0.075, PITCH.goalHeight, 12]} />
          <meshStandardMaterial color={white} roughness={0.28} metalness={0.45} />
        </mesh>
      ))}
      <mesh
        position={[x, PITCH.goalHeight, 0]}
        rotation-x={Math.PI / 2}
        castShadow
      >
        <cylinderGeometry args={[0.065, 0.065, PITCH.goalWidth, 12]} />
        <meshStandardMaterial color={white} roughness={0.28} metalness={0.45} />
      </mesh>

      {/* rear frame */}
      {[-1, 1].map((sz) => (
        <mesh key={`back-${sz}`} position={[backX, 0.575, sz * postZ]}>
          <cylinderGeometry args={[0.045, 0.045, 1.15, 8]} />
          <meshStandardMaterial color="#d9fff2" roughness={0.4} metalness={0.3} />
        </mesh>
      ))}
      <mesh position={[backX, 1.15, 0]} rotation-x={Math.PI / 2}>
        <cylinderGeometry args={[0.045, 0.045, PITCH.goalWidth, 8]} />
        <meshStandardMaterial color="#d9fff2" roughness={0.4} metalness={0.3} />
      </mesh>

      {/* goal-mouth glow on the turf */}
      <mesh rotation-x={-Math.PI / 2} position={[x - side * 0.55, 0.016, 0]}>
        <planeGeometry args={[1.1, PITCH.goalWidth + 0.4]} />
        <meshBasicMaterial
          color={side === 1 ? "#22d3ee" : "#fb3b64"}
          transparent
          opacity={0.1}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}

export function Goals() {
  return (
    <group>
      <Goal side={1} />
      <Goal side={-1} />
    </group>
  );
}
