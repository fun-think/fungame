import { useEffect } from "react";
import { Arena } from "./Arena";
import { BulletSystem } from "./BulletSystem";
import { Enemies } from "./Enemies";
import { EffectRenderer } from "./EffectRenderer";
import { Player } from "./Player";
import { PickupRenderer } from "./PickupRenderer";
import { resetCombat } from "./combat";
import { clearEffects } from "./effects";
import { clearPickups } from "./pickups";

export function GameWorld() {
  useEffect(() => {
    return () => {
      resetCombat();
      clearEffects();
      clearPickups();
    };
  }, []);

  return (
    <>
      <Lights />
      <Arena />
      <Player />
      <Enemies />
      <BulletSystem />
      <PickupRenderer />
      <EffectRenderer />
    </>
  );
}

function Lights() {
  return (
    <>
      <ambientLight intensity={0.56} color="#93b5ff" />
      <hemisphereLight args={["#5478ff", "#0a0a12", 0.86]} />
      <directionalLight
        position={[16, 26, 12]}
        intensity={1.6}
        color="#d6e8ff"
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-left={-36}
        shadow-camera-right={36}
        shadow-camera-top={36}
        shadow-camera-bottom={-36}
        shadow-camera-near={1}
        shadow-camera-far={80}
        shadow-bias={-0.0004}
      />
      <pointLight position={[-20, 7, -20]} color="#18c8ff" intensity={90} distance={48} decay={2} />
      <pointLight position={[20, 7, 20]} color="#ff2f7d" intensity={90} distance={48} decay={2} />
    </>
  );
}
