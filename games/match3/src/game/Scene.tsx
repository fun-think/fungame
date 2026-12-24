import { Suspense, useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { Grid } from "@react-three/drei";
import { CuboidCollider, Physics, RigidBody } from "@react-three/rapier";
import { Bloom, EffectComposer } from "@react-three/postprocessing";
import type { EcctrlHandle } from "ecctrl";
import { Board } from "./Board";
import { Player } from "./Player";

const CAMERA_OFFSET = new THREE.Vector3(0, 5.5, 8);
const CAMERA_LOOK_OFFSET = new THREE.Vector3(0, 1.2, 0);

function FollowCamera({ target }: { target: RefObject<EcctrlHandle | null> }) {
  const desired = useMemo(() => new THREE.Vector3(), []);
  const lookAt = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ camera }, delta) => {
    const position = target.current?.currPos;
    if (!position) return;
    desired.copy(position).add(CAMERA_OFFSET);
    camera.position.lerp(desired, 1 - Math.exp(-4 * delta));
    lookAt.copy(position).add(CAMERA_LOOK_OFFSET);
    camera.lookAt(lookAt);
  });

  return null;
}

function Ground() {
  return (
    <>
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[20, 0.5, 20]} position={[0, -0.5, 0]} />
      </RigidBody>
      <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[40, 40]} />
        <meshStandardMaterial color="#101c29" roughness={0.95} metalness={0.05} />
      </mesh>
      <Grid
        position={[0, 0.01, 0]}
        args={[40, 40]}
        cellSize={1.2}
        cellThickness={0.6}
        cellColor="#1f3347"
        sectionSize={6}
        sectionThickness={1}
        sectionColor="#2f4d6b"
        fadeDistance={30}
        fadeStrength={2}
        infiniteGrid
      />
    </>
  );
}

export function Scene() {
  const playerRef = useRef<EcctrlHandle>(null);

  return (
    <>
      <color attach="background" args={["#0a1420"]} />
      <fog attach="fog" args={["#0a1420", 20, 48]} />
      <hemisphereLight color="#c8e1ff" groundColor="#152030" intensity={0.7} />
      <directionalLight
        castShadow
        position={[8, 12, 6]}
        intensity={1.8}
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-left={-14}
        shadow-camera-right={14}
        shadow-camera-top={14}
        shadow-camera-bottom={-14}
        shadow-bias={-0.0005}
      />

      <Suspense fallback={null}>
        <Physics gravity={[0, -12, 0]}>
          <Ground />
          <Board />
          <Player handleRef={playerRef} />
        </Physics>
      </Suspense>

      <FollowCamera target={playerRef} />

      <EffectComposer multisampling={0}>
        <Bloom intensity={0.5} luminanceThreshold={0.8} luminanceSmoothing={0.2} mipmapBlur />
      </EffectComposer>
    </>
  );
}
