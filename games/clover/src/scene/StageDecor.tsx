/** 关卡机关与装饰：弹簧、地刺、检查点旗、终点旗杆、移动木平台。全部逐帧从引擎读取状态。 */
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { getEngine } from "../game/session";
import type { LevelDef } from "../game/levels";
import { makeFlagTexture, makePlankTexture } from "./canvasTextures";

const POLE_H = 5.6;

export function Springs({ level }: { level: LevelDef }) {
  const refs = useRef<(THREE.Group | null)[]>([]);
  const coilMat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#c9ced8", metalness: 0.85, roughness: 0.28 }), []);
  const capMat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#ff4d4d", metalness: 0.3, roughness: 0.35, emissive: "#ff2d2d", emissiveIntensity: 0.12 }), []);
  const baseMat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#7a4a1e", roughness: 0.6, metalness: 0.2 }), []);
  useEffect(
    () => () => {
      coilMat.dispose();
      capMat.dispose();
      baseMat.dispose();
    },
    [coilMat, capMat, baseMat],
  );
  useFrame(() => {
    const e = getEngine();
    if (!e) return;
    for (let i = 0; i < level.springs.length; i++) {
      const g = refs.current[i];
      const s = e.springs[i];
      if (!g || !s) continue;
      const k = s.anim > 0 ? Math.sin((s.anim / 0.3) * Math.PI) : 0;
      g.scale.y = 1 - k * 0.45;
    }
  });
  return (
    <>
      {level.springs.map((s, i) => (
        <group key={i} position={[s.x, s.y, 0]}>
          <mesh position={[0, 0.06, 0]} material={baseMat} castShadow receiveShadow>
            <boxGeometry args={[0.82, 0.12, 0.82]} />
          </mesh>
          <group
            ref={(r) => {
              refs.current[i] = r;
            }}
          >
            {[0.16, 0.3, 0.44].map((y, k) => (
              <mesh key={k} position={[0, y, 0]} material={coilMat} castShadow>
                <torusGeometry args={[0.26 - k * 0.02, 0.055, 8, 20]} />
              </mesh>
            ))}
            <mesh position={[0, 0.58, 0]} material={capMat} castShadow>
              <cylinderGeometry args={[0.36, 0.4, 0.12, 24]} />
            </mesh>
          </group>
        </group>
      ))}
    </>
  );
}

export function Spikes({ level }: { level: LevelDef }) {
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#b9c2cf", metalness: 0.8, roughness: 0.3, emissive: "#2a3140", emissiveIntensity: 0.3 }), []);
  const baseMat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#4a3a55", roughness: 0.6, metalness: 0.3 }), []);
  useEffect(
    () => () => {
      mat.dispose();
      baseMat.dispose();
    },
    [mat, baseMat],
  );
  return (
    <>
      {level.spikes.map((s, i) => (
        <group key={i} position={[s.x, s.y, 0]}>
          <mesh position={[0, 0.05, 0]} material={baseMat} castShadow receiveShadow>
            <boxGeometry args={[0.92, 0.1, 0.92]} />
          </mesh>
          {[
            [-0.22, -0.22],
            [0.22, -0.22],
            [-0.22, 0.22],
            [0.22, 0.22],
          ].map(([dx, dz], k) => (
            <mesh key={k} position={[dx, 0.3, dz]} material={mat} castShadow>
              <coneGeometry args={[0.14, 0.46, 8]} />
            </mesh>
          ))}
        </group>
      ))}
    </>
  );
}

export function Checkpoints({ level }: { level: LevelDef }) {
  const flagMat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#8ea2b8", roughness: 0.6, metalness: 0.05, side: THREE.DoubleSide }), []);
  const poleMat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#e8d8b0", roughness: 0.4, metalness: 0.3 }), []);
  const baseMat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#8a8f9a", roughness: 0.7, metalness: 0.1 }), []);
  const flags = useRef<(THREE.Mesh | null)[]>([]);
  const glows = useRef<(THREE.Mesh | null)[]>([]);
  useEffect(
    () => () => {
      flagMat.dispose();
      poleMat.dispose();
      baseMat.dispose();
    },
    [flagMat, poleMat, baseMat],
  );
  useFrame((state) => {
    const e = getEngine();
    if (!e) return;
    const t = state.clock.elapsedTime;
    for (let i = 0; i < level.checkpoints.length; i++) {
      const f = flags.current[i];
      const g = glows.current[i];
      const on = e.cpFlags[i];
      if (f) {
        const m = f.material as THREE.MeshStandardMaterial;
        m.color.set(on ? "#ffd34d" : "#8ea2b8");
        m.emissive.set(on ? "#ffae1f" : "#000000");
        m.emissiveIntensity = on ? 0.5 + 0.15 * Math.sin(t * 4 + i) : 0;
        f.rotation.y = Math.sin(t * 3 + i) * 0.25;
      }
      if (g) {
        g.visible = !!on;
        const s = 1 + 0.12 * Math.sin(t * 5);
        g.scale.set(s, 1, s);
      }
    }
  });
  return (
    <>
      {level.checkpoints.map((cp, i) => (
        <group key={i} position={[cp.x, cp.y, 0]}>
          <mesh position={[0, 0.1, 0]} material={baseMat} castShadow receiveShadow>
            <cylinderGeometry args={[0.26, 0.32, 0.2, 14]} />
          </mesh>
          <mesh position={[0, 1.35, 0]} material={poleMat} castShadow>
            <cylinderGeometry args={[0.045, 0.055, 2.5, 10]} />
          </mesh>
          <mesh position={[0, 2.66, 0]} material={poleMat} castShadow>
            <sphereGeometry args={[0.1, 12, 10]} />
          </mesh>
          <mesh
            ref={(r) => {
              flags.current[i] = r;
            }}
            position={[0.42, 2.15, 0]}
            material={flagMat}
            castShadow
          >
            <planeGeometry args={[0.78, 0.5, 4, 1]} />
          </mesh>
          <mesh
            ref={(r) => {
              glows.current[i] = r;
            }}
            position={[0, 0.13, 0]}
            rotation-x={-Math.PI / 2}
            visible={false}
          >
            <ringGeometry args={[0.42, 0.56, 24]} />
            <meshBasicMaterial color="#ffd34d" transparent opacity={0.75} side={THREE.DoubleSide} toneMapped={false} />
          </mesh>
        </group>
      ))}
    </>
  );
}

export function Flagpole({ level }: { level: LevelDef }) {
  const flagTex = useMemo(() => makeFlagTexture(), []);
  const flagMat = useMemo(() => new THREE.MeshStandardMaterial({ map: flagTex, side: THREE.DoubleSide, roughness: 0.7, metalness: 0 }), [flagTex]);
  const poleMat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#ffd75e", metalness: 0.8, roughness: 0.22, emissive: "#7a5200", emissiveIntensity: 0.25 }), []);
  const baseMat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#7c828e", roughness: 0.55, metalness: 0.2 }), []);
  const flagRef = useRef<THREE.Mesh>(null);
  const glowRef = useRef<THREE.Mesh>(null);
  useEffect(
    () => () => {
      flagTex.dispose();
      flagMat.dispose();
      poleMat.dispose();
      baseMat.dispose();
    },
    [flagTex, flagMat, poleMat, baseMat],
  );
  useFrame((state) => {
    const e = getEngine();
    const f = flagRef.current;
    if (!e || !f) return;
    const t = state.clock.elapsedTime;
    const lowered = e.flagAnim;
    // 本地位移（group 已在 level.flag.y 处）
    f.position.y = POLE_H - 0.62 - lowered * (POLE_H - 1.5);
    f.rotation.y = Math.sin(t * 3.2) * 0.16;
    f.scale.x = 1 + Math.sin(t * 5) * 0.04;
    if (glowRef.current) {
      const unlocked = e.player.star > 0 ? false : true;
      void unlocked;
      const k = 1 + 0.15 * Math.sin(t * 4);
      glowRef.current.scale.set(k, 1, k);
      (glowRef.current.material as THREE.MeshBasicMaterial).opacity = 0.35 + 0.2 * Math.sin(t * 4);
    }
  });
  const fx = level.flag.x;
  const fy = level.flag.y;
  return (
    <group position={[fx, fy, 0]}>
      <mesh position={[0, 0.14, 0]} material={baseMat} castShadow receiveShadow>
        <cylinderGeometry args={[0.32, 0.42, 0.28, 16]} />
      </mesh>
      <mesh position={[0, POLE_H / 2, 0]} material={poleMat} castShadow>
        <cylinderGeometry args={[0.055, 0.075, POLE_H, 12]} />
      </mesh>
      <mesh position={[0, POLE_H + 0.1, 0]} material={poleMat} castShadow>
        <sphereGeometry args={[0.19, 16, 12]} />
      </mesh>
      <mesh ref={flagRef} position={[0.62, POLE_H - 0.62, 0]} material={flagMat} castShadow>
        <planeGeometry args={[1.14, 0.84, 6, 3]} />
      </mesh>
      <mesh ref={glowRef} position={[0, 0.16, 0]} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[0.5, 0.72, 28]} />
        <meshBasicMaterial color="#ffe36e" transparent opacity={0.45} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
    </group>
  );
}

/** 移动木平台：位置直接读引擎平台状态 */
export function Movers({ level }: { level: LevelDef }) {
  const plankTex = useMemo(() => makePlankTexture(), []);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ map: plankTex, roughness: 0.65, metalness: 0.05 }), [plankTex]);
  const trimMat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#ffd75e", metalness: 0.75, roughness: 0.3 }), []);
  const refs = useRef<(THREE.Group | null)[]>([]);
  useEffect(
    () => () => {
      plankTex.dispose();
      mat.dispose();
      trimMat.dispose();
    },
    [plankTex, mat, trimMat],
  );
  useFrame(() => {
    const e = getEngine();
    if (!e) return;
    for (let i = 0; i < level.moves.length; i++) {
      const g = refs.current[i];
      const p = e.platforms[i];
      if (g && p) g.position.set(p.x, p.y - 0.17, 0);
    }
  });
  return (
    <>
      {level.moves.map((m, i) => (
        <group
          key={i}
          ref={(r) => {
            refs.current[i] = r;
          }}
          position={[m.x, m.y - 0.17, 0]}
        >
          <mesh material={mat} castShadow receiveShadow>
            <boxGeometry args={[m.width, 0.34, 1.9]} />
          </mesh>
          <mesh position={[0, 0, 0.96]} material={trimMat}>
            <boxGeometry args={[m.width - 0.1, 0.08, 0.04]} />
          </mesh>
          <mesh position={[0, 0, -0.96]} material={trimMat}>
            <boxGeometry args={[m.width - 0.1, 0.08, 0.04]} />
          </mesh>
        </group>
      ))}
    </>
  );
}
