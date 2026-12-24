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
import { GameLoop } from "./GameLoop";
import { GemField } from "./GemField";
import { PlayerView } from "./PlayerView";

export interface GameAssets {
  statics: AssetMap;
  actors: Record<ActorKey, ActorAsset>;
}

/** Which animated actor backs each enemy archetype. */
export const ENEMY_ACTOR: Record<EnemyKind, { key: ActorKey; height: number; tint?: string }> = {
  crawler: { key: "skeleton", height: 1.35 },
  swarmer: { key: "bat", height: 0.95 },
  brute: { key: "slime", height: 1.25 },
  warden: { key: "skeleton", height: 1.95, tint: "#b45cff" },
  boss: { key: "dragon", height: 3.3 },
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
        gl.toneMappingExposure = 1.06;
      }}
    >
      <color attach="background" args={["#04050c"]} />
      <fogExp2 attach="fog" args={["#04050c", 0.011]} />

      <Environment />
      <ambientLight intensity={0.3} color="#4a66c8" />
      <hemisphereLight args={["#3560b8", "#080a14", 0.45]} />
      <directionalLight position={[16, 26, 12]} intensity={1.55} color="#d8ebff" />
      <directionalLight position={[-18, 14, -16]} intensity={0.8} color="#8a5bff" />

      <Arena shard={assets.statics.shard} />
      <PlayerView actor={assets.actors.hero} />
      <BladeField />
      <BoltField />
      {(Object.keys(ENEMY_ACTOR) as EnemyKind[]).map((kind) => {
        const spec = ENEMY_ACTOR[kind];
        return (
          <EnemyField
            key={kind}
            kind={kind}
            actor={assets.actors[spec.key]}
            height={spec.height}
            tint={spec.tint}
          />
        );
      })}
      <GemField asset={assets.statics.gem} />
      <Effects />

      <CameraRig />
      <GameLoop />
      <Bloom />
    </Canvas>
  );
}
