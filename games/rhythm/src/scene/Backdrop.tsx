/** 舞台背景：ComfyUI 星云天空挂画、六边形舞台地板、天鹅绒幕布、霓虹星徽、音箱、射灯、浮空星光与光柱。 */
import { useFrame, useLoader, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { LANE_COLORS } from "../game/constants";
import { getEngine } from "../game/session";
import { MODELS, TEX, TintedModel } from "./assets";
import { makeBeamTexture, makeGlowTexture } from "./canvasTextures";
import { tiled, useGameTextures } from "./materials";

function SkyBackground() {
  const { scene } = useThree();
  const tex = useLoader(THREE.TextureLoader, TEX.sky);
  useEffect(() => {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    const prev = scene.background;
    scene.background = tex;
    return () => {
      scene.background = prev;
    };
  }, [scene, tex]);
  return null;
}

function Floor() {
  const tex = useGameTextures();
  const floorMap = useMemo(() => tiled(tex.floor, 7, 7), [tex]);
  const wallMap = useMemo(() => tiled(tex.metal, 18, 1), [tex]);
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, -1.5]} receiveShadow>
        <circleGeometry args={[10.8, 72]} />
        <meshStandardMaterial map={floorMap} color="#817cb4" roughness={0.32} metalness={0.42} />
      </mesh>
      {/* 平台侧壁 */}
      <mesh position={[0, -0.55, -1.5]}>
        <cylinderGeometry args={[10.8, 10.2, 1.1, 72, 1, true]} />
        <meshStandardMaterial map={wallMap} color="#6d68a6" roughness={0.42} metalness={0.6} side={THREE.DoubleSide} />
      </mesh>
      {/* 平台边缘霓虹环（青 → 洋红两道弧） */}
      <mesh position={[0, 0.04, -1.5]} rotation-x={Math.PI / 2}>
        <torusGeometry args={[10.8, 0.075, 8, 96, Math.PI * 1.0]} />
        <meshBasicMaterial color={new THREE.Color("#35e0ff").multiplyScalar(2.0)} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0.04, -1.5]} rotation-x={Math.PI / 2} rotation-z={Math.PI * 0.72}>
        <torusGeometry args={[10.8, 0.075, 8, 96, Math.PI * 0.62]} />
        <meshBasicMaterial color={new THREE.Color("#ff5fd2").multiplyScalar(2.0)} toneMapped={false} />
      </mesh>
    </group>
  );
}

function Curtain() {
  const tex = useGameTextures();
  const map = useMemo(() => tiled(tex.curtain, 5, 1.4), [tex]);
  return (
    <group>
      <mesh position={[0, 2.0, -9.9]} receiveShadow>
        <planeGeometry args={[26, 4.0]} />
        <meshStandardMaterial map={map} color="#7f7fd8" roughness={0.9} metalness={0.0} />
      </mesh>
      {/* 顶部幕檐 */}
      <mesh position={[0, 4.08, -9.8]}>
        <boxGeometry args={[26, 0.18, 0.25]} />
        <meshStandardMaterial color="#241452" roughness={0.7} />
      </mesh>
      {/* 幕檐下的灯带 */}
      <mesh position={[0, 3.95, -9.65]}>
        <boxGeometry args={[25.8, 0.055, 0.08]} />
        <meshBasicMaterial color={new THREE.Color("#b07cff").multiplyScalar(1.8)} toneMapped={false} />
      </mesh>
    </group>
  );
}

function Props() {
  return (
    <group>
      {/* 巨型星徽 */}
      <TintedModel path={MODELS.neonStar} position={[0, 1.62, -8.55]} scale={1.3} emissive={0.46} metalness={0.45} roughness={0.3} />
      {/* 音箱塔：左右各两只 */}
      <TintedModel path={MODELS.speaker} position={[-5.75, 0, -5.5]} rotation-y={0.3} scale={0.98} emissive={0.22} />
      <TintedModel path={MODELS.speaker} position={[5.75, 0, -5.5]} rotation-y={-0.3} scale={0.98} emissive={0.22} />
      <TintedModel path={MODELS.speaker} position={[-7.1, 0, -7.4]} rotation-y={0.46} scale={0.8} emissive={0.2} />
      <TintedModel path={MODELS.speaker} position={[7.1, 0, -7.4]} rotation-y={-0.46} scale={0.8} emissive={0.2} />
      {/* 地面前排射灯 */}
      <TintedModel path={MODELS.spotlight} position={[-6.2, 0.0, 1.2]} rotation-y={0.78} rotation-x={-1.12} scale={0.95} emissive={0.35} />
      <TintedModel path={MODELS.spotlight} position={[6.2, 0.0, 1.2]} rotation-y={-0.78} rotation-x={-1.12} scale={0.95} emissive={0.35} />
      {/* 舞台后方射灯 */}
      <TintedModel path={MODELS.spotlight} position={[-4.35, 0.0, -8.3]} rotation-y={0.32} rotation-x={-0.55} scale={0.85} emissive={0.3} />
      <TintedModel path={MODELS.spotlight} position={[4.35, 0.0, -8.3]} rotation-y={-0.32} rotation-x={-0.55} scale={0.85} emissive={0.3} />
    </group>
  );
}

function StarDust() {
  const ref = useRef<THREE.Points>(null);
  const glow = useMemo(() => makeGlowTexture(), []);
  useEffect(() => () => glow.dispose(), [glow]);
  const { positions, colors } = useMemo(() => {
    const N = 520;
    const pos = new Float32Array(N * 3);
    const col = new Float32Array(N * 3);
    const palette = ["#35e0ff", "#3dffb0", "#ffc93d", "#ff5fd2", "#ffffff", "#b07cff"];
    let s = 20261229;
    const rnd = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    for (let i = 0; i < N; i++) {
      const a = rnd() * Math.PI * 2;
      const r = 11 + rnd() * 15;
      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = 0.4 + rnd() * 12;
      pos[i * 3 + 2] = Math.sin(a) * r - 4;
      const c = new THREE.Color(palette[Math.floor(rnd() * palette.length)]).multiplyScalar(0.7 + rnd() * 1.1);
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    }
    return { positions: pos, colors: col };
  }, []);
  useFrame((state) => {
    const p = ref.current;
    if (!p) return;
    p.rotation.y = state.clock.elapsedTime * 0.012;
  });
  return (
    <points ref={ref} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-color" args={[colors, 3]} />
      </bufferGeometry>
      <pointsMaterial map={glow} size={0.34} sizeAttenuation vertexColors transparent depthWrite={false} blending={THREE.AdditiveBlending} opacity={0.9} toneMapped={false} />
    </points>
  );
}

/** 舞台后方的彩色光柱：常态缓慢摆动，FEVER 时更亮更快 */
function LightBeams() {
  const refs = useRef<(THREE.Mesh | null)[]>([]);
  const tex = useMemo(() => makeBeamTexture(), []);
  useEffect(() => () => tex.dispose(), [tex]);
  const colors = useMemo(() => [LANE_COLORS[0], LANE_COLORS[1], LANE_COLORS[2], LANE_COLORS[3], "#ffffff", "#b07cff"].map((c) => new THREE.Color(c)), []);
  const layout = useMemo(
    () => [
      { x: -5.2, y: 4.4, z: -8.6, w: 1.5, h: 9.5 },
      { x: 5.2, y: 4.4, z: -8.6, w: 1.5, h: 9.5 },
      { x: -2.2, y: 5.2, z: -9.0, w: 1.2, h: 10.5 },
      { x: 2.2, y: 5.2, z: -9.0, w: 1.2, h: 10.5 },
      { x: -7.6, y: 4.8, z: -7.4, w: 1.3, h: 9.8 },
      { x: 7.6, y: 4.8, z: -7.4, w: 1.3, h: 9.8 },
    ],
    [],
  );
  useFrame((state) => {
    const fever = getEngine()?.feverActive === true;
    for (let i = 0; i < layout.length; i++) {
      const m = refs.current[i];
      if (!m) continue;
      const L = layout[i];
      const speed = fever ? 1.9 : 0.35;
      m.rotation.z = Math.sin(state.clock.elapsedTime * speed + i * 1.3) * (fever ? 0.28 : 0.13);
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.opacity = (fever ? 0.62 : 0.3) + 0.1 * Math.sin(state.clock.elapsedTime * 1.3 + i);
      m.position.set(L.x, L.y, L.z);
      m.scale.set(L.w, L.h, 1);
    }
  });
  return (
    <group>
      {layout.map((L, i) => (
        <mesh key={i} ref={(m) => { refs.current[i] = m; }} position={[L.x, L.y, L.z]} scale={[L.w, L.h, 1]} renderOrder={2}>
          <planeGeometry args={[1, 1]} />
          <meshBasicMaterial map={tex} color={colors[i]} transparent opacity={0.3} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} side={THREE.DoubleSide} />
        </mesh>
      ))}
    </group>
  );
}

export function Backdrop() {
  return (
    <group>
      <SkyBackground />
      <Floor />
      <Curtain />
      <Props />
      <StarDust />
      <LightBeams />
    </group>
  );
}
