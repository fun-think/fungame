import { useEffect, useRef } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { useGameStore } from "../game/store";

export default function Flashlight() {
  const camera = useThree((state) => state.camera);
  const group = useRef<THREE.Group>(null);
  const light = useRef<THREE.SpotLight>(null);
  const target = useRef<THREE.Object3D>(null);

  useEffect(() => {
    if (light.current && target.current) {
      light.current.target = target.current;
    }
  }, []);

  useFrame(() => {
    const state = useGameStore.getState();
    if (!group.current) return;
    group.current.position.copy(camera.position);
    group.current.quaternion.copy(camera.quaternion);

    const on = state.phase === "playing" && state.flashlight && state.battery > 0;
    if (light.current) {
      let intensity = on ? 58 : 0;
      if (on && state.battery < 0.22 && Math.random() < 0.1) intensity *= 0.12;
      light.current.intensity = intensity;
    }
  });

  return (
    <group ref={group}>
      <spotLight
        ref={light}
        color="#f6ecd9"
        intensity={58}
        position={[0.14, -0.12, 0]}
        angle={0.46}
        penumbra={0.55}
        distance={30}
        decay={1.5}
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-bias={-0.0005}
        shadow-normalBias={0.02}
        shadow-camera-near={0.2}
        shadow-camera-far={30}
      />
      <object3D ref={target} position={[0.14, -0.12, -1]} />
    </group>
  );
}
