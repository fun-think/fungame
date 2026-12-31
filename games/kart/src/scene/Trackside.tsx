/** 赛道边赛场氛围：看台与观众、赞助商广告牌、彩旗与横幅、灯塔、轮胎墙、弯道箭头牌、反重力能量柱、发车格编号与飞艇。 */
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { i18n, useT } from "../game/i18n";
import type { QualityTier } from "../game/quality";
import { makeFrame, sampleFrame, trackPoint, type TrackRuntime } from "../game/spline";
import type { ThemeDef } from "../game/types";
import {
  getChevronBoardTexture,
  getGridNumberTexture,
  getSignTexture,
  getSponsorTexture,
  type SponsorVariant,
} from "./canvasTextures";

/* ------------------------------ 共享基础几何与材质 ------------------------------ */
const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(1, 1, 1, 10);
const SPH = new THREE.SphereGeometry(1, 10, 8);
const CROWD_SPH = new THREE.SphereGeometry(1, 6, 4);
const CONE = new THREE.ConeGeometry(1, 1, 10);
const TORUS = new THREE.TorusGeometry(1, 0.3, 8, 18);
const PLANE = new THREE.PlaneGeometry(1, 1);

const DECOR_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.74, metalness: 0.06 });
const CROWD_BODY_MAT = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.86, metalness: 0.02 });
const CROWD_HEAD_MAT = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.72, metalness: 0.02 });
const FLAG_MAT = new THREE.MeshBasicMaterial({ color: "#ffffff", side: THREE.DoubleSide, toneMapped: false });
const POLE_MAT = new THREE.MeshStandardMaterial({ color: "#cfd8ea", roughness: 0.45, metalness: 0.55 });
const TIRE_MAT = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.88, metalness: 0.04 });
const BACKING_MAT = new THREE.MeshStandardMaterial({ color: "#10152e", roughness: 0.6, metalness: 0.3 });
const LAMP_MAT = new THREE.MeshBasicMaterial({ color: "#fff3c8", toneMapped: false });
const PYLON_MAT = new THREE.MeshBasicMaterial({ color: "#6ff5ff", toneMapped: false });
const GATE_GLOW = new THREE.MeshBasicMaterial({ color: "#ffffff", toneMapped: false });

interface Part {
  geo: THREE.BufferGeometry;
  color: string;
}

function localMat4(pos: [number, number, number], scale: number | [number, number, number], rot: [number, number, number] = [0, 0, 0]): THREE.Matrix4 {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2], "XYZ"));
  const sc: [number, number, number] = typeof scale === "number" ? [scale, scale, scale] : scale;
  return new THREE.Matrix4().compose(new THREE.Vector3(pos[0], pos[1], pos[2]), q, new THREE.Vector3(sc[0], sc[1], sc[2]));
}

/** 向合并列表添加一个部件（可带父变换 M） */
function addG(parts: Part[], geo: THREE.BufferGeometry, color: string, pos: [number, number, number], scale: number | [number, number, number], rot: [number, number, number] = [0, 0, 0], M?: THREE.Matrix4): void {
  const g = geo.clone();
  const m = localMat4(pos, scale, rot);
  if (M) g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(M, m));
  else g.applyMatrix4(m);
  parts.push({ geo: g, color });
}

function mergeColored(parts: Part[]): THREE.BufferGeometry {
  const list = parts.map((p) => {
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
    const count = g.attributes.position.count;
    const col = new Float32Array(count * 3);
    const c = new THREE.Color(p.color);
    for (let i = 0; i < count; i++) {
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    if (g.attributes.uv) g.deleteAttribute("uv");
    if (g.attributes.uv1) g.deleteAttribute("uv1");
    p.geo.dispose();
    return g;
  });
  const merged = mergeGeometries(list, false);
  list.forEach((g) => g.dispose());
  if (!merged) throw new Error("trackside merge failed");
  merged.computeBoundingSphere();
  return merged;
}

interface InstItem {
  matrix: THREE.Matrix4;
  color?: THREE.Color;
}

function makeInstanced(geo: THREE.BufferGeometry, mat: THREE.Material, items: InstItem[]): THREE.InstancedMesh | null {
  if (!items.length) return null;
  const mesh = new THREE.InstancedMesh(geo, mat, items.length);
  let anyColor = false;
  for (let i = 0; i < items.length; i++) {
    mesh.setMatrixAt(i, items[i].matrix);
    if (items[i].color) {
      mesh.setColorAt(i, items[i].color!);
      anyColor = true;
    }
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (anyColor && mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.frustumCulled = false;
  mesh.computeBoundingSphere();
  return mesh;
}

const SPONSOR_POOL: SponsorVariant[] = [
  { name: "COSMIC KART", sub: "GRAND PRIX SERIES", bg: "#131b4e", bg2: "#2c3da6", fg: "#ffffff", accent: "#ffd23f", icon: "kart" },
  { name: "ORBIT ENERGY", sub: "NITRO TURBO FUEL", bg: "#0b2a60", bg2: "#1560b0", fg: "#eaf9ff", accent: "#35e6ff", icon: "bolt" },
  { name: "METEOR TYRES", sub: "GRIP FOR EVERY GALAXY", bg: "#3a0d1e", bg2: "#a01f3c", fg: "#fff3f5", accent: "#ffd23f", icon: "wheel" },
  { name: "LIME SODA", sub: "FRESH LIME SODA", bg: "#0d3a22", bg2: "#2f9e4e", fg: "#f4ffe8", accent: "#ffe27a", icon: "leaf" },
  { name: "LAVA RAMEN", sub: "HOT LAVA RAMEN", bg: "#4a1608", bg2: "#c4451a", fg: "#fff6e6", accent: "#ffd23f", icon: "flame" },
  { name: "GALAXY MOBILE", sub: "STARLINK MOBILE", bg: "#221056", bg2: "#6a35cc", fg: "#f4efff", accent: "#ff7ad9", icon: "star" },
  { name: "DONUT TOWN", sub: "DONUT TOWN ORIGINAL", bg: "#581440", bg2: "#d64a9a", fg: "#fff5fb", accent: "#ffe27a", icon: "star" },
  { name: "TURBO INSURANCE", sub: "WIN OR TURBO BACK", bg: "#0c2a3a", bg2: "#1a7a9a", fg: "#effcff", accent: "#5eead4", icon: "wheel" },
];

const SHIRT_COLORS = ["#ff4d5a", "#ffd23f", "#35d6ff", "#ff6fb5", "#5ed44a", "#ff9f43", "#b388ff", "#ffffff", "#ff7a2f", "#3b82f6", "#f472b6", "#facc15"];
const SKIN_COLORS = ["#ffe0c2", "#f6c79b", "#d99a6c", "#a86a44", "#7a4a2e", "#ffd0b0"];
const HAIR_COLORS = ["#2b1b16", "#4a2c1e", "#1f2430", "#7a4a2a", "#d9b36a", "#b23a48"];
const FLAG_COLORS = ["#ff4d5a", "#ffd23f", "#35c8ff", "#5ed44a", "#ff6fb5", "#ff9f43", "#b388ff", "#ffffff"];

function hash(a: number, b: number, c = 0): number {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function rng(seed: number): () => number {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a * 1664525 + 1013904223) >>> 0;
    return a / 4294967296;
  };
}

interface StandSpec {
  s: number;
  side: 1 | -1;
}

function buildTrackside(tr: TrackRuntime, theme: ThemeDef, tier: QualityTier) {
  const fs = makeFrame();
  const L = tr.length;
  const maxLat = tr.maxLat;
  const objects: THREE.Object3D[] = [];
  const disposables: { dispose(): void }[] = [];
  const owned: THREE.BufferGeometry[] = [];
  const lowPerf = tier.kind === "software";
  const night = theme.night;
  const r = rng(theme.id.length * 7919 + 17);

  /* ============================ 1. 看台与观众 ============================ */
  const standSpecs: StandSpec[] = [
    { s: 9, side: 1 },
    { s: L - 10, side: -1 },
    { s: 0.33 * L, side: 1 },
    { s: 0.67 * L, side: -1 },
  ];
  // 若 0.33 / 0.67 处靠近另一看台则略偏移，避免重叠
  const standParts: Part[] = [];
  const bodyItems: InstItem[] = [];
  const headItems: InstItem[] = [];
  const capItems: InstItem[] = [];
  const cheerItems: InstItem[] = [];
  const standFrames: { s: number; side: 1 | -1; fs: { x: number; y: number; z: number; tx: number; tz: number; rx: number; rz: number } }[] = [];
  for (let idx = 0; idx < standSpecs.length; idx++) {
    const spec = standSpecs[idx];
    sampleFrame(tr, spec.s, fs);
    const { side } = spec;
    const dirZ = new THREE.Vector3(-side * fs.rx, 0, -side * fs.rz).normalize();
    const dirX = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), dirZ);
    const origin = trackPoint(tr, spec.s, side * (maxLat + 6.6), 0, new THREE.Vector3());
    origin.y = fs.y - 0.55;
    const M = new THREE.Matrix4().makeBasis(dirX, new THREE.Vector3(0, 1, 0), dirZ).setPosition(origin);
    const qM = new THREE.Quaternion().setFromRotationMatrix(M);
    standFrames.push({ s: spec.s, side, fs: { x: fs.x, y: fs.y, z: fs.z, tx: fs.tx, tz: fs.tz, rx: fs.rx, rz: fs.rz } });

    const roofColor = idx % 2 === 0 ? theme.curbA : theme.accent;
    const roofColor2 = idx % 2 === 0 ? theme.accent : theme.wallB;
    const slabA = "#e6ebf5";
    const slabB = "#c3cbdd";
    const frame = "#f4f7ff";
    const lx = 25;

    // 基础（向下延伸遮住坡度）
    addG(standParts, BOX, "#8f96a8", [0, -7.6, 0], [lx + 1.6, 16.2, 8.2], [0, 0, 0], M);
    // 五级看台阶梯
    for (let row = 0; row < 5; row++) {
      const topY = 3.85 - row * 0.7;
      const z = -2.6 + row * 1.25;
      addG(standParts, BOX, row % 2 === 0 ? slabA : slabB, [0, (topY + 0.4) / 2, z], [lx, topY - 0.4, 1.25], [0, 0, 0], M);
      // 座位前沿色条
      addG(standParts, BOX, row % 2 === 0 ? roofColor2 : roofColor, [0, topY + 0.04, z + 0.6], [lx, 0.08, 0.1], [0, 0, 0], M);
    }
    // 前挡板 / 侧墙 / 后墙
    addG(standParts, BOX, roofColor, [0, 0.95, 3.45], [lx + 0.4, 1.1, 0.3], [0, 0, 0], M);
    addG(standParts, BOX, "#ffffff", [0, 1.55, 3.5], [lx + 0.6, 0.14, 0.38], [0, 0, 0], M);
    addG(standParts, BOX, "#b9c2d6", [-lx / 2 - 0.25, 2.2, 0], [0.42, 4.4, 7.9], [0, 0, 0], M);
    addG(standParts, BOX, "#b9c2d6", [lx / 2 + 0.25, 2.2, 0], [0.42, 4.4, 7.9], [0, 0, 0], M);
    addG(standParts, BOX, "#aeb8cf", [0, 2.5, -3.62], [lx + 0.4, 4.6, 0.35], [0, 0, 0], M);
    addG(standParts, BOX, roofColor2, [0, 4.35, -3.45], [lx - 2, 0.7, 0.12], [0, 0, 0], M);
    // 顶棚与立柱
    addG(standParts, BOX, roofColor, [0, 9.55, 0.3], [lx + 3.2, 0.34, 9.4], [0.08, 0, 0], M);
    addG(standParts, BOX, "#ffffff", [0, 9.32, 5.02], [lx + 3.3, 0.6, 0.24], [0.08, 0, 0], M);
    addG(standParts, BOX, roofColor2, [0, 9.34, 5.16], [lx + 2.0, 0.26, 0.12], [0.08, 0, 0], M);
    addG(standParts, BOX, "#fff2c4", [0, 9.08, 2.6], [lx - 4, 0.07, 0.36], [0, 0, 0], M);
    for (const px of [-lx / 2 + 0.5, -lx / 6, lx / 6, lx / 2 - 0.5]) {
      addG(standParts, BOX, frame, [px, 5.0, -3.35], [0.42, 9.0, 0.42], [0, 0, 0], M);
      addG(standParts, BOX, frame, [px, 8.85, 1.0], [0.28, 0.28, 7.8], [-0.06, 0, 0], M);
    }
    // 角落小旗杆与装饰球
    for (const px of [-lx / 2 - 1.2, lx / 2 + 1.2]) {
      addG(standParts, CYL, frame, [px, 11.2, 2.0], [0.1, 3.2, 0.1], [0, 0, 0], M);
      addG(standParts, SPH, roofColor2, [px, 12.9, 2.0], [0.28, 0.28, 0.28], [0, 0, 0], M);
    }

    // 观众（仅中高画质，软件渲染减半）
    const density = lowPerf ? 0.32 : 0.66;
    const tmpV = new THREE.Vector3();
    for (let row = 0; row < 5; row++) {
      const topY = 3.85 - row * 0.7;
      const z = -2.55 + row * 1.25;
      const stepX = lowPerf ? 1.35 : 0.94;
      for (let x = -lx / 2 + 0.7; x <= lx / 2 - 0.7; x += stepX) {
        if (r() > density) continue;
        const jx = (r() - 0.5) * 0.3;
        const jz = (r() - 0.5) * 0.25;
        const px = x + jx;
        const pz = z + jz;
        const scale = 0.86 + r() * 0.28;
        // 身体
        tmpV.set(px, topY + 0.36 * scale, pz).applyMatrix4(M);
        bodyItems.push({
          matrix: new THREE.Matrix4().compose(tmpV.clone(), qM, new THREE.Vector3(0.5 * scale, 0.7 * scale, 0.38 * scale)),
          color: new THREE.Color(SHIRT_COLORS[Math.floor(r() * SHIRT_COLORS.length)]),
        });
        // 头
        tmpV.set(px, topY + 0.9 * scale, pz + 0.02).applyMatrix4(M);
        headItems.push({
          matrix: new THREE.Matrix4().compose(tmpV.clone(), qM, new THREE.Vector3(0.21 * scale, 0.22 * scale, 0.21 * scale)),
          color: new THREE.Color(SKIN_COLORS[Math.floor(r() * SKIN_COLORS.length)]),
        });
        // 头发 / 帽子
        tmpV.set(px, topY + 1.05 * scale, pz - 0.03).applyMatrix4(M);
        capItems.push({
          matrix: new THREE.Matrix4().compose(tmpV.clone(), qM, new THREE.Vector3(0.215 * scale, 0.12 * scale, 0.215 * scale)),
          color: new THREE.Color(r() < 0.35 ? SHIRT_COLORS[Math.floor(r() * SHIRT_COLORS.length)] : HAIR_COLORS[Math.floor(r() * HAIR_COLORS.length)]),
        });
        // 举手欢呼的小旗 / 围巾
        if (r() < (lowPerf ? 0.12 : 0.26)) {
          const fx = px + (r() > 0.5 ? 0.42 : -0.42);
          tmpV.set(fx, topY + 1.35 * scale, pz + 0.04).applyMatrix4(M);
          const qf = qM.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, (r() - 0.5) * 0.6)));
          cheerItems.push({
            matrix: new THREE.Matrix4().compose(tmpV.clone(), qf, new THREE.Vector3(0.36, 0.28, 1)),
            color: new THREE.Color(FLAG_COLORS[Math.floor(r() * FLAG_COLORS.length)]),
          });
        }
      }
    }
  }
  const standMesh = new THREE.Mesh(mergeColored(standParts), DECOR_MAT);
  standMesh.castShadow = !lowPerf;
  standMesh.receiveShadow = true;
  disposables.push(standMesh.geometry);
  objects.push(standMesh);

  const bodyMesh = makeInstanced(BOX, CROWD_BODY_MAT, bodyItems);
  const headMesh = makeInstanced(CROWD_SPH, CROWD_HEAD_MAT, headItems);
  const capMesh = makeInstanced(CROWD_SPH, CROWD_HEAD_MAT, capItems);
  const cheerMesh = makeInstanced(PLANE, FLAG_MAT, cheerItems);
  for (const m of [bodyMesh, headMesh, capMesh, cheerMesh]) if (m) objects.push(m);

  /* ============================ 2. 赞助商广告牌 ============================ */
  const sponsorPool = SPONSOR_POOL.map((v, i) => ({ ...v, name: i18n.t(`sponsor.${i}.name`) }));
  const brandOffset = (theme.id.length * 3 + 1) % sponsorPool.length;
  const brands: SponsorVariant[] = [];
  for (let k = 0; k < 6; k++) brands.push(sponsorPool[(brandOffset + k) % sponsorPool.length]);
  const boardItems: InstItem[][] = brands.map(() => []);
  const backingItems: InstItem[] = [];
  const boardPlaneGeo = new THREE.PlaneGeometry(4.8, 1.16);
  owned.push(boardPlaneGeo);
  const boardMat = (v: SponsorVariant) => {
    const tex = getSponsorTexture(v);
    const mat = night
      ? new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, toneMapped: false })
      : new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.55, metalness: 0.05, emissive: new THREE.Color("#ffffff"), emissiveMap: tex, emissiveIntensity: 0.22 });
    return mat;
  };
  const boardMats = brands.map(boardMat);
  boardMats.forEach((m) => disposables.push(m));
  const antiZones = tr.anti;
  const nearAntiGate = (frac: number) => antiZones.some((z) => Math.abs(((frac - z.startFrac + 0.5) % 1 + 1) % 1 - 0.5) < 0.011);
  let boardIndex = 0;
  for (const side of [1, -1] as const) {
    for (let i = 0; i < 17; i++) {
      const frac = (i + (side > 0 ? 0.15 : 0.6)) / 17;
      if (Math.min(frac, 1 - frac) < 0.022) continue;
      if (nearAntiGate(frac)) continue;
      const s = frac * L;
      // 看台正前方留给观众与看台结构，不放广告牌
      if (standFrames.some((st) => Math.abs(((s - st.s + L / 2) % L + L) % L - L / 2) < 15)) continue;
      sampleFrame(tr, s, fs);
      const pos = trackPoint(tr, s, side * (maxLat + 0.72), 1.56, new THREE.Vector3());
      const yawN = Math.atan2(-side * fs.rx, -side * fs.rz);
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yawN, 0));
      const bi = (boardIndex * 5 + Math.floor(frac * 17) + (side > 0 ? 0 : 2)) % brands.length;
      boardItems[bi].push({ matrix: new THREE.Matrix4().compose(pos, q, new THREE.Vector3(1, 1, 1)) });
      const bp = trackPoint(tr, s, side * (maxLat + 0.82), 1.56, new THREE.Vector3());
      backingItems.push({ matrix: new THREE.Matrix4().compose(bp, q, new THREE.Vector3(4.98, 1.3, 0.16)) });
      boardIndex++;
    }
  }
  for (let k = 0; k < brands.length; k++) {
    const m = makeInstanced(boardPlaneGeo, boardMats[k], boardItems[k]);
    if (m) objects.push(m);
  }
  const backingMesh = makeInstanced(BOX, BACKING_MAT, backingItems);
  if (backingMesh) objects.push(backingMesh);

  /* ============================ 3. 旗杆、彩旗与横幅 ============================ */
  const poleItems: InstItem[] = [];
  const flagItems: InstItem[] = [];
  for (let i = 0; i < 22; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const frac = (i + (side > 0 ? 0.4 : 0.9)) / 22;
    if (Math.min(frac, 1 - frac) < 0.02) continue;
    const s = frac * L;
    sampleFrame(tr, s, fs);
    const lat = side * (maxLat + 2.2);
    const base = trackPoint(tr, s, lat, 0, new THREE.Vector3());
    base.y -= 0.85;
    poleItems.push({ matrix: new THREE.Matrix4().compose(base, new THREE.Quaternion(), new THREE.Vector3(0.085, 5.6, 0.085)) });
    const flagPos = base.clone().add(new THREE.Vector3(fs.tx * 1.0, 5.2, fs.tz * 1.0));
    const yawT = Math.atan2(-fs.tz, fs.tx);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yawT, 0.06));
    flagItems.push({
      matrix: new THREE.Matrix4().compose(flagPos, q, new THREE.Vector3(1.9, 1.15, 1)),
      color: new THREE.Color([theme.curbA, theme.curbB, theme.accent, theme.accent2][i % 4]),
    });
  }
  // 赛道沿途上空的彩旗横幅（避开起点龙门架）
  for (const s of [0.22 * L, 0.55 * L, 0.82 * L]) {
    sampleFrame(tr, s, fs);
    const n = lowPerf ? 18 : 34;
    const span = (maxLat + 1.8) * 2;
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const lat = -maxLat - 1.8 + span * t;
      const droop = 1.0 - 4 * t * (1 - t);
      const p = trackPoint(tr, s, lat, 6.9 - droop * 1.15, new THREE.Vector3());
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.atan2(fs.tx, fs.tz), 0));
      flagItems.push({
        matrix: new THREE.Matrix4().compose(p, q, new THREE.Vector3(0.56, 0.5, 1)),
        color: new THREE.Color(FLAG_COLORS[(i + (s > L / 2 ? 2 : 0)) % FLAG_COLORS.length]),
      });
    }
    // 两侧支撑杆
    for (const side of [-1, 1]) {
      const p = trackPoint(tr, s, side * (maxLat + 2.2), 3.2, new THREE.Vector3());
      poleItems.push({ matrix: new THREE.Matrix4().compose(p, new THREE.Quaternion(), new THREE.Vector3(0.11, 6.6, 0.11)) });
    }
  }
  const poleMesh = makeInstanced(CYL, POLE_MAT, poleItems);
  if (poleMesh) objects.push(poleMesh);
  const flagMesh = makeInstanced(PLANE, FLAG_MAT, flagItems);
  if (flagMesh) objects.push(flagMesh);

  /* ============================ 4. 灯塔（泛光灯） ============================ */
  const towerPoles: InstItem[] = [];
  const towerArms: InstItem[] = [];
  const towerLamps: InstItem[] = [];
  for (let i = 0; i < 8; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const frac = (i + 0.5) / 8;
    const s = frac * L;
    sampleFrame(tr, s, fs);
    const base = trackPoint(tr, s, side * (maxLat + 3.4), 0, new THREE.Vector3());
    base.y = fs.y - 0.8;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.atan2(fs.rx, fs.rz), 0));
    towerPoles.push({ matrix: new THREE.Matrix4().compose(base, new THREE.Quaternion(), new THREE.Vector3(0.17, 12.5, 0.17)) });
    // 横臂伸向赛道
    const armPos = base.clone().add(new THREE.Vector3(-side * fs.rx * 1.5, 12.2, -side * fs.rz * 1.5));
    towerArms.push({ matrix: new THREE.Matrix4().compose(armPos, q, new THREE.Vector3(0.16, 0.16, 3.2)) });
    // 灯板朝向赛道
    const lampPos = base.clone().add(new THREE.Vector3(-side * fs.rx * 2.9, 12.0, -side * fs.rz * 2.9));
    const qL = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.55, Math.atan2(-side * fs.rx, -side * fs.rz), 0));
    towerLamps.push({ matrix: new THREE.Matrix4().compose(lampPos, qL, new THREE.Vector3(2.2, 1.15, 0.28)) });
  }
  const tpMesh = makeInstanced(CYL, POLE_MAT, towerPoles);
  const taMesh = makeInstanced(BOX, POLE_MAT, towerArms);
  const tlMesh = makeInstanced(BOX, LAMP_MAT, towerLamps);
  for (const m of [tpMesh, taMesh, tlMesh]) if (m) objects.push(m);

  /* ============================ 5. 弯道轮胎墙与锥桶 ============================ */
  const tireItems: InstItem[] = [];
  const coneItems: InstItem[] = [];
  let lastTire = -999;
  for (let i = 0; i < tr.n; i += 2) {
    const k = tr.curv[i];
    if (Math.abs(k) < 0.024) continue;
    if (i - lastTire < 7) continue;
    lastTire = i;
    const side = k > 0 ? -1 : 1; // 弯道外侧
    const dist = (i / tr.n) * L;
    sampleFrame(tr, dist, fs);
    const lat = side * (maxLat + 0.95);
    const base = trackPoint(tr, dist, lat, 0, new THREE.Vector3());
    base.y = fs.y - 0.28;
    const stack = 2 + (Math.floor(hash(i, 7, 3) * 2.2));
    for (let t = 0; t < stack; t++) {
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, hash(i + t, 3, 9) * 1.2, 0));
      const c = hash(i + t, 5, 11) < 0.28 ? (hash(i + t, 9, 13) < 0.5 ? "#ff4d5a" : "#f4f7ff") : "#242731";
      tireItems.push({
        matrix: new THREE.Matrix4().compose(base.clone().add(new THREE.Vector3(0, 0.16 + t * 0.27, 0)), q, new THREE.Vector3(0.52, 0.52, 0.66)),
        color: new THREE.Color(c),
      });
    }
    // 轮胎墙前的小锥桶
    const coneBase = trackPoint(tr, dist + 1.6, side * (maxLat + 0.45), 0, new THREE.Vector3());
    coneBase.y = fs.y + 0.05;
    coneItems.push({ matrix: new THREE.Matrix4().compose(coneBase, new THREE.Quaternion(), new THREE.Vector3(0.22, 0.56, 0.22)), color: new THREE.Color(hash(i, 15, 21) < 0.5 ? "#ff7a2f" : "#ffd23f") });
    if (tireItems.length > 220) break;
  }
  const tireMesh = makeInstanced(TORUS, TIRE_MAT, tireItems);
  const coneMesh = makeInstanced(CONE, FLAG_MAT, coneItems);
  for (const m of [tireMesh, coneMesh]) if (m) objects.push(m);

  /* ============================ 6. 弯道箭头指示牌 ============================ */
  const chevL: InstItem[] = [];
  const chevR: InstItem[] = [];
  const chevPosts: InstItem[] = [];
  const neonChev = theme.night || ["starway", "rainbow", "space", "aurora", "neon", "factory"].includes(theme.id);
  let lastChev = -999;
  for (let i = 0; i < tr.n; i += 3) {
    const k = tr.curv[i];
    if (Math.abs(k) < 0.025) continue;
    if (i - lastChev < 16) continue;
    lastChev = i;
    const frac = i / tr.n;
    if (antiZones.some((z) => frac >= z.startFrac - 0.01 && frac <= z.endFrac + 0.01)) continue;
    const side = k > 0 ? -1 : 1;
    const dist = frac * L;
    sampleFrame(tr, dist, fs);
    const pos = trackPoint(tr, dist, side * (maxLat + 1.45), 2.15, new THREE.Vector3());
    const yawBack = Math.atan2(-fs.tx, -fs.tz);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yawBack, 0));
    const item: InstItem = { matrix: new THREE.Matrix4().compose(pos, q, new THREE.Vector3(4.0, 1.25, 1)) };
    if (k > 0) chevR.push(item);
    else chevL.push(item);
    const postPos = trackPoint(tr, dist, side * (maxLat + 1.45), 0, new THREE.Vector3());
    postPos.y = fs.y - 0.3;
    chevPosts.push({ matrix: new THREE.Matrix4().compose(postPos, new THREE.Quaternion(), new THREE.Vector3(0.13, 2.9, 0.13)) });
  }
  const chevGeo = new THREE.PlaneGeometry(1, 1);
  owned.push(chevGeo);
  const chevMatR = new THREE.MeshBasicMaterial({ map: getChevronBoardTexture(false, neonChev), side: THREE.DoubleSide, toneMapped: false });
  const chevMatL = new THREE.MeshBasicMaterial({ map: getChevronBoardTexture(true, neonChev), side: THREE.DoubleSide, toneMapped: false });
  disposables.push(chevMatR, chevMatL);
  const cR = makeInstanced(chevGeo, chevMatR, chevR);
  const cL = makeInstanced(chevGeo, chevMatL, chevL);
  const cP = makeInstanced(BOX, POLE_MAT, chevPosts);
  for (const m of [cR, cL, cP]) if (m) objects.push(m);

  /* ============================ 7. 反重力区能量柱 ============================ */
  const pylonPoles: InstItem[] = [];
  const pylonTops: InstItem[] = [];
  for (const zone of tr.anti) {
    const i0 = Math.floor(zone.startFrac * tr.n);
    const i1 = Math.ceil(zone.endFrac * tr.n);
    for (let i = i0 + 2; i <= i1 - 2; i += 11) {
      const dist = (i / tr.n) * L;
      sampleFrame(tr, dist, fs);
      for (const side of [-1, 1]) {
        const base = trackPoint(tr, dist, side * (maxLat + 0.62), 0, new THREE.Vector3());
        base.y = fs.y + 0.35;
        pylonPoles.push({ matrix: new THREE.Matrix4().compose(base, new THREE.Quaternion(), new THREE.Vector3(0.1, 1.15, 0.1)) });
        pylonTops.push({ matrix: new THREE.Matrix4().compose(base.clone().add(new THREE.Vector3(0, 0.68, 0)), new THREE.Quaternion(), new THREE.Vector3(0.24, 0.24, 0.24)) });
      }
    }
  }
  const pyPole = makeInstanced(CYL, PYLON_MAT, pylonPoles);
  const pyTop = makeInstanced(SPH, GATE_GLOW, pylonTops);
  for (const m of [pyPole, pyTop]) if (m) objects.push(m);

  /* ============================ 8. 发车格编号 ============================ */
  if (!lowPerf) {
    for (let slot = 0; slot < 8; slot++) {
      const row = Math.floor(slot / 2);
      const col = slot % 2;
      const d = -4.2 - row * 4.6 - col * 1.7 + 1.3;
      const x = col === 0 ? 1.75 : -1.75;
      sampleFrame(tr, d, fs);
      const lat = x + (col === 0 ? -1.85 : 1.85);
      const p = trackPoint(tr, d, lat, 0.035, new THREE.Vector3());
      const mat = new THREE.MeshBasicMaterial({ map: getGridNumberTexture(slot + 1, theme.accent2), transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
      disposables.push(mat);
      const m = new THREE.Mesh(PLANE, mat);
      const yaw = Math.atan2(fs.tx, fs.tz);
      // Plane 平放，使 v 方向指向赛道前进方向
      m.position.copy(p);
      m.quaternion.setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
      m.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), yaw + Math.PI);
      m.scale.set(1.15, 1.15, 1);
      m.renderOrder = 3;
      objects.push(m);
    }
  }

  /* ============================ 9. 飞艇（缓慢巡航） ============================ */
  const blimpParts: Part[] = [];
  const c1 = theme.curbA;
  const c2 = theme.curbB;
  const c3 = theme.accent;
  addG(blimpParts, SPH, c1, [0, 0, 0], [11.5, 5.2, 5.2]);
  addG(blimpParts, SPH, c2, [0, 0.6, 0], [10.6, 2.0, 5.32]);
  addG(blimpParts, SPH, c3, [0, 1.2, 0], [6.4, 1.1, 5.34]);
  addG(blimpParts, BOX, "#2a3355", [-10.6, 1.9, 0], [2.2, 3.4, 0.32], [0, 0, 0.25]);
  addG(blimpParts, BOX, "#2a3355", [-10.6, -1.9, 0], [2.2, 3.4, 0.32], [0, 0, -0.25]);
  addG(blimpParts, BOX, "#2a3355", [-10.6, 0, 2.5], [2.2, 0.3, 2.4]);
  addG(blimpParts, BOX, "#2a3355", [-10.6, 0, -2.5], [2.2, 0.3, 2.4]);
  addG(blimpParts, BOX, "#dfe7f7", [1.0, -5.4, 0], [6.2, 1.6, 1.9]);
  addG(blimpParts, BOX, "#25304f", [1.0, -4.55, 0], [5.2, 0.5, 1.7]);
  addG(blimpParts, SPH, c3, [1.0, -6.25, 0], [2.6, 0.5, 0.7]);
  for (const px of [-5.2, -3.4, -1.6]) addG(blimpParts, BOX, "#ffe28a", [px, -5.35, 0.96], [0.9, 0.55, 0.08]);
  addG(blimpParts, BOX, "#3a4466", [0, -3.4, 1.4], [0.2, 1.6, 0.2]);
  addG(blimpParts, BOX, "#3a4466", [0, -3.4, -1.4], [0.2, 1.6, 0.2]);
  const blimpGeo = mergeColored(blimpParts);
  const blimpMesh = new THREE.Mesh(blimpGeo, DECOR_MAT);
  disposables.push(blimpGeo);
  const blimp = new THREE.Group();
  blimp.add(blimpMesh);
  const blimpTex = getSignTexture(i18n.t("blimp.title"), i18n.t("blimp.sub"), "#131b4e", "#ffffff", theme.curbA);
  const blimpMat = new THREE.MeshBasicMaterial({ map: blimpTex, toneMapped: false, side: THREE.DoubleSide });
  disposables.push(blimpMat);
  for (const sz of [1, -1]) {
    const sidePlane = new THREE.Mesh(PLANE, blimpMat);
    sidePlane.position.set(0.4, 0.15, sz * 5.34);
    sidePlane.rotation.y = sz > 0 ? 0 : Math.PI;
    sidePlane.scale.set(13.2, 2.48, 1);
    blimp.add(sidePlane);
  }
  objects.push(blimp);

  const cx = (tr.bounds.minX + tr.bounds.maxX) / 2;
  const cz = (tr.bounds.minZ + tr.bounds.maxZ) / 2;

  const update = (t: number) => {
    // 飞艇绕场缓慢巡航
    const a = t * 0.045 + 0.6;
    const rad = 185;
    const bx = cx + Math.cos(a) * rad;
    const bz = cz + Math.sin(a) * rad;
    blimp.position.set(bx, tr.groundY + 76 + Math.sin(t * 0.35) * 3.5, bz);
    blimp.rotation.set(0, -a - Math.PI / 2, Math.sin(t * 0.5) * 0.04);
    // 观众小幅度起伏
    const bob = Math.sin(t * 7.5) * 0.035;
    if (bodyMesh) bodyMesh.position.y = bob;
    if (headMesh) headMesh.position.y = bob;
    if (capMesh) capMesh.position.y = bob;
    if (cheerMesh) cheerMesh.position.y = bob + Math.sin(t * 9.0) * 0.03;
  };

  return { objects, disposables, owned, update };
}

export function Trackside({ tr, theme, tier }: { tr: TrackRuntime; theme: ThemeDef; tier: QualityTier }) {
  const { locale } = useT();
  const built = useMemo(() => buildTrackside(tr, theme, tier), [tr, theme, tier, locale]);
  useEffect(
    () => () => {
      built.owned.forEach((g) => g.dispose());
      built.disposables.forEach((d) => d.dispose());
    },
    [built],
  );
  useFrame((state) => {
    built.update(state.clock.elapsedTime);
  });
  return (
    <group>
      {built.objects.map((o, i) => (
        <primitive key={i} object={o} />
      ))}
    </group>
  );
}

export default Trackside;
