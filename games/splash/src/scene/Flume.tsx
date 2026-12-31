/** 弯道下坡水上滑道（flume）模块 */
import { useTexture } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { FLUME_HALF, FLUME_LIP_X, FLUME_WALL_TOP, LANE_XS } from "../game/constants";
import { engine } from "../game/engine";
import { useT } from "../game/i18n";
import { TRACK_DROP, TRACK_PERIOD, curveXAt, heightAt } from "../game/track";
import { TEX } from "./assets";
import { makeFoamTexture, makeLaneDashTexture, makeStartBannerTexture } from "./canvasTextures";
import { createFrame, frameAt, frameMatrix, framePoint, frameQuaternion } from "./trackFrame";

const MODULE_SLOTS = 3;
/** 纹理沿滑道方向的「基准点」：v/u = (262 − s) / 周期，保证模块接缝处相差整数个贴图周期 */
const UV_REF = 262;
const FOAM_PERIOD = TRACK_PERIOD / 33; // 33 次重复 / 圈
const DASH_PERIOD = 7.5; // 48 次重复 / 圈
const FLOOR_PERIOD = 8; // 45 次重复 / 圈
const PANEL_PERIOD = 7.5; // 48 次重复 / 圈
const WATER_REPEAT_L = 13; // 水面沿滑道 13 次重复 / 圈

interface CrossPoint {
  x: number;
  y: number;
  arc: number;
}

/** 右半边 U 形截面：平底（±FLUME_HALF）→ 圆弧侧壁 → 圆润唇口 */
function wallProfile(pts: Array<[number, number]>, baseArc: number): CrossPoint[] {
  const out: CrossPoint[] = [];
  let arc = baseArc;
  for (let i = 0; i < pts.length; i += 1) {
    if (i > 0) arc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    out.push({ x: pts[i][0], y: pts[i][1], arc });
  }
  return out;
}

interface RibbonSpec {
  profile: CrossPoint[];
  uOf: (p: CrossPoint, i: number, s: number) => number;
  vOf: (p: CrossPoint, i: number, s: number) => number;
}

/** 把一组截面轮廓沿滑道中心线 [s0, s1] 扫掠成带 UV 的三角网格（模块本地坐标） */
function buildSweptGeometry(spec: RibbonSpec, s0: number, s1: number, step: number): THREE.BufferGeometry {
  const rows = Math.max(1, Math.ceil((s1 - s0) / step));
  const n = spec.profile.length;
  const positions = new Float32Array((rows + 1) * n * 3);
  const uvs = new Float32Array((rows + 1) * n * 2);
  const indices = new Uint32Array(rows * (n - 1) * 6);
  const f = createFrame();
  const P = new THREE.Vector3();
  for (let r = 0; r <= rows; r += 1) {
    const s = s0 + ((s1 - s0) * r) / rows;
    frameAt(s, f);
    for (let i = 0; i < n; i += 1) {
      const p = spec.profile[i];
      framePoint(f, p.x, p.y, P);
      const vi = r * n + i;
      positions[vi * 3] = P.x;
      positions[vi * 3 + 1] = P.y;
      positions[vi * 3 + 2] = P.z;
      uvs[vi * 2] = spec.uOf(p, i, s);
      uvs[vi * 2 + 1] = spec.vOf(p, i, s);
    }
  }
  let ii = 0;
  for (let r = 0; r < rows; r += 1) {
    for (let i = 0; i < n - 1; i += 1) {
      const a = r * n + i;
      const b = a + 1;
      const c = a + n;
      const d = c + 1;
      indices[ii++] = a;
      indices[ii++] = b;
      indices[ii++] = c;
      indices[ii++] = b;
      indices[ii++] = d;
      indices[ii++] = c;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.computeVertexNormals();
  return geo;
}

function floorProfile(): CrossPoint[] {
  const pts: CrossPoint[] = [];
  const N = 10;
  for (let i = 0; i <= N; i += 1) pts.push({ x: -FLUME_HALF + (i / N) * FLUME_HALF * 2, y: 0, arc: i });
  return pts;
}

function wallProfilePoints(side: 1 | -1): CrossPoint[] {
  const raw: Array<[number, number]> = [
    [FLUME_HALF, 0.0],
    [FLUME_HALF + 0.24, 0.04],
    [FLUME_HALF + 0.52, 0.22],
    [FLUME_HALF + 0.78, 0.52],
    [FLUME_HALF + 0.98, 0.9],
    [FLUME_HALF + 1.14, 1.14],
    [FLUME_LIP_X, FLUME_WALL_TOP],
    [FLUME_LIP_X + 0.16, FLUME_WALL_TOP - 0.04],
  ];
  return wallProfile(
    raw.map(([x, y]) => [x * side, y]),
    0,
  );
}

/** 沿弯道扫掠的圆管（唇口白管 / 水蓝灯带） */
function buildPipeGeometry(lateral: number, up: number, radius: number, sides: number, step: number): THREE.BufferGeometry {
  const rows = Math.max(1, Math.ceil(TRACK_PERIOD / step));
  const positions = new Float32Array((rows + 1) * sides * 3);
  const indices = new Uint32Array(rows * sides * 6);
  const f = createFrame();
  const P = new THREE.Vector3();
  for (let r = 0; r <= rows; r += 1) {
    const s = (TRACK_PERIOD * r) / rows;
    frameAt(s, f);
    for (let j = 0; j < sides; j += 1) {
      const a = (j / sides) * Math.PI * 2;
      framePoint(f, lateral + Math.cos(a) * radius, up + Math.sin(a) * radius, P);
      const vi = (r * sides + j) * 3;
      positions[vi] = P.x;
      positions[vi + 1] = P.y;
      positions[vi + 2] = P.z;
    }
  }
  let ii = 0;
  for (let r = 0; r < rows; r += 1) {
    for (let j = 0; j < sides; j += 1) {
      const a = r * sides + j;
      const b = r * sides + ((j + 1) % sides);
      const c = a + sides;
      const d = b + sides;
      indices[ii++] = a;
      indices[ii++] = b;
      indices[ii++] = c;
      indices[ii++] = b;
      indices[ii++] = d;
      indices[ii++] = c;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.computeVertexNormals();
  return geo;
}

/** 整片潟湖水面：宽 560 m 的水面带随滑道起伏下降（模块本地坐标，每圈重复） */
function buildWaterGeometry(): THREE.BufferGeometry {
  const rows = 60;
  const halfW = 280;
  const positions = new Float32Array((rows + 1) * 2 * 3);
  const uvs = new Float32Array((rows + 1) * 2 * 2);
  for (let r = 0; r <= rows; r += 1) {
    const s = (TRACK_PERIOD * r) / rows;
    const cx = curveXAt(s);
    const y = heightAt(s) - 5.2;
    for (let j = 0; j < 2; j += 1) {
      const lat = j === 0 ? -halfW : halfW;
      const vi = r * 2 + j;
      positions[vi * 3] = cx + lat;
      positions[vi * 3 + 1] = y;
      positions[vi * 3 + 2] = -s;
      uvs[vi * 2] = lat / 29.2;
      uvs[vi * 2 + 1] = (s * WATER_REPEAT_L) / TRACK_PERIOD;
    }
  }
  const indices: number[] = [];
  for (let r = 0; r < rows; r += 1) {
    const a = r * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, b, c, b, d, c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// ---------------------------------------------------------------- 模块静态实例（肋条 / 支柱）

const RIB_STEP = 12;
const RIB_COUNT = TRACK_PERIOD / RIB_STEP; // 30
const PILLAR_STEP = 18;
const PILLAR_PER_SIDE = TRACK_PERIOD / PILLAR_STEP; // 20

function buildRibMatrices(): THREE.Matrix4[] {
  const f = createFrame();
  const frameMat = new THREE.Matrix4();
  const local = new THREE.Matrix4();
  const out: THREE.Matrix4[] = [];
  for (let i = 0; i < RIB_COUNT; i += 1) {
    const s = RIB_STEP * (i + 0.5);
    frameAt(s, f);
    frameMatrix(f, frameMat);
    local.makeTranslation(0, 0.012, 0);
    out.push(new THREE.Matrix4().multiplyMatrices(frameMat, local));
  }
  return out;
}

function buildPillarMatrices(): THREE.Matrix4[] {
  const f = createFrame();
  const dummy = new THREE.Object3D();
  const P = new THREE.Vector3();
  const out: THREE.Matrix4[] = [];
  for (const side of [-1, 1]) {
    for (let i = 0; i < PILLAR_PER_SIDE; i += 1) {
      const s = PILLAR_STEP * (i + 0.5);
      frameAt(s, f);
      // 柱顶贴在压弯后的槽底托板下方（local up = −0.38），竖直向下延伸到水下
      framePoint(f, side * 3.45, -0.38, P);
      dummy.position.set(P.x, P.y - 3.35, P.z);
      dummy.rotation.set(0, f.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      out.push(dummy.matrix.clone());
    }
  }
  return out;
}

// ---------------------------------------------------------------- 彩旗（世界坐标，沿里程 s 每 60 m 一道）

const FLAG_COLORS = ["#ff6a4d", "#ffd257", "#33d9e6", "#55e3b4", "#ff5f95", "#ffffff"];
const BUNTING_FIRST = 50;
const BUNTING_SPACING = 60;
const BUNTING_LINES = 6;
const FLAGS_PER_LINE = 11;

function Bunting() {
  const flagRef = useRef<THREE.InstancedMesh>(null);
  const poleRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const colors = useMemo(() => FLAG_COLORS.map((c) => new THREE.Color(c)), []);
  const flagGeo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute([-0.17, 0, 0, 0.17, 0, 0, 0, -0.42, 0], 3));
    g.setIndex([0, 1, 2]);
    g.computeVertexNormals();
    return g;
  }, []);
  const scratch = useMemo(
    () => ({ f: createFrame(), frameMat: new THREE.Matrix4(), out: new THREE.Matrix4() }),
    [],
  );

  useLayoutEffect(() => {
    const mesh = flagRef.current;
    if (!mesh) return;
    for (let i = 0; i < BUNTING_LINES * FLAGS_PER_LINE; i += 1) {
      mesh.setColorAt(i, colors[i % colors.length]);
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.frustumCulled = false;
    if (poleRef.current) poleRef.current.frustumCulled = false;
  }, [colors]);

  useFrame(() => {
    const flags = flagRef.current;
    const poles = poleRef.current;
    if (!flags || !poles) return;
    const travel = engine.travel;
    const t = engine.time;
    const { f, frameMat, out } = scratch;
    const base = Math.floor((travel - 12 - BUNTING_FIRST) / BUNTING_SPACING) + 1;
    let fi = 0;
    let pi = 0;
    for (let l = 0; l < BUNTING_LINES; l += 1) {
      const s = BUNTING_FIRST + (base + l) * BUNTING_SPACING;
      frameAt(s, f);
      frameMatrix(f, frameMat);
      for (const side of [-1, 1]) {
        dummy.position.set(side * 4.78, 2.25, 0);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        out.multiplyMatrices(frameMat, dummy.matrix);
        poles.setMatrixAt(pi++, out);
      }
      for (let j = 0; j < FLAGS_PER_LINE; j += 1) {
        const u = j / (FLAGS_PER_LINE - 1);
        const x = -4.5 + u * 9.0;
        const y = 3.62 + 0.56 * Math.pow(x / 4.5, 2);
        dummy.position.set(x, y, 0);
        dummy.rotation.set(Math.sin(t * 2.4 + j * 0.9 + l) * 0.22, 0, Math.sin(t * 3.1 + j) * 0.12);
        const sc = 1 + (j % 2) * 0.12;
        dummy.scale.set(sc, sc, sc);
        dummy.updateMatrix();
        out.multiplyMatrices(frameMat, dummy.matrix);
        flags.setMatrixAt(fi++, out);
      }
    }
    flags.instanceMatrix.needsUpdate = true;
    poles.instanceMatrix.needsUpdate = true;
  });

  return (
    <group>
      <instancedMesh ref={flagRef} args={[flagGeo, undefined, BUNTING_LINES * FLAGS_PER_LINE]} frustumCulled={false}>
        <meshBasicMaterial color="#ffffff" side={THREE.DoubleSide} toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={poleRef} args={[undefined, undefined, BUNTING_LINES * 2]} frustumCulled={false}>
        <cylinderGeometry args={[0.065, 0.085, 4.4, 8]} />
        <meshStandardMaterial color="#fff6e4" roughness={0.4} metalness={0.05} />
      </instancedMesh>
    </group>
  );
}

// ---------------------------------------------------------------- 起点拱门（世界坐标，固定在里程 s = 28）

const GATE_S = 28;

function StartGate() {
  const { locale } = useT();
  const group = useRef<THREE.Group>(null);
  const banner = useMemo(() => makeStartBannerTexture(locale), [locale]);
  useEffect(
    () => () => {
      banner.dispose();
    },
    [banner],
  );
  const pose = useMemo(() => {
    const f = createFrame();
    frameAt(GATE_S, f);
    return { position: new THREE.Vector3(f.x, f.y, f.z), quaternion: frameQuaternion(f, new THREE.Quaternion()) };
  }, []);
  useFrame(() => {
    const g = group.current;
    if (g) g.visible = engine.travel < 46;
  });
  return (
    <group ref={group} position={pose.position} quaternion={pose.quaternion}>
      {[-1, 1].map((side) => (
        <group key={side} position={[side * 5.55, 0, 0]}>
          <mesh position={[0, 2.45, 0]} castShadow>
            <boxGeometry args={[0.42, 4.9, 0.42]} />
            <meshStandardMaterial color="#ff6a4d" roughness={0.42} metalness={0.06} />
          </mesh>
          <mesh position={[0, 1.0, 0]}>
            <boxGeometry args={[0.46, 0.5, 0.46]} />
            <meshStandardMaterial color="#fff6e4" roughness={0.4} />
          </mesh>
          <mesh position={[0, 3.1, 0]}>
            <boxGeometry args={[0.46, 0.5, 0.46]} />
            <meshStandardMaterial color="#fff6e4" roughness={0.4} />
          </mesh>
          <mesh position={[0, 5.1, 0]}>
            <sphereGeometry args={[0.34, 18, 14]} />
            <meshStandardMaterial color="#ffd257" roughness={0.28} metalness={0.1} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 4.6, 0]} castShadow>
        <boxGeometry args={[10.6, 1.72, 0.2]} />
        <meshStandardMaterial color="#0c5e86" roughness={0.5} />
      </mesh>
      <mesh position={[0, 4.6, 0.105]}>
        <planeGeometry args={[10.5, 1.62]} />
        <meshBasicMaterial map={banner} toneMapped={false} />
      </mesh>
      <mesh position={[0, 4.6, -0.105]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[10.5, 1.62]} />
        <meshBasicMaterial map={banner} toneMapped={false} />
      </mesh>
    </group>
  );
}

// ---------------------------------------------------------------- 滑道模块副本

interface ModuleAssets {
  floorGeo: THREE.BufferGeometry;
  wallL: THREE.BufferGeometry;
  wallR: THREE.BufferGeometry;
  foamGeo: THREE.BufferGeometry;
  dashL: THREE.BufferGeometry;
  dashR: THREE.BufferGeometry;
  slabGeo: THREE.BufferGeometry;
  skirtL: THREE.BufferGeometry;
  skirtR: THREE.BufferGeometry;
  shoulderL: THREE.BufferGeometry;
  shoulderR: THREE.BufferGeometry;
  pipeWhiteL: THREE.BufferGeometry;
  pipeWhiteR: THREE.BufferGeometry;
  pipeGlowL: THREE.BufferGeometry;
  pipeGlowR: THREE.BufferGeometry;
  waterGeo: THREE.BufferGeometry;
  ribMatrices: THREE.Matrix4[];
  pillarMatrices: THREE.Matrix4[];
  mats: {
    floor: THREE.MeshPhysicalMaterial;
    wall: THREE.MeshPhysicalMaterial;
    foam: THREE.MeshBasicMaterial;
    dash: THREE.MeshBasicMaterial;
    darkTeal: THREE.MeshStandardMaterial;
    darkBlue: THREE.MeshStandardMaterial;
    white: THREE.MeshStandardMaterial;
    glow: THREE.MeshBasicMaterial;
    water: THREE.MeshPhysicalMaterial;
  };
}

function buildAssets(
  floorTex: THREE.Texture,
  panelTex: THREE.Texture,
  foamTex: THREE.Texture,
  dashTex: THREE.Texture,
  poolTex: THREE.Texture,
): ModuleAssets {
  const L = TRACK_PERIOD;
  const floorGeo = buildSweptGeometry(
    {
      profile: floorProfile(),
      uOf: (p) => (p.x / (FLUME_HALF * 2) + 0.5) * 2.2,
      vOf: (_p, _i, s) => (UV_REF - s) / FLOOR_PERIOD,
    },
    0,
    L,
    3,
  );
  const wallL = buildSweptGeometry(
    {
      profile: wallProfilePoints(-1),
      uOf: (_p, _i, s) => (UV_REF - s) / PANEL_PERIOD,
      vOf: (p) => p.arc / 2.35,
    },
    0,
    L,
    3,
  );
  const wallR = buildSweptGeometry(
    {
      profile: wallProfilePoints(1),
      uOf: (_p, _i, s) => (UV_REF - s) / PANEL_PERIOD,
      vOf: (p) => p.arc / 2.35,
    },
    0,
    L,
    3,
  );
  const foamGeo = buildSweptGeometry(
    {
      profile: [
        { x: -FLUME_HALF, y: 0.022, arc: 0 },
        { x: FLUME_HALF, y: 0.022, arc: 1 },
      ],
      uOf: (p) => (p.x / (FLUME_HALF * 2) + 0.5) * 1.6,
      vOf: (_p, _i, s) => (UV_REF - s) / FOAM_PERIOD,
    },
    0,
    L,
    6,
  );
  const half = (LANE_XS[2] - LANE_XS[1]) / 2;
  const dashGeo = (x: number) =>
    buildSweptGeometry(
      {
        profile: [
          { x: x - 0.0375, y: 0.03, arc: 0 },
          { x: x + 0.0375, y: 0.03, arc: 1 },
        ],
        uOf: () => 0.5,
        vOf: (_p, _i, s) => (UV_REF - s) / DASH_PERIOD,
      },
      0,
      L,
      6,
    );
  const slabGeo = buildSweptGeometry(
    {
      profile: [
        { x: -(FLUME_HALF + 0.15), y: -0.36, arc: 0 },
        { x: FLUME_HALF + 0.15, y: -0.36, arc: 1 },
      ],
      uOf: () => 0,
      vOf: () => 0,
    },
    0,
    L,
    6,
  );
  const skirtX = FLUME_LIP_X + 0.43;
  const skirtGeo = (side: number) =>
    buildSweptGeometry(
      {
        profile: [
          { x: side * skirtX, y: -0.36, arc: 0 },
          { x: side * skirtX, y: 1.23, arc: 1 },
        ],
        uOf: () => 0,
        vOf: () => 0,
      },
      0,
      L,
      6,
    );
  const shoulderGeo = (side: number) =>
    buildSweptGeometry(
      {
        profile: [
          { x: side * (FLUME_HALF + 0.15), y: -0.36, arc: 0 },
          { x: side * skirtX, y: -0.36, arc: 1 },
        ],
        uOf: () => 0,
        vOf: () => 0,
      },
      0,
      L,
      6,
    );
  const pipeWhite = (side: number) => buildPipeGeometry(side * (FLUME_LIP_X + 0.06), FLUME_WALL_TOP + 0.02, 0.13, 10, 4);
  const pipeGlow = (side: number) => buildPipeGeometry(side * (FLUME_LIP_X + 0.1), FLUME_WALL_TOP + 0.1, 0.042, 6, 5);

  return {
    floorGeo,
    wallL,
    wallR,
    foamGeo,
    dashL: dashGeo(-half),
    dashR: dashGeo(half),
    slabGeo,
    skirtL: skirtGeo(-1),
    skirtR: skirtGeo(1),
    shoulderL: shoulderGeo(-1),
    shoulderR: shoulderGeo(1),
    pipeWhiteL: pipeWhite(-1),
    pipeWhiteR: pipeWhite(1),
    pipeGlowL: pipeGlow(-1),
    pipeGlowR: pipeGlow(1),
    waterGeo: buildWaterGeometry(),
    ribMatrices: buildRibMatrices(),
    pillarMatrices: buildPillarMatrices(),
    mats: {
      floor: new THREE.MeshPhysicalMaterial({
        map: floorTex,
        roughness: 0.16,
        metalness: 0.08,
        clearcoat: 0.85,
        clearcoatRoughness: 0.16,
        color: "#f2ffff",
      }),
      wall: new THREE.MeshPhysicalMaterial({
        map: panelTex,
        roughness: 0.28,
        metalness: 0.05,
        clearcoat: 0.55,
        clearcoatRoughness: 0.22,
        side: THREE.DoubleSide,
      }),
      foam: new THREE.MeshBasicMaterial({ map: foamTex, transparent: true, opacity: 0.62, depthWrite: false, color: "#ffffff" }),
      dash: new THREE.MeshBasicMaterial({ map: dashTex, transparent: true, opacity: 0.52, depthWrite: false, color: "#f4ffff" }),
      darkTeal: new THREE.MeshStandardMaterial({ color: "#0f7f9e", roughness: 0.55, metalness: 0.05, side: THREE.DoubleSide }),
      darkBlue: new THREE.MeshStandardMaterial({ color: "#0d5f80", roughness: 0.5, metalness: 0.08, side: THREE.DoubleSide }),
      white: new THREE.MeshStandardMaterial({ color: "#fffaf0", roughness: 0.3, metalness: 0.08 }),
      glow: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 1.55, 1.75), toneMapped: false }),
      water: new THREE.MeshPhysicalMaterial({
        map: poolTex,
        roughness: 0.14,
        metalness: 0.1,
        clearcoat: 1,
        clearcoatRoughness: 0.12,
        color: "#e2fbff",
        side: THREE.DoubleSide,
      }),
    },
  };
}

function FlumeCopy({ a }: { a: ModuleAssets }) {
  const ribsRef = useRef<THREE.InstancedMesh>(null);
  const pillarsRef = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const ribs = ribsRef.current;
    if (ribs) {
      for (let i = 0; i < a.ribMatrices.length; i += 1) ribs.setMatrixAt(i, a.ribMatrices[i]);
      ribs.instanceMatrix.needsUpdate = true;
      ribs.frustumCulled = false;
    }
    const pillars = pillarsRef.current;
    if (pillars) {
      for (let i = 0; i < a.pillarMatrices.length; i += 1) pillars.setMatrixAt(i, a.pillarMatrices[i]);
      pillars.instanceMatrix.needsUpdate = true;
      pillars.frustumCulled = false;
    }
  }, [a]);

  return (
    <group>
      {/* 热带潟湖水面 */}
      <mesh geometry={a.waterGeo} material={a.mats.water} receiveShadow />
      {/* 滑槽底面（湿滑玻璃钢 + 流动水纹） */}
      <mesh geometry={a.floorGeo} material={a.mats.floor} receiveShadow />
      {/* 白沫流纹叠加层 + 车道虚线 */}
      <mesh geometry={a.foamGeo} material={a.mats.foam} renderOrder={1} />
      <mesh geometry={a.dashL} material={a.mats.dash} renderOrder={2} />
      <mesh geometry={a.dashR} material={a.mats.dash} renderOrder={2} />
      {/* 两侧弧形玻璃钢墙 */}
      <mesh geometry={a.wallL} material={a.mats.wall} receiveShadow />
      <mesh geometry={a.wallR} material={a.mats.wall} receiveShadow />
      {/* 槽底托板、外侧裙边与封底肩板 */}
      <mesh geometry={a.slabGeo} material={a.mats.darkTeal} />
      <mesh geometry={a.skirtL} material={a.mats.darkBlue} />
      <mesh geometry={a.skirtR} material={a.mats.darkBlue} />
      <mesh geometry={a.shoulderL} material={a.mats.darkBlue} />
      <mesh geometry={a.shoulderR} material={a.mats.darkBlue} />
      {/* 白色唇口圆管 + HDR 水蓝灯带 */}
      <mesh geometry={a.pipeWhiteL} material={a.mats.white} />
      <mesh geometry={a.pipeWhiteR} material={a.mats.white} />
      <mesh geometry={a.pipeGlowL} material={a.mats.glow} />
      <mesh geometry={a.pipeGlowR} material={a.mats.glow} />
      {/* 接缝肋条 */}
      <instancedMesh ref={ribsRef} args={[undefined, undefined, a.ribMatrices.length]} frustumCulled={false}>
        <boxGeometry args={[FLUME_HALF * 2 - 0.02, 0.026, 0.16]} />
        <meshStandardMaterial color="#e9fdff" roughness={0.28} metalness={0.05} />
      </instancedMesh>
      {/* 水下支撑柱 */}
      <instancedMesh ref={pillarsRef} args={[undefined, undefined, a.pillarMatrices.length]} frustumCulled={false}>
        <cylinderGeometry args={[0.3, 0.36, 6.7, 12]} />
        <meshStandardMaterial color="#eefcff" roughness={0.5} metalness={0.04} />
      </instancedMesh>
    </group>
  );
}

export function Flume() {
  const floorTex = useTexture(TEX.slideFloor);
  const panelTex = useTexture(TEX.slidePanel);
  const poolTex = useTexture(TEX.poolWater);
  const foamTex = useMemo(makeFoamTexture, []);
  const dashTex = useMemo(makeLaneDashTexture, []);

  useMemo(() => {
    floorTex.colorSpace = THREE.SRGBColorSpace;
    floorTex.wrapS = THREE.RepeatWrapping;
    floorTex.wrapT = THREE.RepeatWrapping;
    floorTex.anisotropy = 8;
    panelTex.colorSpace = THREE.SRGBColorSpace;
    panelTex.wrapS = THREE.RepeatWrapping;
    panelTex.wrapT = THREE.RepeatWrapping;
    panelTex.anisotropy = 8;
    poolTex.colorSpace = THREE.SRGBColorSpace;
    poolTex.wrapS = THREE.RepeatWrapping;
    poolTex.wrapT = THREE.RepeatWrapping;
    poolTex.repeat.set(1, 1);
    poolTex.anisotropy = 4;
    foamTex.wrapS = THREE.ClampToEdgeWrapping;
    foamTex.wrapT = THREE.RepeatWrapping;
    foamTex.repeat.set(1, 1);
    dashTex.wrapS = THREE.ClampToEdgeWrapping;
    dashTex.wrapT = THREE.RepeatWrapping;
    dashTex.repeat.set(1, 1);
  }, [floorTex, panelTex, poolTex, foamTex, dashTex]);

  const assets = useMemo(
    () => buildAssets(floorTex, panelTex, foamTex, dashTex, poolTex),
    [floorTex, panelTex, foamTex, dashTex, poolTex],
  );

  const slotRefs = useRef<Array<THREE.Group | null>>([]);

  useFrame(() => {
    const travel = engine.travel;
    const t = engine.time;
    // 贴图沿滑道方向的流动动画
    floorTex.offset.y = -(((travel / FLOOR_PERIOD) * 0.9) % 1);
    panelTex.offset.x = -((travel / PANEL_PERIOD) % 1);
    foamTex.offset.y = -((travel / FOAM_PERIOD) % 1);
    dashTex.offset.y = -((travel / DASH_PERIOD) % 1);
    poolTex.offset.y = -(((travel * WATER_REPEAT_L) / TRACK_PERIOD) % 1);
    poolTex.offset.x = Math.sin(t * 0.05) * 0.01;

    // 把 3 个模块副本槽位摆到摄像机附近：K 满足 K % SLOTS == 槽位号，覆盖 [k0 − 1, k0 + 1]
    const sCam = travel - 10;
    const k0 = Math.floor(sCam / TRACK_PERIOD);
    for (let j = 0; j < MODULE_SLOTS; j += 1) {
      const g = slotRefs.current[j];
      if (!g) continue;
      let K = k0 - 1;
      while (((K % MODULE_SLOTS) + MODULE_SLOTS) % MODULE_SLOTS !== j) K += 1;
      g.position.set(0, -K * TRACK_DROP, -K * TRACK_PERIOD);
      g.visible = (K + 1) * TRACK_PERIOD > sCam - 4 && K * TRACK_PERIOD < sCam + 300;
    }
  });

  return (
    <group>
      {Array.from({ length: MODULE_SLOTS }, (_, j) => (
        <group
          key={j}
          ref={(el) => {
            slotRefs.current[j] = el;
          }}
        >
          <FlumeCopy a={assets} />
        </group>
      ))}
      <Bunting />
      <StartGate />
    </group>
  );
}
