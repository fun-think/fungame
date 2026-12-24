import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type { Points } from "three";
import { useGame } from "../game/store";

const COUNT = 110;

/** 跟随镜头漂移的微光尘埃，让空气有体积感。 */
export function FloatingDust() {
  const points = useRef<Points>(null);
  const positions = useMemo(() => {
    const array = new Float32Array(COUNT * 3);
    for (let i = 0; i < COUNT; i += 1) {
      array[i * 3] = (Math.random() - 0.5) * 24;
      array[i * 3 + 1] = Math.random() * 11 - 1.5;
      array[i * 3 + 2] = (Math.random() - 0.5) * 24;
    }
    return array;
  }, []);

  useFrame(({ clock }) => {
    const state = useGame.getState();
    const current = state.platforms[state.currentIndex];
    if (!current || !points.current) return;
    const next = state.platforms[state.currentIndex + 1];
    const focusX = next ? (current.x + next.x) * 0.5 : current.x;
    const focusZ = next ? (current.z + next.z) * 0.5 : current.z;
    points.current.position.set(focusX, 3.2, focusZ);
    points.current.rotation.y = clock.elapsedTime * 0.012;
  });

  return (
    <points ref={points} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        size={0.055}
        color="#FFF8E9"
        transparent
        opacity={0.68}
        depthWrite={false}
        sizeAttenuation
        toneMapped={false}
      />
    </points>
  );
}
