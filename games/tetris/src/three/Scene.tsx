import { useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Edges, Grid, OrbitControls } from "@react-three/drei";
import { Bloom, EffectComposer } from "@react-three/postprocessing";
import { RoundedBoxGeometry } from "three-stdlib";
import * as THREE from "three";
import { BOARD_H, BOARD_W, COLORS, PIECE_TYPES, type PieceType, shapeCells } from "../game/pieces";
import type { Snapshot } from "../game/engine";
import ClearFx from "./ClearFx";

const BLOCK_GEOMETRY = new RoundedBoxGeometry(0.95, 0.95, 0.95, 4, 0.09);
const GHOST_GEOMETRY = new THREE.BoxGeometry(0.94, 0.94, 0.94);

const MATERIALS = {} as Record<PieceType, THREE.MeshStandardMaterial>;
const ACTIVE_MATERIALS = {} as Record<PieceType, THREE.MeshStandardMaterial>;
for (const type of PIECE_TYPES) {
  MATERIALS[type] = new THREE.MeshStandardMaterial({
    color: COLORS[type],
    emissive: COLORS[type],
    emissiveIntensity: 0.3,
    roughness: 0.3,
    metalness: 0.2,
  });
  ACTIVE_MATERIALS[type] = new THREE.MeshStandardMaterial({
    color: COLORS[type],
    emissive: COLORS[type],
    emissiveIntensity: 0.8,
    roughness: 0.18,
    metalness: 0.25,
  });
}

const HALF_W = (BOARD_W - 1) / 2;
const HALF_H = (BOARD_H - 1) / 2;

function toWorld(x: number, y: number): [number, number, number] {
  return [x - HALF_W, HALF_H - y, 0];
}

function Block({ x, y, type, active }: { x: number; y: number; type: PieceType; active?: boolean }) {
  return (
    <mesh
      geometry={BLOCK_GEOMETRY}
      material={active ? ACTIVE_MATERIALS[type] : MATERIALS[type]}
      position={toWorld(x, y)}
      castShadow
      receiveShadow
    />
  );
}

function GhostBlock({ x, y, type }: { x: number; y: number; type: PieceType }) {
  return (
    <mesh geometry={GHOST_GEOMETRY} position={toWorld(x, y)}>
      <meshBasicMaterial color={COLORS[type]} transparent opacity={0.05} depthWrite={false} />
      <Edges threshold={20} color={COLORS[type]} transparent opacity={0.55} />
    </mesh>
  );
}

function Cage() {
  const { cage, grid } = useMemo(() => {
    const border: THREE.Vector3[] = [];
    const cells: THREE.Vector3[] = [];
    const line = (
      list: THREE.Vector3[],
      ax: number,
      ay: number,
      az: number,
      bx: number,
      by: number,
      bz: number,
    ) => {
      list.push(new THREE.Vector3(ax, ay, az), new THREE.Vector3(bx, by, bz));
    };
    const left = -HALF_W - 0.5;
    const right = HALF_W + 0.5;
    const top = HALF_H + 0.5;
    const bottom = -HALF_H - 0.5;
    const front = 0.62;
    const back = -0.75;

    line(border, left, top, front, right, top, front);
    line(border, left, bottom, front, right, bottom, front);
    line(border, left, top, front, left, bottom, front);
    line(border, right, top, front, right, bottom, front);

    for (let x = left + 1; x < right; x++) line(cells, x, top, front, x, bottom, front);
    for (let y = bottom + 1; y < top; y++) line(cells, left, y, front, right, y, front);

    for (const [cx, cy] of [
      [left, top],
      [right, top],
      [left, bottom],
      [right, bottom],
    ]) {
      line(border, cx, cy, front, cx, cy, back);
    }
    line(border, left, top, back, right, top, back);
    line(border, left, bottom, back, right, bottom, back);
    line(border, left, top, back, left, bottom, back);
    line(border, right, top, back, right, bottom, back);

    return {
      cage: new THREE.BufferGeometry().setFromPoints(border),
      grid: new THREE.BufferGeometry().setFromPoints(cells),
    };
  }, []);

  return (
    <>
      <lineSegments geometry={grid}>
        <lineBasicMaterial color="#35518f" transparent opacity={0.18} />
      </lineSegments>
      <lineSegments geometry={cage}>
        <lineBasicMaterial color="#5d82d6" transparent opacity={0.5} />
      </lineSegments>
      <mesh position={[0, 0, -0.78]} receiveShadow>
        <planeGeometry args={[BOARD_W, BOARD_H]} />
        <meshStandardMaterial color="#080d1c" metalness={0.7} roughness={0.45} />
      </mesh>
      <mesh position={[0, -HALF_H - 0.58, 0.3]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[BOARD_W + 1.6, 7]} />
        <meshStandardMaterial color="#0a1122" metalness={0.85} roughness={0.35} />
      </mesh>
    </>
  );
}

function Playfield({ state }: { state: Snapshot }) {
  const { board, active, ghostY, effects } = state;
  return (
    <group>
      <Cage />
      {board.map((row, y) =>
        row.map((cell, x) => (cell ? <Block key={`s-${x}-${y}`} x={x} y={y} type={cell} /> : null)),
      )}
      {active
        ? shapeCells(active.matrix).map(({ x, y }) => (
            <Block key={`a-${x}-${y}`} x={active.x + x} y={active.y + y} type={active.type} active />
          ))
        : null}
      {active && ghostY !== active.y
        ? shapeCells(active.matrix).map(({ x, y }) => (
            <GhostBlock key={`g-${x}-${y}`} x={active.x + x} y={ghostY + y} type={active.type} />
          ))
        : null}
      {effects.map((effect) => (
        <ClearFx key={effect.id} {...effect} />
      ))}
    </group>
  );
}

function ShakePlayfield({ state }: { state: Snapshot }) {
  const group = useRef<THREE.Group>(null);
  const impulse = useRef(0);
  const lastEffect = useRef(0);
  const age = useRef(0);

  const newest = state.effects[state.effects.length - 1];

  useEffect(() => {
    if (!newest || newest.id === lastEffect.current) return;
    lastEffect.current = newest.id;
    impulse.current = 0.12 + newest.rows.length * 0.1;
    age.current = 0;
  }, [newest]);

  useFrame((_, dt) => {
    const node = group.current;
    if (!node) return;
    if (impulse.current <= 0) {
      node.position.set(0, 0, 0);
      node.rotation.z = 0;
      return;
    }
    age.current += dt;
    const decay = Math.max(0, 1 - age.current / 0.5);
    if (decay === 0) {
      impulse.current = 0;
      node.position.set(0, 0, 0);
      node.rotation.z = 0;
      return;
    }
    const amp = impulse.current * decay * decay;
    const t = Date.now() * 0.001;
    node.position.x = Math.sin(t * 78) * amp;
    node.position.y = Math.cos(t * 103) * amp * 0.75;
    node.rotation.z = Math.sin(t * 66) * amp * 0.03;
  });

  return (
    <group ref={group}>
      <Playfield state={state} />
    </group>
  );
}

function Dust() {
  const points = useRef<THREE.Points>(null);
  const positions = useMemo(() => {
    const data = new Float32Array(600 * 3);
    for (let i = 0; i < 600; i++) {
      data[i * 3] = (Math.random() - 0.5) * 46;
      data[i * 3 + 1] = (Math.random() - 0.5) * 34;
      data[i * 3 + 2] = -26 + Math.random() * 26;
    }
    return data;
  }, []);

  useFrame((_, dt) => {
    if (points.current) points.current.rotation.y += dt * 0.015;
  });

  return (
    <points ref={points} position={[0, 0, -6]}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.11} color="#7c93ff" transparent opacity={0.45} depthWrite={false} sizeAttenuation />
    </points>
  );
}

function CameraRig() {
  const camera = useThree((s) => s.camera);
  const width = useThree((s) => s.size.width);
  const height = useThree((s) => s.size.height);

  useEffect(() => {
    const portrait = width / height < 1;
    camera.position.set(portrait ? 9 : 8, 3.5, portrait ? 47 : 34);
    camera.lookAt(0, 0, 0);
  }, [camera, width, height]);

  return null;
}

export default function Scene({ state }: { state: Snapshot }) {
  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      gl={{ antialias: true }}
      camera={{ position: [8, 3.5, 34], fov: 40, near: 0.1, far: 120 }}
    >
      <color attach="background" args={["#04060e"]} />
      <fog attach="fog" args={["#04060e", 42, 82]} />

      <ambientLight intensity={0.55} />
      <directionalLight
        position={[-9, 18, 16]}
        intensity={2.4}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-14}
        shadow-camera-right={14}
        shadow-camera-top={16}
        shadow-camera-bottom={-16}
      />
      <pointLight position={[9, 10, 10]} intensity={90} distance={44} color="#3f6bff" />
      <pointLight position={[-8, -10, 8]} intensity={60} distance={40} color="#b164ff" />

      <ShakePlayfield state={state} />
      <Dust />
      <CameraRig />
      <Grid
        position={[0, -10.8, 0]}
        args={[60, 60]}
        cellSize={1}
        cellThickness={0.5}
        cellColor="#16224a"
        sectionSize={5}
        sectionThickness={0.8}
        sectionColor="#2a3f74"
        fadeDistance={52}
        fadeStrength={1.4}
        infiniteGrid
      />

      <OrbitControls
        enablePan={false}
        enableDamping
        dampingFactor={0.08}
        minDistance={20}
        maxDistance={56}
        minPolarAngle={0.85}
        maxPolarAngle={1.72}
        rotateSpeed={0.5}
      />

      <EffectComposer>
        <Bloom intensity={0.9} luminanceThreshold={0.25} luminanceSmoothing={0.3} mipmapBlur />
      </EffectComposer>
    </Canvas>
  );
}
