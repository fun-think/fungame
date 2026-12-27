import { useEffect } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { AssetMap } from "./assets";
import type { ActorAsset, ActorKey } from "./actors";
import type { EnemyKind } from "../game/config";
import { Arena } from "./Arena";
import { BladeField } from "./BladeField";
import { Bloom } from "./Bloom";
import { BoltField } from "./BoltField";
import { CameraRig } from "./CameraRig";
import { Effects } from "./Effects";
import { EnemyField } from "./EnemyField";
import { Floaters } from "./Floaters";
import { GameLoop } from "./GameLoop";
import { GemField } from "./GemField";
import { PlayerView } from "./PlayerView";

export interface GameAssets {
  statics: AssetMap;
  actors: Record<ActorKey, ActorAsset>;
}

/** 每种敌人对应的 ComfyUI 模型 */
export const ENEMY_ACTOR: Record<EnemyKind, ActorKey> = {
  crawler: "crawler",
  swarmer: "swarmer",
  brute: "brute",
  warden: "warden",
  boss: "boss",
};

/** Cheap procedural IBL so the metallic pieces of the models read properly. */
function Environment() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const texture = pmrem.fromScene(room, 0.04).texture;
    scene.environment = texture;
    scene.environmentIntensity = 0.35;
    pmrem.dispose();
    return () => {
      texture.dispose();
      scene.environment = null;
    };
  }, [gl, scene]);
  return null;
}

export function GameCanvas({ assets }: { assets: GameAssets }) {
  return (
    <Canvas
      dpr={[1, 1.75]}
      gl={{ antialias: false, alpha: false, powerPreference: "high-performance" }}
      camera={{ fov: 40, near: 0.4, far: 180, position: [0, 24, 18] }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.08;
      }}
    >
      <color attach="background" args={["#04050c"]} />
      <fogExp2 attach="fog" args={["#04050c", 0.011]} />

      <Environment />
      <ambientLight intensity={0.42} color="#6a82e0" />
      <hemisphereLight args={["#4a6fe0", "#0a0c18", 0.6]} />
      <directionalLight position={[16, 26, 12]} intensity={1.65} color="#e4f0ff" />
      <directionalLight position={[-18, 14, -16]} intensity={0.85} color="#8a5bff" />

      <Arena shard={assets.statics.shard} />
      <PlayerView actor={assets.actors.hero} />
      <BladeField />
      <BoltField />
      {(Object.keys(ENEMY_ACTOR) as EnemyKind[]).map((kind) => (
        <EnemyField key={kind} kind={kind} actor={assets.actors[ENEMY_ACTOR[kind]]} />
      ))}
      <GemField asset={assets.statics.gem} />
      <Effects />
      <Floaters />

      <CameraRig />
      <GameLoop />
      <Bloom />
    </Canvas>
  );
}
