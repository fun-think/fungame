import { Stars } from "@react-three/drei";
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import { useFrame, useThree } from "@react-three/fiber";
import { engine } from "../game/engine.ts";
import Track from "./Track.tsx";
import City from "./City.tsx";
import ObstacleField from "./ObstacleField.tsx";
import CoinField from "./CoinField.tsx";
import Player from "./Player.tsx";

function GameDriver() {
  useFrame((_, delta) => engine.update(delta));
  return null;
}

function CameraRig() {
  const camera = useThree((state) => state.camera);

  useFrame((_, delta) => {
    const player = engine.player;
    const smooth = 1 - Math.exp(-6 * delta);
    camera.position.x += (player.x * 0.3 - camera.position.x) * smooth;
    camera.lookAt(player.x * 0.18, 1.55, -10);
  });

  return null;
}

export default function Scene() {
  return (
    <>
      <color attach="background" args={["#05070f"]} />
      <fog attach="fog" args={["#070d1c", 48, 168]} />

      <ambientLight intensity={0.55} />
      <hemisphereLight args={["#4f7dff", "#0a0f1a", 0.6]} />
      <directionalLight position={[8, 18, 6]} intensity={1.1} color="#bcdcff" />
      <pointLight position={[0, 6, -26]} intensity={70} distance={90} color="#22e6ff" />
      <pointLight position={[0, 5, -84]} intensity={50} distance={80} color="#ff3ea5" />

      <Stars radius={170} depth={50} count={900} factor={4} saturation={0} fade speed={0.8} />

      <GameDriver />
      <CameraRig />
      <Track />
      <City />
      <ObstacleField />
      <CoinField />
      <Player />

      <EffectComposer multisampling={4}>
        <Bloom
          intensity={0.9}
          luminanceThreshold={0.35}
          luminanceSmoothing={0.2}
          mipmapBlur
          radius={0.6}
        />
        <Vignette offset={0.25} darkness={0.7} />
      </EffectComposer>
    </>
  );
}
