/** 视差背景：ComfyUI 天空挂画 + 程序化圆丘层次 + 漂浮云朵 + ComfyUI 卡通树。 */
import { useFrame, useLoader } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { LevelDef, Theme } from "../game/levels";
import { MODELS, TEX, TintedModel } from "./assets";

const SKY_BY_THEME: Record<Theme, string> = { day: TEX.skyDay, sunset: TEX.skySunset, night: TEX.skyNight };

const PALETTE: Record<Theme, { hills: [string, string, string]; cloud: string }> = {
  day: { hills: ["#8fd6a8", "#5cc06a", "#3fa254"], cloud: "#ffffff" },
  sunset: { hills: ["#e08a76", "#c25a52", "#8f3f4a"], cloud: "#ffe0c8" },
  night: { hills: ["#254a68", "#1c3856", "#142a45"], cloud: "#aebfe0" },
};

function rnd(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export function Backdrop({ theme, level }: { theme: Theme; level: LevelDef }) {
  const skyTex = useLoader(THREE.TextureLoader, SKY_BY_THEME[theme]);
  useEffect(() => {
    skyTex.colorSpace = THREE.SRGBColorSpace;
    skyTex.needsUpdate = true;
  }, [skyTex]);

  const skyRef = useRef<THREE.Group>(null);
  const cloudRef = useRef<THREE.Group>(null);

  const clouds = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => ({
        x: -24 + i * 21 + rnd(i + 11) * 12,
        y: 8.5 + rnd(i + 5) * 6,
        z: -18 - (i % 3) * 4,
        s: 0.8 + rnd(i + 17) * 0.9,
        v: 0.25 + rnd(i + 23) * 0.35,
      })),
    [],
  );

  useFrame((state, delta) => {
    const cam = state.camera;
    const dt = Math.min(delta, 0.05);
    if (skyRef.current) skyRef.current.position.x = cam.position.x * 0.96;
    if (cloudRef.current) {
      cloudRef.current.position.x = cam.position.x * 0.38;
      cloudRef.current.children.forEach((c, i) => {
        c.position.x += clouds[i].v * dt;
        if (c.position.x > 190) c.position.x = -30;
      });
    }
  });

  const pal = PALETTE[theme];

  return (
    <group>
      {/* 天空挂画 */}
      <group ref={skyRef}>
        <mesh position={[0, -14, -50]} renderOrder={-10}>
          <planeGeometry args={[130, 100]} />
          <meshBasicMaterial map={skyTex} toneMapped={false} depthWrite={false} fog={false} />
        </mesh>
      </group>

      {/* 云朵 */}
      <group ref={cloudRef}>
        {clouds.map((c, i) => (
          <group key={i} position={[c.x, c.y, c.z]} scale={c.s}>
            <mesh position={[0, 0, 0]} scale={[2.4, 1.2, 0.8]}>
              <sphereGeometry args={[1, 14, 10]} />
              <meshStandardMaterial color={pal.cloud} roughness={1} metalness={0} emissive={pal.cloud} emissiveIntensity={theme === "night" ? 0.05 : 0.12} />
            </mesh>
            <mesh position={[1.9, -0.3, 0.1]} scale={[1.7, 0.95, 0.7]}>
              <sphereGeometry args={[1, 14, 10]} />
              <meshStandardMaterial color={pal.cloud} roughness={1} metalness={0} emissive={pal.cloud} emissiveIntensity={theme === "night" ? 0.05 : 0.12} />
            </mesh>
            <mesh position={[-1.8, -0.35, -0.1]} scale={[1.5, 0.85, 0.7]}>
              <sphereGeometry args={[1, 14, 10]} />
              <meshStandardMaterial color={pal.cloud} roughness={1} metalness={0} emissive={pal.cloud} emissiveIntensity={theme === "night" ? 0.05 : 0.12} />
            </mesh>
          </group>
        ))}
      </group>

      {/* 关卡里的 ComfyUI 卡通树（游戏平面后一层） */}
      {level.trees.map((t, i) => (
        <TintedModel
          key={i}
          path={MODELS.tree}
          position={[t.x, t.y, -1.4]}
          rotation-y={t.flip ? -0.55 : 0.55}
          scale={t.s * 0.92}
          emissive={theme === "night" ? 0.16 : 0.08}
          emissiveColor={theme === "night" ? "#7fb7ff" : "#fff1d2"}
        />
      ))}
    </group>
  );
}
