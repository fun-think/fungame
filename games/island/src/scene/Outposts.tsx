/** 据点建筑与道具：小屋、瞭望塔、灯塔、寨墙、旗帜、警报箱、油桶、木箱、补给与拾取物（含动态状态）。 */
import { useFrame, useThree } from "@react-three/fiber";
import { useMemo } from "react";
import * as THREE from "three";
import { OUTPOSTS, OUTPOST_ORDER } from "../game/config";
import { getEngine } from "../game/session";
import { terrainHeight } from "../game/terrain";
import { ENV } from "./env";
import { makeFlagTexture, makeMetalTexture, makeSpriteTexture, makeThatchTexture, makeWoodTexture } from "./textures";

interface Mats {
  wood: THREE.MeshStandardMaterial;
  woodDark: THREE.MeshStandardMaterial;
  thatch: THREE.MeshStandardMaterial;
  metalDark: THREE.MeshStandardMaterial;
  metalLight: THREE.MeshStandardMaterial;
  red: THREE.MeshStandardMaterial;
  yellow: THREE.MeshStandardMaterial;
  canvasCloth: THREE.MeshStandardMaterial;
  stone: THREE.MeshStandardMaterial;
  dark: THREE.MeshStandardMaterial;
  white: THREE.MeshStandardMaterial;
  glass: THREE.MeshStandardMaterial;
  gold: THREE.MeshStandardMaterial;
  olive: THREE.MeshStandardMaterial;
  medWhite: THREE.MeshStandardMaterial;
  flame: THREE.MeshBasicMaterial;
  glow: THREE.MeshBasicMaterial;
  alarmGlow: THREE.MeshBasicMaterial;
  goldGlow: THREE.MeshBasicMaterial;
  flagPirate: THREE.CanvasTexture;
  flagRebel: THREE.CanvasTexture;
}

interface Geos {
  box: THREE.BoxGeometry;
  cyl: THREE.CylinderGeometry;
  cone: THREE.ConeGeometry;
  sphere: THREE.SphereGeometry;
  plane: THREE.PlaneGeometry;
  flamePlane: THREE.PlaneGeometry;
  rock: THREE.DodecahedronGeometry;
}

type DynItem =
  | { kind: "flame"; obj: THREE.Object3D; base: number; phase: number }
  | { kind: "barrel"; obj: THREE.Object3D; x: number; z: number; collider?: { dead: boolean } | null; engine?: unknown }
  | { kind: "alarm"; obj: THREE.Object3D; x: number; z: number; outpost: string; lamp: THREE.Mesh; collider?: { dead: boolean } | null; engine?: unknown }
  | { kind: "flag"; obj: THREE.Mesh; mat: THREE.MeshStandardMaterial; outpost: string; pirateMap: THREE.Texture; rebelMap: THREE.Texture }
  | { kind: "pickup"; obj: THREE.Object3D; id: number; baseY: number; phase: number; glow?: THREE.Mesh }
  | { kind: "campfire"; obj: THREE.Object3D };

function createMaterials(): Mats {
  const woodTex = makeWoodTexture("#9b6b3c", "#5d3d20", 4);
  const woodDarkTex = makeWoodTexture("#6f4d2c", "#3c2814", 4);
  const thatchTex = makeThatchTexture();
  const metalTex = makeMetalTexture("#8d9196");
  thatchTex.repeat.set(2, 2);
  return {
    wood: new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.86, metalness: 0 }),
    woodDark: new THREE.MeshStandardMaterial({ map: woodDarkTex, roughness: 0.9, metalness: 0 }),
    thatch: new THREE.MeshStandardMaterial({ map: thatchTex, roughness: 0.95, metalness: 0 }),
    metalDark: new THREE.MeshStandardMaterial({ color: "#3d4247", roughness: 0.5, metalness: 0.55, map: metalTex }),
    metalLight: new THREE.MeshStandardMaterial({ color: "#aeb3b8", roughness: 0.45, metalness: 0.6, map: metalTex }),
    red: new THREE.MeshStandardMaterial({ color: "#c63c2e", roughness: 0.55, metalness: 0.3 }),
    yellow: new THREE.MeshStandardMaterial({ color: "#f2b632", roughness: 0.6, metalness: 0.2 }),
    canvasCloth: new THREE.MeshStandardMaterial({ color: "#d8c49a", roughness: 0.95, metalness: 0 }),
    stone: new THREE.MeshStandardMaterial({ color: "#8f8a7c", roughness: 0.95, metalness: 0, flatShading: true }),
    dark: new THREE.MeshStandardMaterial({ color: "#2a2723", roughness: 0.85, metalness: 0.05 }),
    white: new THREE.MeshStandardMaterial({ color: "#f2efe6", roughness: 0.8, metalness: 0 }),
    glass: new THREE.MeshStandardMaterial({ color: "#fff3b0", emissive: "#ffe17a", emissiveIntensity: 1.4, roughness: 0.3, metalness: 0 }),
    gold: new THREE.MeshStandardMaterial({ color: "#e6b23e", roughness: 0.35, metalness: 0.75 }),
    olive: new THREE.MeshStandardMaterial({ color: "#5e6b3a", roughness: 0.7, metalness: 0.2 }),
    medWhite: new THREE.MeshStandardMaterial({ color: "#f4f2ee", roughness: 0.6, metalness: 0 }),
    flame: new THREE.MeshBasicMaterial({ map: makeSpriteTexture("flame"), transparent: true, depthWrite: false, toneMapped: false, opacity: 0.95 }),
    glow: new THREE.MeshBasicMaterial({ map: makeSpriteTexture("glow"), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, opacity: 0.4 }),
    alarmGlow: new THREE.MeshBasicMaterial({ map: makeSpriteTexture("glow"), color: 0xff4634, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, opacity: 0.75 }),
    goldGlow: new THREE.MeshBasicMaterial({ map: makeSpriteTexture("glow"), color: 0xffc247, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, opacity: 0.38 }),
    flagPirate: makeFlagTexture(false),
    flagRebel: makeFlagTexture(true),
  };
}

function createGeos(): Geos {
  return {
    box: new THREE.BoxGeometry(1, 1, 1),
    cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 10),
    cone: new THREE.ConeGeometry(0.5, 1, 8),
    sphere: new THREE.SphereGeometry(0.5, 10, 8),
    plane: new THREE.PlaneGeometry(1, 1, 4, 4),
    flamePlane: new THREE.PlaneGeometry(1, 1),
    rock: new THREE.DodecahedronGeometry(0.5, 0),
  };
}

function mk(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number, rx = 0, ry = 0, rz = 0, cast = true): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  m.rotation.set(rx, ry, rz);
  m.castShadow = cast;
  m.receiveShadow = false;
  parent.add(m);
  return m;
}

function buildHut(w: number, d: number, h: number, M: Mats, G: Geos, group: THREE.Group): void {
  const g = new THREE.Group();
  mk(g, G.box, M.wood, 0, h / 2, 0, w, h, d);
  mk(g, G.box, M.woodDark, 0, 0.12, 0, w + 0.16, 0.24, d + 0.16);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) mk(g, G.box, M.woodDark, (sx * w) / 2, h / 2 + 0.05, (sz * d) / 2, 0.2, h + 0.1, 0.2);
  // 人字茅草屋顶
  const slope = 0.5;
  const rw = w + 1.0;
  const rd = d * 0.62;
  mk(g, G.box, M.thatch, 0, h + Math.sin(slope) * rd * 0.5 + 0.02, (Math.cos(slope) * rd) / 2 + 0.05, rw, 0.14, rd, slope, 0, 0);
  mk(g, G.box, M.thatch, 0, h + Math.sin(slope) * rd * 0.5 + 0.02, -(Math.cos(slope) * rd) / 2 - 0.05, rw, 0.14, rd, -slope, 0, 0);
  mk(g, G.cyl, M.woodDark, 0, h + Math.sin(slope) * rd + 0.06, 0, 0.16, rw + 0.1, 0.16, 0, 0, Math.PI / 2);
  // 门与窗
  mk(g, G.box, M.dark, -w * 0.18, 1.0, d / 2 + 0.03, 0.95, 1.95, 0.08);
  mk(g, G.box, M.woodDark, -w * 0.18, 2.0, d / 2 + 0.06, 1.2, 0.14, 0.12);
  mk(g, G.box, M.dark, w * 0.24, 1.55, d / 2 + 0.03, 0.8, 0.7, 0.08);
  mk(g, G.box, M.woodDark, w * 0.24, 1.17, d / 2 + 0.07, 0.95, 0.1, 0.14);
  mk(g, G.box, M.woodDark, 0, 0.18, d / 2 + 0.32, 1.3, 0.14, 0.55);
  group.add(g);
}

function buildTower(h: number, M: Mats, G: Geos): THREE.Group {
  const g = new THREE.Group();
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) mk(g, G.box, M.woodDark, sx * 0.78, h / 2, sz * 0.78, 0.2, h, 0.2);
  // 交叉支撑
  for (const side of [0, 1, 2, 3]) {
    const a = (side * Math.PI) / 2;
    const cx = Math.sin(a) * 0.8;
    const cz = Math.cos(a) * 0.8;
    for (const s of [-1, 1]) mk(g, G.box, M.wood, cx, h * 0.48, cz, 1.9, 0.1, 0.1, 0, side === 0 || side === 2 ? 0 : Math.PI / 2, s * 0.72);
  }
  // 平台与围栏
  mk(g, G.box, M.wood, 0, h + 0.08, 0, 2.25, 0.18, 2.25);
  for (const sx of [-1, 1]) {
    mk(g, G.box, M.woodDark, sx * 1.05, h + 0.6, 0, 0.1, 0.9, 2.2);
    mk(g, G.box, M.woodDark, 0, h + 0.6, sx * 1.05, 2.2, 0.9, 0.1);
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) mk(g, G.box, M.woodDark, sx * 0.95, h + 1.3, sz * 0.95, 0.16, 2.4, 0.16);
  mk(g, G.cone, M.thatch, 0, h + 2.95, 0, 3.4, 1.1, 3.4, 0, Math.PI / 4, 0);
  // 梯子
  for (const sx of [-0.28, 0.28]) mk(g, G.box, M.woodDark, sx, h / 2, 1.02, 0.08, h + 0.4, 0.08);
  for (let i = 0; i < Math.floor(h / 0.55); i++) mk(g, G.box, M.wood, 0, 0.5 + i * 0.55, 1.02, 0.56, 0.06, 0.06, 0, 0, 0, false);
  // 平台上的小灯/旗帜
  mk(g, G.box, M.red, 0.9, h + 1.9, 0.9, 0.06, 0.9, 0.5);
  return g;
}

function buildLighthouse(h: number, M: Mats, G: Geos): THREE.Group {
  const g = new THREE.Group();
  const body = mk(g, G.cyl, M.white, 0, h / 2, 0, 4.5, h, 4.5);
  body.geometry = new THREE.CylinderGeometry(1.55, 2.35, h, 14);
  body.scale.set(1, 1, 1);
  for (const frac of [0.28, 0.66]) {
    const r = 2.35 - (2.35 - 1.55) * frac + 0.06;
    const band = mk(g, G.cyl, M.red, 0, h * frac, 0, r * 2, h * 0.1, r * 2);
    band.geometry = new THREE.CylinderGeometry(r - 0.12, r + 0.1, h * 0.1, 14);
    band.scale.set(1, 1, 1);
  }
  mk(g, G.cyl, M.metalDark, 0, h + 0.12, 0, 4.6, 0.26, 4.6);
  mk(g, G.cyl, M.glass, 0, h + 1.05, 0, 2.1, 1.6, 2.1);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    mk(g, G.box, M.metalDark, Math.cos(a) * 1.05, h + 1.05, Math.sin(a) * 1.05, 0.09, 1.65, 0.09);
  }
  mk(g, G.cone, M.red, 0, h + 2.55, 0, 3.0, 1.5, 3.0);
  mk(g, G.sphere, M.gold, 0, h + 3.45, 0, 0.4, 0.4, 0.4);
  mk(g, G.box, M.dark, 0, 1.2, 2.32, 1.0, 2.1, 0.14);
  return g;
}

function buildWall(len: number, h: number, M: Mats, G: Geos): THREE.Group {
  const g = new THREE.Group();
  mk(g, G.box, M.woodDark, 0, h / 2, 0, len, h, 0.55);
  const posts = Math.max(2, Math.round(len / 1.15));
  for (let i = 0; i < posts; i++) {
    const x = -len / 2 + (i / (posts - 1)) * len;
    mk(g, G.cyl, M.wood, x, h / 2 + 0.1, 0, 0.36, h + 0.2, 0.36);
    mk(g, G.cone, M.woodDark, x, h + 0.38, 0, 0.34, 0.5, 0.34);
  }
  mk(g, G.box, M.wood, 0, h * 0.72, 0.3, len, 0.16, 0.12);
  return g;
}

function buildGate(M: Mats, G: Geos): THREE.Group {
  const g = new THREE.Group();
  for (const sx of [-1, 1]) {
    mk(g, G.cyl, M.woodDark, sx * 2.9, 2.6, 0, 0.62, 5.2, 0.62);
    mk(g, G.cone, M.wood, sx * 2.9, 5.45, 0, 0.62, 0.7, 0.62);
  }
  mk(g, G.box, M.woodDark, 0, 4.6, 0, 6.6, 0.42, 0.6);
  mk(g, G.box, M.red, 0, 3.75, 0.1, 2.1, 0.95, 0.08);
  mk(g, G.box, M.dark, 0, 3.75, 0.16, 0.7, 0.7, 0.06);
  return g;
}

function buildCrate(M: Mats, G: Geos): THREE.Group {
  const g = new THREE.Group();
  mk(g, G.box, M.wood, 0, 0.55, 0, 1.1, 1.1, 1.1);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) mk(g, G.box, M.woodDark, sx * 0.52, 0.55, sz * 0.52, 0.11, 1.14, 0.11);
  mk(g, G.box, M.woodDark, 0, 1.11, 0, 1.16, 0.08, 1.16);
  mk(g, G.box, M.woodDark, 0, 0.55, 0.56, 1.12, 0.11, 0.06);
  mk(g, G.box, M.woodDark, 0, 0.55, -0.56, 1.12, 0.11, 0.06);
  return g;
}

function buildBarrel(M: Mats, G: Geos): THREE.Group {
  const g = new THREE.Group();
  mk(g, G.cyl, M.red, 0, 0.54, 0, 0.72, 1.06, 0.72);
  mk(g, G.cyl, M.metalDark, 0, 0.88, 0, 0.76, 0.07, 0.76);
  mk(g, G.cyl, M.metalDark, 0, 0.18, 0, 0.76, 0.07, 0.76);
  mk(g, G.cyl, M.yellow, 0, 0.53, 0, 0.735, 0.17, 0.735);
  mk(g, G.cyl, M.metalDark, 0, 1.08, 0, 0.68, 0.04, 0.68);
  mk(g, G.cyl, M.metalDark, 0, 1.12, 0, 0.1, 0.06, 0.1);
  return g;
}

function buildFence(len: number, M: Mats, G: Geos): THREE.Group {
  const g = new THREE.Group();
  const posts = Math.max(2, Math.round(len / 1.5) + 1);
  for (let i = 0; i < posts; i++) {
    const x = -len / 2 + (i / (posts - 1)) * len;
    mk(g, G.box, M.woodDark, x, 0.62, 0, 0.16, 1.24, 0.16);
  }
  for (const y of [0.45, 0.9]) mk(g, G.box, M.wood, 0, y, 0, len, 0.12, 0.07);
  return g;
}

function buildTent(M: Mats, G: Geos): THREE.Group {
  const g = new THREE.Group();
  mk(g, G.box, M.canvasCloth, 0.6, 0.66, 0, 2.1, 0.07, 2.0, 0, 0, 1.16);
  mk(g, G.box, M.canvasCloth, -0.6, 0.66, 0, 2.1, 0.07, 2.0, 0, 0, -1.16);
  mk(g, G.box, M.woodDark, 0, 0.4, 1.01, 1.02, 0.8, 0.05);
  mk(g, G.box, M.woodDark, 0.34, 0.4, -1.01, 0.2, 0.8, 0.05);
  mk(g, G.box, M.woodDark, -0.34, 0.4, -1.01, 0.2, 0.8, 0.05);
  mk(g, G.cyl, M.woodDark, 0, 1.24, 1.03, 0.08, 2.2, 0.08, 0, 0, Math.PI / 2);
  mk(g, G.cyl, M.woodDark, 0, 1.24, -1.03, 0.08, 2.2, 0.08, 0, 0, Math.PI / 2);
  return g;
}

function buildCampfire(M: Mats, G: Geos, G2: Geos, dyn: DynItem[]): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    mk(g, G.rock, M.stone, Math.cos(a) * 0.55, 0.12, Math.sin(a) * 0.55, 0.42, 0.36, 0.42, 0.3, a, 0.2);
  }
  for (let i = 0; i < 3; i++) mk(g, G.cyl, M.woodDark, 0, 0.16, 0, 0.14, 0.95, 0.14, 1.1, (i / 3) * Math.PI, 0);
  const flame = new THREE.Mesh(G2.flamePlane, M.flame);
  flame.position.set(0, 0.72, 0);
  flame.scale.set(0.85, 1.0, 1);
  flame.renderOrder = 5;
  g.add(flame);
  dyn.push({ kind: "flame", obj: flame, base: 0.9, phase: 0 });
  return g;
}

function buildTorch(M: Mats, G: Geos, G2: Geos, dyn: DynItem[]): THREE.Group {
  const g = new THREE.Group();
  mk(g, G.cyl, M.woodDark, 0, 0.85, 0, 0.13, 1.7, 0.13);
  mk(g, G.cyl, M.metalDark, 0, 1.72, 0, 0.36, 0.28, 0.36);
  const flame = new THREE.Mesh(G2.flamePlane, M.flame);
  flame.position.set(0, 2.08, 0);
  flame.scale.set(0.5, 0.62, 1);
  flame.renderOrder = 5;
  g.add(flame);
  dyn.push({ kind: "flame", obj: flame, base: 0.52, phase: Math.random() * 6 });
  return g;
}

function buildFlag(outpost: string, M: Mats, G: Geos, dyn: DynItem[]): THREE.Group {
  const g = new THREE.Group();
  mk(g, G.cyl, M.metalLight, 0, 2.6, 0, 0.16, 5.2, 0.16);
  mk(g, G.sphere, M.gold, 0, 5.28, 0, 0.3, 0.3, 0.3);
  mk(g, G.cyl, M.stone, 0, 0.15, 0, 0.65, 0.3, 0.65);
  const flagGeo = new THREE.PlaneGeometry(1.95, 1.25, 8, 5);
  flagGeo.translate(0.975, 0, 0);
  const mat = new THREE.MeshStandardMaterial({ map: M.flagPirate, roughness: 0.85, side: THREE.DoubleSide });
  const flag = new THREE.Mesh(flagGeo, mat);
  flag.position.set(0.08, 1.4, 0);
  flag.castShadow = true;
  g.add(flag);
  dyn.push({ kind: "flag", obj: flag, mat, outpost, pirateMap: M.flagPirate, rebelMap: M.flagRebel });
  return g;
}

function buildAlarm(x: number, z: number, outpost: string, M: Mats, G: Geos, dyn: DynItem[]): THREE.Group {
  const g = new THREE.Group();
  mk(g, G.cyl, M.woodDark, 0, 0.5, 0, 0.16, 1.0, 0.16);
  mk(g, G.box, M.metalLight, 0, 1.08, 0, 0.66, 0.74, 0.46);
  mk(g, G.box, M.dark, 0, 1.08, 0.24, 0.42, 0.5, 0.04);
  mk(g, G.cyl, M.metalDark, 0, 1.56, 0.05, 0.3, 0.34, 0.3, Math.PI / 2, 0, 0);
  const lampMat = new THREE.MeshStandardMaterial({ color: "#ff5a45", emissive: "#ff3020", emissiveIntensity: 1.5, roughness: 0.35 });
  const lamp = mk(g, G.sphere, lampMat, 0, 1.86, 0, 0.24, 0.24, 0.24);
  const glow = new THREE.Mesh(G.box, M.alarmGlow);
  glow.scale.set(0.7, 0.7, 0.01);
  glow.position.set(0, 1.86, 0.2);
  g.add(glow);
  dyn.push({ kind: "alarm", obj: g, x, z, outpost, lamp, collider: null });
  (g.userData as { glow?: THREE.Mesh }).glow = glow;
  return g;
}

function buildPickup(kind: "ammo" | "med" | "chest", id: number, M: Mats, G: Geos, G2: Geos, dyn: DynItem[]): THREE.Group {
  const g = new THREE.Group();
  if (kind === "chest") {
    mk(g, G.box, M.wood, 0, 0.28, 0, 0.95, 0.5, 0.62);
    mk(g, G.box, M.woodDark, 0, 0.58, -0.24, 0.98, 0.2, 0.2);
    mk(g, G.box, M.gold, 0, 0.52, 0.25, 0.98, 0.08, 0.08);
    mk(g, G.box, M.gold, -0.36, 0.3, 0.32, 0.09, 0.56, 0.04);
    mk(g, G.box, M.gold, 0.36, 0.3, 0.32, 0.09, 0.56, 0.04);
    mk(g, G.box, M.gold, 0, 0.34, 0.325, 0.16, 0.18, 0.05);
  } else if (kind === "ammo") {
    mk(g, G.box, M.olive, 0, 0.22, 0, 0.72, 0.42, 0.46);
    mk(g, G.box, M.yellow, 0, 0.36, 0, 0.74, 0.09, 0.48);
    mk(g, G.box, M.metalDark, 0, 0.44, 0, 0.5, 0.05, 0.1);
  } else {
    mk(g, G.box, M.medWhite, 0, 0.24, 0, 0.64, 0.46, 0.46);
    mk(g, G.box, M.red, 0, 0.26, 0.235, 0.3, 0.1, 0.03);
    mk(g, G.box, M.red, 0, 0.26, 0.235, 0.1, 0.3, 0.03);
    mk(g, G.box, M.red, 0, 0.26, -0.235, 0.3, 0.1, 0.03);
    mk(g, G.box, M.red, 0, 0.26, -0.235, 0.1, 0.3, 0.03);
  }
  const glow = new THREE.Mesh(G2.flamePlane, M.goldGlow);
  glow.scale.setScalar(kind === "chest" ? 1.5 : 1.0);
  glow.position.set(0, 0.55, 0);
  glow.renderOrder = 4;
  g.add(glow);
  dyn.push({ kind: "pickup", obj: g, id, baseY: 0, phase: id * 1.7, glow });
  return g;
}

export function Outposts() {
  const { group, dyn } = useMemo(() => {
    const M = createMaterials();
    const G = createGeos();
    const root = new THREE.Group();
    const dyn: DynItem[] = [];
    for (const id of OUTPOST_ORDER) {
      const def = OUTPOSTS[id];
      for (const prop of def.props) {
        const y = terrainHeight(prop.x, prop.z);
        let node: THREE.Group;
        switch (prop.kind) {
          case "hut":
            node = new THREE.Group();
            buildHut(prop.w ?? 4, prop.d ?? 3.2, prop.h ?? 2.7, M, G, node);
            break;
          case "tower":
            node = buildTower(prop.h ?? 4.2, M, G);
            break;
          case "lighthouse":
            node = buildLighthouse(prop.h ?? 13, M, G);
            break;
          case "wall":
            node = buildWall(prop.len ?? 8, prop.h ?? 3.2, M, G);
            break;
          case "gate":
            node = buildGate(M, G);
            break;
          case "crate":
            node = buildCrate(M, G);
            break;
          case "barrel": {
            node = buildBarrel(M, G);
            dyn.push({ kind: "barrel", obj: node, x: prop.x, z: prop.z, collider: null });
            break;
          }
          case "fence":
            node = buildFence(prop.len ?? 6, M, G);
            break;
          case "tent":
            node = buildTent(M, G);
            break;
          case "campfire":
            node = buildCampfire(M, G, G, dyn);
            dyn.push({ kind: "campfire", obj: node });
            break;
          case "torch":
            node = buildTorch(M, G, G, dyn);
            break;
          default:
            continue;
        }
        node.position.set(prop.x, y, prop.z);
        node.rotation.y = prop.rot ?? 0;
        root.add(node);
      }
      // 旗杆
      const flag = buildFlag(id, M, G, dyn);
      flag.position.set(def.flag.x, terrainHeight(def.flag.x, def.flag.z), def.flag.z);
      root.add(flag);
      // 警报箱
      const alarm = buildAlarm(def.alarm.x, def.alarm.z, id, M, G, dyn);
      alarm.position.set(def.alarm.x, terrainHeight(def.alarm.x, def.alarm.z), def.alarm.z);
      root.add(alarm);
      if (id === "keep") {
        const a2 = buildAlarm(56, -38, id, M, G, dyn);
        a2.position.set(56, terrainHeight(56, -38), -38);
        root.add(a2);
      }
    }
    let pickupId = 1;
    for (const id of OUTPOST_ORDER) {
      for (const pk of OUTPOSTS[id].pickups) {
        const pid = pickupId++;
        const node = buildPickup(pk.kind, pid, M, G, G, dyn);
        const y = terrainHeight(pk.x, pk.z) + 0.35;
        node.position.set(pk.x, y, pk.z);
        for (const d of dyn) if (d.kind === "pickup" && d.obj === node) d.baseY = y;
        root.add(node);
      }
    }
    return { group: root, dyn };
  }, []);

  const camera = useThree((s) => s.camera);

  useFrame(() => {
    const e = getEngine();
    const t = ENV.uTime.value;
    for (const d of dyn) {
      if (d.kind === "flame") {
        d.obj.quaternion.copy(camera.quaternion);
        const k = 1 + Math.sin(t * 13 + d.phase + d.obj.position.x) * 0.1 + Math.sin(t * 21 + d.obj.position.z) * 0.06;
        d.obj.scale.set(d.base * 0.85 * k, d.base * k, 1);
      } else if (d.kind === "campfire") {
        // 火焰精灵由 flame 项驱动
      } else if (d.kind === "barrel") {
        if (d.engine !== e) {
          d.engine = e;
          d.collider = e ? e.colliders.find((c) => c.kind === "barrel" && Math.abs(c.x - d.x) < 0.01 && Math.abs(c.z - d.z) < 0.01) ?? null : null;
        }
        d.obj.visible = !d.collider?.dead;
      } else if (d.kind === "alarm") {
        if (d.engine !== e) {
          d.engine = e;
          d.collider = e ? e.colliders.find((c) => c.kind === "alarm" && c.outpost === d.outpost && Math.abs(c.x - d.x) < 0.01 && Math.abs(c.z - d.z) < 0.01) ?? null : null;
        }
        const op = e?.outposts[d.outpost as keyof typeof e.outposts];
        const lampMat = d.lamp.material as THREE.MeshStandardMaterial;
        const glow = (d.obj.userData as { glow?: THREE.Mesh }).glow;
        if (d.collider?.dead) {
          lampMat.emissiveIntensity = 0.05;
          lampMat.color.set("#3a2a28");
          d.obj.rotation.z = 0.22;
          if (glow) glow.visible = false;
        } else {
          d.obj.rotation.z = 0;
          if (glow) glow.visible = true;
          if (op?.alarmTriggered && !op.liberated) {
            const on = Math.sin(t * 15) > 0;
            lampMat.emissiveIntensity = on ? 4.2 : 0.4;
            lampMat.color.set("#ff6a55");
            if (glow) glow.scale.set(1.1 + (on ? 0.35 : 0), 1.1 + (on ? 0.35 : 0), 0.01);
          } else {
            lampMat.emissiveIntensity = 1.0 + Math.sin(t * 2.6 + d.x) * 0.4;
            lampMat.color.set("#ff5a45");
            if (glow) glow.scale.set(0.7, 0.7, 0.01);
          }
        }
      } else if (d.kind === "flag") {
        const op = e?.outposts[d.outpost as keyof typeof e.outposts];
        const liberated = op?.liberated ?? false;
        const raise = op ? Math.min(1, op.raisedT / 1.5) : 0;
        const topY = 4.55;
        const bottomY = 1.0;
        // 菜单状态略微升起便于展示
        const baseY = e ? bottomY : 3.6;
        d.obj.position.y = baseY + (topY - baseY) * raise;
        const target = liberated ? d.rebelMap : d.pirateMap;
        if (d.mat.map !== target) {
          d.mat.map = target;
          d.mat.needsUpdate = true;
        }
        d.obj.rotation.y = Math.sin(t * 2.4 + d.obj.position.x * 0.3) * 0.22 - 0.12 + Math.sin(t * 5.1) * 0.05;
        d.obj.rotation.z = Math.sin(t * 3.3 + d.obj.position.z) * 0.04;
      } else if (d.kind === "pickup") {
        const pk = e?.pickups.find((p) => p.id === d.id);
        if (e) {
          d.obj.visible = pk ? !pk.taken : false;
        } else {
          d.obj.visible = true;
        }
        d.obj.position.y = d.baseY + Math.sin(t * 2.1 + d.phase) * 0.07;
        d.obj.rotation.y = Math.sin(t * 0.8 + d.phase) * 0.25;
        if (d.glow) {
          const mat = d.glow.material as THREE.MeshBasicMaterial;
          mat.opacity = 0.32 + Math.sin(t * 3 + d.phase) * 0.12;
        }
      }
    }
  });

  return <primitive object={group} />;
}
