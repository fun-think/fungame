/** 天空：顶点色渐变穹顶 + 太阳光晕 + 夜晚星空 / 极光（跟随相机移动）。 */
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { ThemeDef } from "../game/types";
import type { TrackRuntime } from "../game/spline";
import { getSoftDotTexture } from "./canvasTextures";

function buildDome(theme: ThemeDef): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(900, 32, 22);
  const pos = geo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const top = new THREE.Color(theme.skyTop);
  const mid = new THREE.Color(theme.skyMid);
  const bottom = new THREE.Color(theme.skyBottom);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 900; // -1..1
    const t = Math.max(0, Math.min(1, (y + 0.06) / 0.92));
    if (t < 0.42) c.copy(bottom).lerp(mid, t / 0.42);
    else c.copy(mid).lerp(top, (t - 0.42) / 0.58);
    // 地平线附近略微提亮，形成雾气感
    const horizon = Math.exp(-Math.pow((y - 0.02) / 0.1, 2)) * 0.18;
    c.r = Math.min(1, c.r + horizon);
    c.g = Math.min(1, c.g + horizon);
    c.b = Math.min(1, c.b + horizon);
    col[i * 3] = c.r;
    col[i * 3 + 1] = c.g;
    col[i * 3 + 2] = c.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return geo;
}

function buildStars(): THREE.BufferGeometry {
  const n = 520;
  const pos = new Float32Array(n * 3);
  let a = 1234567;
  const rnd = () => {
    a = (a * 1664525 + 1013904223) >>> 0;
    return a / 4294967296;
  };
  for (let i = 0; i < n; i++) {
    const th = rnd() * Math.PI * 2;
    const y = 0.06 + rnd() * 0.94;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    pos[i * 3] = Math.cos(th) * r * 840;
    pos[i * 3 + 1] = y * 840;
    pos[i * 3 + 2] = Math.sin(th) * r * 840;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  return geo;
}

function makeAuroraTexture(): THREE.Texture | null {
  if (typeof document === "undefined") return null;
  const cv = document.createElement("canvas");
  cv.width = 512;
  cv.height = 256;
  const ctx = cv.getContext("2d");
  if (!ctx) return null;
  ctx.clearRect(0, 0, 512, 256);
  const bands = [
    { y: 150, amp: 34, ph: 0.3, col: [94, 240, 201] },
    { y: 110, amp: 42, ph: 1.6, col: [139, 123, 255] },
    { y: 175, amp: 26, ph: 2.8, col: [53, 200, 255] },
  ];
  for (const b of bands) {
    for (let x = 0; x < 512; x += 2) {
      const t = x / 512;
      const y = b.y + Math.sin(t * 8.5 + b.ph) * b.amp + Math.sin(t * 19 + b.ph * 2) * 9;
      const a = 0.45 * Math.sin(Math.PI * t) * (0.7 + 0.3 * Math.sin(t * 31 + b.ph));
      const g = ctx.createRadialGradient(x, y, 0, x, y, 46);
      g.addColorStop(0, `rgba(${b.col[0]},${b.col[1]},${b.col[2]},${Math.max(0, a)})`);
      g.addColorStop(0.5, `rgba(${b.col[0]},${b.col[1]},${b.col[2]},${Math.max(0, a * 0.35)})`);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(x - 48, y - 96, 96, 192);
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const CLOUD_TINT: Partial<Record<string, [string, string, number]>> = {
  meadow: ["#ffffff", "#ffffff", 0.3],
  beach: ["#fffaf2", "#fff2d8", 0.32],
  candy: ["#fff0fa", "#ffd6ef", 0.34],
  flower: ["#ffffff", "#fff7e0", 0.3],
  volcano: ["#4a2a32", "#ff7a3c", 0.08],
  desert: ["#fff0d8", "#ffe0b0", 0.3],
  ice: ["#f2fbff", "#d6efff", 0.34],
  neon: ["#2a1a54", "#ff4fb0", 0.06],
  sky: ["#ffffff", "#eaf6ff", 0.42],
  ocean: ["#bff0ff", "#8fe3ea", 0.26],
  factory: ["#6a5a6e", "#ff9f6a", 0.08],
  aurora: ["#b8dcea", "#5ef0c9", 0.12],
  sakura: ["#ffe6ef", "#ffd0e0", 0.34],
  starway: ["#e8d8ff", "#ff8ae0", 0.18],
  rainbow: ["#e8dcff", "#ff9ae8", 0.22],
};

function SkyClouds({ theme, tr }: { theme: ThemeDef; tr: TrackRuntime }) {
  const group = useRef<THREE.Group>(null);
  const { geo, mat, matrices } = useMemo(() => {
    const tint = CLOUD_TINT[theme.id];
    if (!tint) return { geo: null, mat: null, matrices: [] as THREE.Matrix4[] };
    const cx = (tr.bounds.minX + tr.bounds.maxX) / 2;
    const cz = (tr.bounds.minZ + tr.bounds.maxZ) / 2;
    const yG = tr.groundY;
    const mats: THREE.Matrix4[] = [];
    let seed = 7100 + theme.id.length * 131;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const dummy = new THREE.Object3D();
    const push = (x: number, y: number, z: number, sx: number, sy: number, sz: number, ry: number) => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, ry, 0);
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      mats.push(dummy.matrix.clone());
    };
    const clusters = theme.id === "sky" ? 26 : 20;
    for (let c = 0; c < clusters; c++) {
      const a = (c / clusters) * Math.PI * 2 + rnd() * 0.5;
      const rad = 230 + rnd() * 330;
      const bx = cx + Math.cos(a) * rad;
      const bz = cz + Math.sin(a) * rad;
      const low = theme.id === "sky" && c % 3 === 0;
      const by = low ? yG + 8 + rnd() * 12 : yG + 58 + rnd() * 62;
      const base = 0.75 + rnd() * 0.9;
      const puffs = 4 + Math.floor(rnd() * 2);
      for (let p = 0; p < puffs; p++) {
        const ox = (p - (puffs - 1) / 2) * 16 * base + (rnd() - 0.5) * 8;
        const oy = (rnd() - 0.3) * 5 * base + (p === 1 || p === 2 ? 3.5 * base : 0);
        const oz = (rnd() - 0.5) * 16 * base;
        const s = (p === 0 ? 0.8 : 1.0 + rnd() * 0.35) * base;
        push(bx + ox, by + oy, bz + oz, 22 * s, 8.5 * s, 15 * s, rnd() * 0.8);
      }
    }
    // 高层薄云
    for (let i = 0; i < 7; i++) {
      const a = rnd() * Math.PI * 2;
      const rad = 200 + rnd() * 260;
      push(cx + Math.cos(a) * rad, yG + 96 + rnd() * 48, cz + Math.sin(a) * rad, 46 + rnd() * 26, 4.2 + rnd() * 2, 20 + rnd() * 10, rnd() * 1.2);
    }
    const g = new THREE.SphereGeometry(1, 8, 6);
    const m = new THREE.MeshStandardMaterial({
      color: tint[0],
      roughness: 1,
      metalness: 0,
      emissive: new THREE.Color(tint[1]),
      emissiveIntensity: tint[2],
      transparent: true,
      opacity: theme.id === "volcano" || theme.id === "factory" || theme.id === "neon" ? 0.8 : 0.93,
      depthWrite: true,
    });
    return { geo: g, mat: m, matrices: mats };
  }, [theme, tr]);

  useEffect(
    () => () => {
      geo?.dispose();
      mat?.dispose();
    },
    [geo, mat],
  );

  const mesh = useMemo(() => {
    if (!geo || !mat || !matrices.length) return null;
    const m = new THREE.InstancedMesh(geo, mat, matrices.length);
    for (let i = 0; i < matrices.length; i++) m.setMatrixAt(i, matrices[i]);
    m.instanceMatrix.needsUpdate = true;
    m.frustumCulled = false;
    m.computeBoundingSphere();
    return m;
  }, [geo, mat, matrices]);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    if (group.current) group.current.rotation.y += dt * 0.004;
  });

  if (!mesh) return null;
  return (
    <group ref={group}>
      <primitive object={mesh} />
    </group>
  );
}

export function Sky({ theme, tr }: { theme: ThemeDef; tr: TrackRuntime }) {
  const group = useRef<THREE.Group>(null);
  const camera = useThree((s) => s.camera);
  const dome = useMemo(() => buildDome(theme), [theme]);
  const stars = useMemo(() => buildStars(), []);
  const dot = useMemo(() => getSoftDotTexture(), []);
  const auroraTex = useMemo(() => (theme.id === "aurora" || theme.id === "starway" || theme.id === "rainbow" ? makeAuroraTexture() : null), [theme.id]);
  const auroraRef = useRef<THREE.Group>(null);

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    if (group.current) {
      group.current.position.set(camera.position.x, Math.min(camera.position.y, 4), camera.position.z);
    }
    if (auroraRef.current) {
      auroraRef.current.rotation.y += dt * 0.025;
    }
    void state;
  });

  const dir = useMemo(() => new THREE.Vector3(theme.sunDir[0], theme.sunDir[1], theme.sunDir[2]).normalize().multiplyScalar(700), [theme.sunDir]);
  const domeMat = useMemo(() => new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false }), []);
  const starMat = useMemo(() => new THREE.PointsMaterial({ color: "#ffffff", size: 2.6, sizeAttenuation: false, transparent: true, opacity: 0.92, depthWrite: false, fog: false }), []);

  return (
    <group ref={group}>
      <mesh geometry={dome} material={domeMat} renderOrder={-10} frustumCulled={false} />
      {theme.night ? <points geometry={stars} material={starMat} frustumCulled={false} renderOrder={-9} /> : null}
      {/* 太阳 */}
      <sprite position={[dir.x, dir.y, dir.z]} scale={[210, 210, 1]} renderOrder={-8}>
        <spriteMaterial map={dot} color={theme.sun} transparent opacity={0.55} blending={THREE.AdditiveBlending} depthWrite={false} fog={false} toneMapped={false} />
      </sprite>
      <sprite position={[dir.x, dir.y, dir.z]} scale={[72, 72, 1]} renderOrder={-7}>
        <spriteMaterial map={dot} color="#ffffff" transparent opacity={0.95} blending={THREE.AdditiveBlending} depthWrite={false} fog={false} toneMapped={false} />
      </sprite>
      <SkyClouds theme={theme} tr={tr} />
      {/* 极光 */}
      {auroraTex ? (
        <group ref={auroraRef}>
          {[0, 1, 2].map((i) => (
            <mesh key={i} position={[Math.cos((i * Math.PI * 2) / 3) * 460, 300 + i * 40, Math.sin((i * Math.PI * 2) / 3) * 460]} rotation={[0, -(i * Math.PI * 2) / 3 - Math.PI / 2, -0.12 + i * 0.1]} renderOrder={-6}>
              <planeGeometry args={[760, 260]} />
              <meshBasicMaterial map={auroraTex} transparent opacity={0.72} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} fog={false} toneMapped={false} />
            </mesh>
          ))}
        </group>
      ) : null}
    </group>
  );
}

export default Sky;
