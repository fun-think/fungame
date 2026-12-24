import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Sky } from "@react-three/drei";
import { CuboidCollider, Physics, RigidBody } from "@react-three/rapier";
import * as THREE from "three";
import { Model, MODELS } from "../game/assets";
import { cameraCtl, playerState, pollGamepad } from "../game/runtime";
import { useGameStore } from "../game/store";
import { CHECKPOINTS, PLATFORMS, type PlatformDef } from "../game/levelData";
import { Player } from "./Player";
import { Collectibles } from "./Collectibles";
import { Enemies } from "./Enemies";
import { Hazards } from "./Hazards";
import { Mechanics } from "./Mechanics";
import { Decorations } from "./Decorations";

const PLATFORM_LOOK: Record<NonNullable<PlatformDef["kind"]>, { path: string; unit: number; mid: number }> = {
  grass: { path: MODELS.grass, unit: 2.23, mid: 1 },
  dirt: { path: MODELS.dirt, unit: 2, mid: 1 },
  brick: { path: MODELS.brick, unit: 2.04, mid: 1.01 },
  crate: { path: MODELS.crate, unit: 2.02, mid: 1.01 },
};

function Platform({ def }: { def: PlatformDef }) {
  const [sx, sy, sz] = def.size;
  const look = PLATFORM_LOOK[def.kind ?? "grass"];
  return (
    <RigidBody type="fixed" colliders={false} position={def.pos}>
      <CuboidCollider args={[sx / 2, sy / 2, sz / 2]} friction={1} restitution={0} />
      <Model path={look.path} scale={[sx / look.unit, sy / (look.mid * 2), sz / look.unit]} />
    </RigidBody>
  );
}

function Sun() {
  const light = useRef<THREE.DirectionalLight>(null);
  const target = useMemo(() => new THREE.Object3D(), []);

  useFrame(() => {
    const p = playerState.position;
    const sun = light.current;
    if (!sun) return;
    sun.position.set(p.x + 18, p.y + 27, p.z + 12);
    target.position.set(p.x, p.y, p.z);
    target.updateMatrixWorld();
  });

  return (
    <>
      <ambientLight intensity={0.45} />
      <hemisphereLight args={["#d6eeff", "#7d9c6b", 0.75]} />
      <directionalLight
        ref={light}
        target={target}
        intensity={2.1}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-26}
        shadow-camera-right={26}
        shadow-camera-top={26}
        shadow-camera-bottom={-26}
        shadow-camera-near={1}
        shadow-camera-far={90}
        shadow-bias={-0.0006}
        shadow-normalBias={0.02}
      />
      <primitive object={target} />
    </>
  );
}

function SkyDome() {
  const ref = useRef<THREE.Group>(null);

  useFrame(() => {
    ref.current?.position.copy(playerState.position);
  });

  return (
    <group ref={ref}>
      <Sky
        distance={280}
        sunPosition={[70, 48, 30]}
        turbidity={5}
        rayleigh={1.4}
        mieCoefficient={0.004}
        mieDirectionalG={0.8}
      />
    </group>
  );
}

function GamepadInput() {
  useFrame((_, delta) => pollGamepad(delta));
  return null;
}

function CameraRig() {
  const { camera, gl } = useThree();
  const look = useRef(new THREE.Vector3(0, 1.2, 0));
  const desired = useMemo(() => new THREE.Vector3(), []);
  const focus = useMemo(() => new THREE.Vector3(), []);

  useFrame((_, delta) => {
    const p = playerState.position;
    const cp = Math.cos(cameraCtl.pitch);
    const sp = Math.sin(cameraCtl.pitch);
    desired.set(
      p.x + Math.sin(cameraCtl.yaw) * cp * cameraCtl.distance,
      p.y + 1.2 + sp * cameraCtl.distance,
      p.z + Math.cos(cameraCtl.yaw) * cp * cameraCtl.distance,
    );
    focus.set(p.x, p.y + 1.0, p.z);
    const k = 1 - Math.exp(-9 * Math.min(delta, 0.05));
    camera.position.lerp(desired, k);
    look.current.lerp(focus, Math.min(1, k * 1.5));
    camera.lookAt(look.current);

    if (useGameStore.getState().phase === "menu") cameraCtl.yaw += delta * 0.07;
  });

  useEffect(() => {
    const el = gl.domElement;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;

    const down = (e: PointerEvent) => {
      if (e.button !== 0) return;
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      el.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (!dragging) return;
      cameraCtl.yaw -= (e.clientX - lastX) * 0.006;
      cameraCtl.pitch = Math.min(1.15, Math.max(0.05, cameraCtl.pitch + (e.clientY - lastY) * 0.004));
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const up = (e: PointerEvent) => {
      dragging = false;
      if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      cameraCtl.distance = Math.min(22, Math.max(7, cameraCtl.distance + e.deltaY * 0.012));
    };

    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("wheel", wheel);
    };
  }, [gl]);

  return null;
}

function GameClock() {
  const acc = useRef(0);
  useFrame((_, delta) => {
    const store = useGameStore.getState();
    if (store.phase !== "playing") return;
    acc.current += delta;
    if (acc.current >= 0.18) {
      store.addTime(acc.current);
      acc.current = 0;
    }
  });
  return null;
}

function CheckpointRings() {
  return (
    <>
      {CHECKPOINTS.map((cp) => (
        <mesh
          key={cp.index}
          position={[cp.pos[0], cp.pos[1] - 1.14, cp.pos[2]]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <torusGeometry args={[1.5, 0.05, 8, 36]} />
          <meshStandardMaterial color="#8ef1ff" emissive="#2fbfe0" emissiveIntensity={0.9} />
        </mesh>
      ))}
    </>
  );
}

function CheckpointSensor() {
  useFrame(() => {
    const store = useGameStore.getState();
    if (store.phase !== "playing") return;
    const p = playerState.position;
    for (const cp of CHECKPOINTS) {
      if (cp.index <= store.checkpointIndex) continue;
      const dx = p.x - cp.pos[0];
      const dy = p.y - cp.pos[1];
      const dz = p.z - cp.pos[2];
      if (dx * dx + dz * dz < 9 && Math.abs(dy) < 3) {
        store.setCheckpoint(cp.pos, cp.index);
      }
    }
  });
  return null;
}

export function GameWorld() {
  const phase = useGameStore((s) => s.phase);

  return (
    <>
      <color attach="background" args={["#bfe6f7"]} />
      <fog attach="fog" args={["#c7e6f7", 60, 200]} />
      <SkyDome />
      <Sun />
      <GamepadInput />
      <CameraRig />
      <GameClock />
      <CheckpointSensor />
      <CheckpointRings />

      <Physics gravity={[0, -32, 0]} paused={phase !== "playing"} timeStep={1 / 60} interpolate>
        {PLATFORMS.map((def, i) => (
          <Platform key={`platform-${i}`} def={def} />
        ))}
        <Mechanics />
        <Player />
      </Physics>

      <Collectibles />
      <Enemies />
      <Hazards />
      <Decorations />
    </>
  );
}
