/** 主题布景：按赛道两侧与远景程序化摆放实例化道具（树木、蘑菇、风车、水晶、霓虹楼、星球…）。 */
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import type { PropKind, ThemeDef } from "../game/types";
import { makeFrame, sampleFrame, type TrackRuntime } from "../game/spline";
import { getWindowTexture } from "./canvasTextures";
import { terrainHeightAt, lakeFactor, terrainCfg } from "./terrain";

const GEOS: Record<string, THREE.BufferGeometry> = {
  box: new THREE.BoxGeometry(1, 1, 1),
  sphere: new THREE.SphereGeometry(1, 10, 7),
  sphereLo: new THREE.SphereGeometry(1, 7, 5),
  cone: new THREE.ConeGeometry(1, 1, 14),
  cone6: new THREE.ConeGeometry(1, 1, 6),
  cone4: new THREE.ConeGeometry(1, 1, 4),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 14),
  cyl6: new THREE.CylinderGeometry(1, 1, 1, 8),
  torus: new THREE.TorusGeometry(1, 0.32, 8, 20),
  torusThin: new THREE.TorusGeometry(1, 0.12, 6, 22),
  torusArch: new THREE.TorusGeometry(1, 0.07, 8, 30, Math.PI),
  octa: new THREE.OctahedronGeometry(1, 0),
  ico: new THREE.IcosahedronGeometry(1, 1),
  plane: new THREE.PlaneGeometry(1, 1),
  circle: new THREE.CircleGeometry(1, 32),
};

interface MatSpec {
  color: string;
  rough?: number;
  metal?: number;
  emissive?: string;
  ei?: number;
  basic?: boolean;
  win?: [number, string];
  transparent?: boolean;
  opacity?: number;
  noShadow?: boolean;
}

const mats = new Map<string, THREE.Material>();

function getMat(spec: MatSpec): THREE.Material {
  const key = JSON.stringify(spec);
  const hit = mats.get(key);
  if (hit) return hit;
  let mat: THREE.Material;
  if (spec.win) {
    const tex = getWindowTex(spec.win[0], spec.win[1]);
    mat = new THREE.MeshStandardMaterial({
      color: "#0b0e24",
      map: tex,
      emissive: new THREE.Color("#ffffff"),
      emissiveMap: tex,
      emissiveIntensity: 1.15,
      roughness: 0.55,
      metalness: 0.25,
    });
  } else if (spec.basic) {
    mat = new THREE.MeshBasicMaterial({
      color: spec.color,
      transparent: spec.transparent ?? false,
      opacity: spec.opacity ?? 1,
      toneMapped: false,
    });
  } else {
    mat = new THREE.MeshStandardMaterial({
      color: spec.color,
      roughness: spec.rough ?? 0.78,
      metalness: spec.metal ?? 0.04,
      emissive: new THREE.Color(spec.emissive ?? "#000000"),
      emissiveIntensity: spec.ei ?? 0,
      transparent: spec.transparent ?? false,
      opacity: spec.opacity ?? 1,
    });
  }
  mats.set(key, mat);
  return mat;
}

function getWindowTex(seed: number, tint: string): THREE.Texture {
  return getWindowTexture(seed, tint);
}

const std = (color: string, rough = 0.8, metal = 0.04, emissive?: string, ei = 0): MatSpec => ({ color, rough, metal, emissive, ei });
const glow = (color: string, opacity = 1): MatSpec => ({ color, basic: true, opacity, transparent: opacity < 1 });
const shine = (color: string, ei = 0.5, metal = 0.15): MatSpec => ({ color, rough: 0.2, metal, emissive: color, ei });

interface Inst {
  m: THREE.Matrix4;
  color?: THREE.Color;
}

class Builder {
  private groups = new Map<string, { geo: string; spec: MatSpec; items: Inst[] }>();

  add(geo: string, spec: MatSpec, p: [number, number, number], s: number | [number, number, number], r?: [number, number, number], color?: string): void {
    const key = `${geo}|${JSON.stringify(spec)}`;
    let g = this.groups.get(key);
    if (!g) {
      g = { geo, spec, items: [] };
      this.groups.set(key, g);
    }
    const sc: [number, number, number] = typeof s === "number" ? [s, s, s] : s;
    const rot = r ?? [0, 0, 0];
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2], "YXZ"));
    const m = new THREE.Matrix4().compose(new THREE.Vector3(p[0], p[1], p[2]), q, new THREE.Vector3(sc[0], sc[1], sc[2]));
    g.items.push({ m, color: color ? new THREE.Color(color) : undefined });
  }

  build(): THREE.InstancedMesh[] {
    const out: THREE.InstancedMesh[] = [];
    for (const g of this.groups.values()) {
      const geo = GEOS[g.geo];
      if (!geo || g.items.length === 0) continue;
      const mesh = new THREE.InstancedMesh(geo, getMat(g.spec), g.items.length);
      let anyColor = false;
      for (let i = 0; i < g.items.length; i++) {
        mesh.setMatrixAt(i, g.items[i].m);
        if (g.items[i].color) {
          mesh.setColorAt(i, g.items[i].color!);
          anyColor = true;
        }
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (anyColor && mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.castShadow = !g.spec.basic && g.spec.win === undefined && !g.spec.noShadow;
      mesh.receiveShadow = false;
      mesh.frustumCulled = false;
      mesh.computeBoundingSphere();
      out.push(mesh);
    }
    return out;
  }
}

function hash(a: number, b: number, c = 0): number {
  let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

interface Pal {
  trunk: string;
  foliage: string;
  foliage2: string;
  foliage3: string;
  rock: string;
  sand: string;
  cap: string;
  roof: string;
  metal: string;
  crystal: string;
  crystal2: string;
  glowA: string;
  glowB: string;
}

function palette(theme: ThemeDef): Pal {
  const id = theme.id;
  const maple: Record<string, Partial<Pal>> = {
    sakura: { foliage: "#ff9ec4", foliage2: "#ffc1dc", foliage3: "#ff7fb0", rock: "#9aa0a8", roof: "#d84a4a", cap: "#ff7aa8" },
    ice: { foliage: "#3fa6c9", foliage2: "#7fd6ee", foliage3: "#e8f8ff", rock: "#a9c4dc", roof: "#3b8fd4", cap: "#7fe6ff", crystal: "#7fe6ff", crystal2: "#b388ff" },
    aurora: { foliage: "#2d9c94", foliage2: "#5ef0c9", foliage3: "#b388ff", rock: "#4a5f78", roof: "#2c6e80", cap: "#5ef0c9", crystal: "#5ef0c9", crystal2: "#b388ff" },
    candy: { foliage: "#ff7fc4", foliage2: "#ffb3de", foliage3: "#ffe27a", rock: "#e7a8c8", roof: "#ff5fa8", cap: "#ff5fa8" },
    desert: { foliage: "#4fa85a", foliage2: "#7cc46a", foliage3: "#a9d980", rock: "#b98d5e", sand: "#e8c070", roof: "#c97a2c", cap: "#ffb347" },
    volcano: { foliage: "#7a3a2a", foliage2: "#a14a2e", foliage3: "#ff7a2f", rock: "#3a2d2d", roof: "#3a2a2c", cap: "#ff7a2f", crystal: "#ff9a5c", crystal2: "#ffd23f" },
    neon: { foliage: "#3ce6d0", foliage2: "#ff5fae", foliage3: "#8b5cf6", rock: "#2a2648", roof: "#1f1b3a", cap: "#ff3fae", crystal: "#35e6ff", crystal2: "#ff3fae", metal: "#7f8cff" },
    space: { rock: "#5d618c", metal: "#aab4d8", crystal: "#7cd8ff", crystal2: "#b388ff", cap: "#35e6ff", roof: "#2a2a5c" },
    starway: { rock: "#3c3a7a", metal: "#c9c2ff", crystal: "#7ff0ff", crystal2: "#ff7ad9", cap: "#35e6ff", roof: "#3a2f96" },
    rainbow: { rock: "#3b3676", metal: "#e8e2ff", crystal: "#ff9de6", crystal2: "#7ff0ff", cap: "#ffd23f", roof: "#3a2f96" },
    sky: { foliage: "#6fc46a", foliage2: "#a5e08e", foliage3: "#d8f5b8", rock: "#9fb6d8", roof: "#7c6fe0", cap: "#5eead4", crystal: "#b8f0ff", crystal2: "#c084fc" },
    ocean: { foliage: "#3cc4b0", foliage2: "#74e3d0", foliage3: "#b6f7ea", rock: "#37788c", roof: "#e07a4a", cap: "#ff8a5c", crystal: "#7ff0f5", crystal2: "#ff9ad5" },
    factory: { foliage: "#9a8f7a", foliage2: "#c2b59a", foliage3: "#ffb020", rock: "#55535c", roof: "#3a3a45", metal: "#b8c0cc", cap: "#ffb020" },
    flower: { foliage: "#4fbf52", foliage2: "#7ddc6a", foliage3: "#b8f08a", rock: "#98a0aa", roof: "#ff6b8a", cap: "#ff5f7a" },
    meadow: { foliage: "#4fbf52", foliage2: "#7ed96a", foliage3: "#aee98a", rock: "#9aa0a8", roof: "#e25a4a", cap: "#ff4f4f" },
    beach: { foliage: "#3dbd63", foliage2: "#6fd984", foliage3: "#b4ef9a", rock: "#c9b48e", roof: "#16b8cc", cap: "#ff6b4a" },
  };
  return {
    trunk: "#8a5a3c",
    foliage: "#4fbf52",
    foliage2: "#7ed96a",
    foliage3: "#aee98a",
    rock: "#8f95a2",
    sand: "#e8c070",
    cap: theme.curbA,
    roof: theme.curbA,
    metal: "#c3c9d6",
    crystal: theme.accent,
    crystal2: theme.accent2,
    glowA: theme.accent,
    glowB: theme.accent2,
    ...maple[id],
  };
}

type Add = (
  geo: string,
  spec: MatSpec,
  x: number,
  y: number,
  z: number,
  sx: number,
  sy: number,
  sz: number,
  rx?: number,
  ry?: number,
  rz?: number,
  color?: string,
) => void;

function propAdd(b: Builder, ox: number, oy: number, oz: number, yaw: number, k: number): Add {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return (geo, spec, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0, color) => {
    const wx = ox + (x * c + z * s) * k;
    const wy = oy + y * k;
    const wz = oz + (-x * s + z * c) * k;
    b.add(geo, spec, [wx, wy, wz], [sx * k, sy * k, sz * k], [rx, ry + yaw, rz], color);
  };
}

const FLOAT_KINDS = new Set<PropKind>(["cloud", "planet", "satellite", "island", "asteroid"]);
const FAR_ONLY = new Set<PropKind>(["volcano", "pyramid", "building", "gears", "pipe", "pipeline", "ruin", "lighthouse", "cloud", "island", "planet", "satellite", "asteroid", "rainbowArch"]);
const TINY = new Set<PropKind>(["flower", "candy", "lollipop", "donut", "lantern", "neonSign"]);

function buildProp(kind: PropKind, add: Add, pal: Pal, theme: ThemeDef, r: number): void {
  const wood = std(pal.trunk, 0.9);
  switch (kind) {
    case "tree": {
      add("cyl", wood, 0, 1.6, 0, 0.42, 3.2, 0.42);
      add("sphere", std(pal.foliage, 0.85), 0, 4.6, 0, 2.5, 2.2, 2.5);
      add("sphere", std(pal.foliage2, 0.85), 1.5, 3.7, 0.4, 1.6, 1.4, 1.6);
      add("sphere", std(pal.foliage3, 0.85), -1.3, 3.9, -0.5, 1.5, 1.3, 1.5);
      break;
    }
    case "pine": {
      add("cyl", wood, 0, 1.1, 0, 0.32, 2.2, 0.32);
      add("cone", std(pal.foliage, 0.85), 0, 3.7, 0, 2.4, 3.8, 2.4);
      add("cone", std(pal.foliage2, 0.85), 0, 5.7, 0, 1.85, 3.0, 1.85);
      add("cone", std(pal.foliage3, 0.8), 0, 7.4, 0, 1.2, 2.3, 1.2);
      break;
    }
    case "palm": {
      add("cyl", std("#a9744a", 0.9), 0.2, 2.9, 0, 0.34, 5.9, 0.34, 0, 0, -0.1);
      for (let i = 0; i < 5; i++) {
        const a = (Math.PI * 2 * i) / 5 + r * 2;
        add("sphereLo", std(i % 2 ? pal.foliage : pal.foliage2, 0.85), Math.cos(a) * 1.7, 5.4 - Math.abs(Math.cos(a)) * 0.35, Math.sin(a) * 1.7, 2.4, 0.24, 0.72, 0, -a, -0.32);
      }
      add("sphereLo", std("#7a4a2a", 0.8), 0.35, 5.35, 0.3, 0.42, 0.42, 0.42);
      break;
    }
    case "mushroom": {
      add("cyl", std("#fff1d8", 0.8), 0, 0.9, 0, 0.55, 1.8, 0.55);
      add("sphere", std(pal.cap, 0.55), 0, 2.2, 0, 1.95, 1.28, 1.95);
      add("sphereLo", std("#fff8ee", 0.7), 0.72, 2.82, 0.5, 0.38, 0.16, 0.38);
      add("sphereLo", std("#fff8ee", 0.7), -0.66, 2.74, 0.46, 0.3, 0.14, 0.3);
      add("sphereLo", std("#fff8ee", 0.7), 0.05, 3.0, -0.58, 0.34, 0.14, 0.34);
      break;
    }
    case "flower": {
      const pc = ["#ff6fa8", "#ffffff", "#ffb02e", "#b388ff", "#ff5f7a"][Math.floor(r * 5) % 5];
      add("cyl", std("#3fa84a", 0.9), 0, 0.9, 0, 0.13, 1.8, 0.13);
      add("sphere", std("#ffd23f", 0.6), 0, 1.95, 0, 0.36, 0.3, 0.36);
      for (let i = 0; i < 5; i++) {
        const a = (Math.PI * 2 * i) / 5;
        add("sphereLo", std(pc, 0.7), Math.cos(a) * 0.62, 1.95, Math.sin(a) * 0.62, 0.46, 0.2, 0.46);
      }
      break;
    }
    case "windmill": {
      add("cyl", std("#f7f1e6", 0.7), 0, 3.6, 0, 1.95, 7.2, 1.95);
      add("cone", std(pal.roof, 0.6), 0, 8.5, 0, 2.2, 2.3, 2.2);
      add("box", std("#7a5236", 0.85), 0, 1.3, 1.9, 1.0, 2.3, 0.28);
      add("sphere", std("#ffd23f", 0.4, 0.3), 0, 6.9, 2.15, 0.42, 0.42, 0.42);
      for (let i = 0; i < 4; i++) {
        const a = (Math.PI / 2) * i + 0.4;
        add("box", std(i % 2 ? "#fff7e6" : "#ffd9c2", 0.7), -Math.sin(a) * 2.5, 6.9 + Math.cos(a) * 2.5, 2.15, 0.46, 5.2, 0.14, 0, 0, a);
      }
      break;
    }
    case "rock": {
      add("ico", std(pal.rock, 0.95), 0, 1.0, 0, 2.0, 1.55, 1.8, r * 0.4, r * 3, 0);
      add("ico", std(pal.rock, 0.95), 1.6, 0.55, 0.7, 1.0, 0.75, 0.9, 0, r * 2, 0.3);
      break;
    }
    case "candy":
    case "lollipop": {
      add("cyl", std("#fffaf0", 0.6), 0, 1.7, 0, 0.16, 3.4, 0.16);
      add("cyl", std(r > 0.5 ? "#ff5fa8" : pal.glowB, 0.35), 0, 4.1, 0, 1.7, 0.34, 1.7, Math.PI / 2, 0, 0);
      add("cyl", std("#ffffff", 0.4), 0, 4.1, 0.14, 1.08, 0.24, 1.08, Math.PI / 2, 0, 0);
      add("cyl", std(r > 0.5 ? "#ffd23f" : "#b388ff", 0.35), 0, 4.1, 0.26, 0.52, 0.16, 0.52, Math.PI / 2, 0, 0);
      break;
    }
    case "donut": {
      add("torus", std("#e8a55c", 0.75), 0, 2.9, 0, 2.0, 2.0, 2.0, 0, 0, 0.2);
      add("torus", std(r > 0.5 ? "#ff6fb5" : "#7dd3fc", 0.4), 0.05, 2.95, 0.32, 1.86, 1.86, 1.15, 0, 0, 0.2);
      for (let i = 0; i < 4; i++) {
        const a = i * 1.57 + 0.4;
        add("box", std(["#ffe27a", "#ffffff", "#5ed44a", "#8b5cf6"][i], 0.5), Math.cos(a) * 1.86, 2.95 + Math.sin(a) * 1.86 - 0.3, 0.62, 0.17, 0.62, 0.12, 0, 0, a - 0.5);
      }
      break;
    }
    case "hut": {
      add("box", std("#fff1d8", 0.85), 0, 1.7, 0, 4.4, 3.4, 4.0);
      add("cone4", std(pal.roof, 0.65), 0, 4.7, 0, 3.9, 2.6, 3.9, 0, Math.PI / 4, 0);
      add("box", std("#7a5236", 0.8), 0, 1.15, 2.05, 1.25, 2.3, 0.16);
      add("box", glow("#ffe28a"), 1.3, 2.3, 2.04, 0.62, 0.62, 0.08);
      add("box", glow("#ffe28a"), -1.3, 2.3, 2.04, 0.62, 0.62, 0.08);
      break;
    }
    case "lighthouse": {
      add("cyl", std("#f7f4ee", 0.7), 0, 3.6, 0, 2.3, 7.2, 2.3);
      add("cyl", std("#e2433a", 0.65), 0, 6.3, 0, 1.95, 2.2, 1.95);
      add("cyl", std("#f7f4ee", 0.7), 0, 8.8, 0, 1.65, 2.9, 1.65);
      add("cyl", std("#3a3f55", 0.6), 0, 10.35, 0, 2.1, 0.36, 2.1);
      add("cyl", glow("#fff3a0"), 0, 11.15, 0, 1.15, 1.35, 1.15);
      add("cone", std("#e2433a", 0.6), 0, 12.65, 0, 1.8, 2.0, 1.8);
      break;
    }
    case "pyramid": {
      add("cone4", std(pal.sand, 0.92), 0, 4.6, 0, 7.8, 9.2, 7.8, 0, Math.PI / 4, 0);
      add("cone4", std("#d9a94f", 0.92), 6.5, 2.6, 2.6, 4.4, 5.2, 4.4, 0, Math.PI / 4 + 0.2, 0);
      break;
    }
    case "obelisk": {
      add("box", std(pal.sand, 0.9), 0, 4.0, 0, 1.5, 8.0, 1.5);
      add("cone4", glow("#ffd23f"), 0, 8.85, 0, 1.06, 1.3, 1.06, 0, Math.PI / 4, 0);
      add("box", glow(pal.glowB), 0, 4.4, 0.77, 0.32, 4.4, 0.07);
      add("box", std("#c9a35a", 0.85), 0, 0.35, 0, 2.6, 0.7, 2.6);
      break;
    }
    case "cactus": {
      add("cyl", std(pal.foliage, 0.85), 0, 2.2, 0, 0.72, 4.4, 0.72);
      add("sphereLo", std(pal.foliage, 0.85), 0, 4.4, 0, 0.72, 0.72, 0.72);
      add("cyl", std(pal.foliage2, 0.85), -1.25, 2.3, 0, 0.42, 2.0, 0.42);
      add("cyl", std(pal.foliage2, 0.85), -0.78, 3.0, 0, 0.34, 0.95, 0.34, 0, 0, Math.PI / 2);
      add("cyl", std(pal.foliage2, 0.85), 1.2, 3.2, 0, 0.4, 1.7, 0.4);
      add("cyl", std(pal.foliage2, 0.85), 0.78, 3.8, 0, 0.32, 0.9, 0.32, 0, 0, Math.PI / 2);
      add("sphereLo", glow("#ff6fa8"), 0.04, 5.08, 0, 0.34, 0.24, 0.34);
      break;
    }
    case "volcano": {
      add("cone", std("#3a2b2f", 0.95), 0, 7.5, 0, 15, 15, 15);
      add("cone", std("#4a3438", 0.95), 8, 2.6, 4, 8, 5.4, 8);
      add("cone6", glow("#ff7a2f"), 0, 15.05, 0, 3.0, 2.2, 3.0);
      add("sphereLo", glow("#ffd23f"), 0, 15.9, 0, 1.5, 1.2, 1.5);
      add("box", glow("#ff5a1f", 0.9), 0, 5.6, 10.2, 1.1, 9.5, 0.5, 0.45, 0, 0);
      add("box", glow("#ff7a2f", 0.85), -5.4, 4.6, 8.8, 0.9, 8.2, 0.5, 0.35, 0.5, 0.25);
      break;
    }
    case "crystal": {
      add("octa", shine(pal.crystal, 0.55, 0.2), 0, 3.4, 0, 1.05, 4.2, 1.05);
      add("octa", shine(pal.crystal2, 0.5, 0.2), 1.25, 2.0, 0.3, 0.7, 2.5, 0.7, 0, 0, -0.32);
      add("octa", shine(pal.crystal, 0.5, 0.2), -1.15, 2.3, -0.25, 0.74, 2.9, 0.74, 0.12, 0, 0.3);
      add("octa", shine("#ffffff", 0.6, 0.1), 0.2, 1.2, -1.0, 0.48, 1.4, 0.48, 0.2, 0.3, 0.2);
      break;
    }
    case "building": {
      const h = 14 + r * 24;
      const w = 5.5 + r * 3.5;
      const tint = [pal.glowA, pal.glowB, "#ffe28a", "#7ff0ff"][Math.floor(r * 7) % 4];
      add("box", { color: "#ffffff", win: [Math.floor(r * 97) + 1, tint] } as MatSpec, 0, h / 2, 0, w, h, w);
      add("box", { color: "#ffffff", win: [Math.floor(r * 53) + 7, tint] } as MatSpec, w * 0.72, h * 0.34, -w * 0.25, w * 0.62, h * 0.68, w * 0.7);
      add("box", std("#181a36", 0.6, 0.3), 0, h + 0.5, 0, w * 0.5, 1.0, w * 0.5);
      add("box", glow(tint), 0, h + 2.0, 0, 0.3, 3.2, 0.3);
      add("box", glow(tint), 0, h * 0.9, w / 2 + 0.05, w * 0.72, 0.34, 0.1);
      break;
    }
    case "neonSign": {
      add("box", std("#1d1a36", 0.5, 0.4), 0, 4.0, 0, 0.5, 8.0, 0.5);
      add("box", glow(pal.glowB), 0, 8.2, 0, 4.8, 2.3, 0.42);
      add("box", glow("#ffffff"), 0, 8.2, 0.3, 3.2, 0.7, 0.1);
      add("box", glow(pal.glowA), 0.2, 5.2, 0.2, 0.4, 4.2, 0.4);
      add("torusThin", glow(pal.glowA), 0, 8.2, 0.33, 1.35, 1.35, 1.35, 0, 0, 0);
      break;
    }
    case "cloud": {
      const m: MatSpec = { ...std("#ffffff", 1, 0, "#ffffff", 0.62), noShadow: true };
      add("sphere", m, 0, 0, 0, 4.2, 2.5, 3.0);
      add("sphere", m, 3.4, -0.3, 0.4, 3.0, 2.0, 2.4);
      add("sphere", m, -3.3, -0.4, -0.2, 2.7, 1.8, 2.2);
      add("sphere", m, 1.2, 1.3, -0.4, 2.6, 2.0, 2.2);
      add("sphere", m, -1.2, 1.0, 0.6, 2.2, 1.6, 1.8);
      break;
    }
    case "island": {
      add("cone", std(pal.rock, 0.95), 0, -2.6, 0, 5.4, 5.6, 5.4, Math.PI, 0, 0);
      add("cyl", std(pal.foliage, 0.85), 0, 0.5, 0, 5.0, 1.1, 5.0);
      add("sphere", std(pal.foliage2, 0.85), 2.0, 1.8, 0.2, 2.2, 1.7, 2.2);
      add("cyl", wood, 2.0, 1.6, 0.2, 0.3, 2.0, 0.3);
      add("sphere", std(pal.foliage3, 0.85), -2.0, 2.2, -0.5, 1.8, 1.5, 1.8);
      add("cyl", wood, -2.0, 1.9, -0.5, 0.26, 2.2, 0.26);
      add("box", glow("#bfeaff", 0.85), 0.6, -1.6, 4.9, 1.0, 4.2, 0.14);
      break;
    }
    case "coral": {
      const cs = [pal.cap, pal.glowB, pal.foliage2, palette(theme).crystal];
      add("cyl", std(cs[0], 0.6), 0, 1.7, 0, 0.44, 3.4, 0.44);
      add("cyl", std(cs[0], 0.6), -1.1, 2.1, 0, 0.34, 2.4, 0.34, 0, 0, 0.45);
      add("cyl", std(cs[0], 0.6), 1.0, 2.4, 0.2, 0.32, 2.4, 0.32, 0, 0, -0.45);
      add("sphereLo", std(cs[1], 0.55), 0, 3.55, 0, 0.55, 0.55, 0.55);
      add("sphereLo", std(cs[2], 0.55), -1.7, 3.3, 0, 0.45, 0.45, 0.45);
      add("sphereLo", std(cs[3], 0.55), 1.55, 3.7, 0.2, 0.42, 0.42, 0.42);
      add("sphereLo", std(cs[1], 0.55), 0.9, 1.2, 1.1, 0.9, 0.7, 0.7);
      break;
    }
    case "gears": {
      const gm = std(pal.metal, 0.35, 0.75);
      const gm2 = std("#d9a441", 0.35, 0.75);
      add("torus", gm, 0, 3.6, 0, 3.3, 3.3, 1.0);
      add("torus", gm2, 0, 3.6, 0, 1.7, 1.7, 1.0);
      for (let i = 0; i < 4; i++) add("box", gm, 0, 3.6, 0, 6.0, 0.42, 0.5, 0, 0, (i * Math.PI) / 4);
      add("torus", gm2, 4.4, 1.8, 0.4, 2.0, 2.0, 0.9);
      add("box", gm2, 4.4, 1.8, 0.4, 3.6, 0.34, 0.45, 0, 0, 0.5);
      break;
    }
    case "pipe":
    case "pipeline": {
      const pm = std(pal.metal, 0.4, 0.65);
      const pm2 = std(pal.glowB === "#35e6ff" ? "#ffb020" : pal.glowB, 0.4, 0.5);
      add("cyl", pm, 0, 2.4, 0, 1.05, 8.0, 1.05, 0, 0, Math.PI / 2);
      add("cyl", pm2, 2.6, 2.4, 0, 1.32, 0.7, 1.32, 0, 0, Math.PI / 2);
      add("cyl", pm2, -2.6, 2.4, 0, 1.32, 0.7, 1.32, 0, 0, Math.PI / 2);
      add("box", std("#3a3f4d", 0.7, 0.3), -2.2, 0.9, 0, 0.65, 1.8, 1.2);
      add("box", std("#3a3f4d", 0.7, 0.3), 2.2, 0.9, 0, 0.65, 1.8, 1.2);
      add("cyl", pm, 3.6, 3.8, 0, 0.8, 3.2, 0.8);
      break;
    }
    case "planet": {
      const base = [pal.crystal, pal.crystal2, "#ffb36b", "#7ff0ff", "#ff8fd0"][Math.floor(r * 4.99) % 5];
      add("sphere", std(base, 0.65, 0.1, base, 0.25), 0, 0, 0, 1, 1, 1);
      add("sphere", std(pal.crystal2, 0.7, 0.1, pal.crystal2, 0.2), 0.55, 0.35, 0.72, 0.34, 0.2, 0.16, 0, 0, -0.4);
      add("sphere", std("#ffffff", 0.7, 0.1, "#ffffff", 0.15), -0.5, -0.28, 0.78, 0.24, 0.14, 0.12, 0, 0, 0.3);
      add("torusThin", std(pal.glowA, 0.35, 0.4, pal.glowA, 0.5), 0, 0, 0, 1.7, 1.7, 1.7, 1.25, 0.3, 0.2);
      add("sphereLo", std("#e6e9f5", 0.8), 2.3, 0.7, 0.5, 0.16, 0.16, 0.16);
      break;
    }
    case "satellite": {
      const m = std(pal.metal, 0.4, 0.7);
      add("box", m, 0, 0, 0, 2.2, 1.7, 1.8);
      add("box", std("#2a3f9e", 0.3, 0.5, "#2f5fff", 0.35), 3.3, 0, 0, 3.4, 0.1, 1.5);
      add("box", std("#2a3f9e", 0.3, 0.5, "#2f5fff", 0.35), -3.3, 0, 0, 3.4, 0.1, 1.5);
      add("cone", std("#f2f4ff", 0.6), 0, 1.6, 0, 1.2, 0.9, 1.2, Math.PI, 0, 0);
      add("cyl", m, 0, 2.2, 0, 0.14, 1.4, 0.14);
      add("sphereLo", glow("#ff5f7a"), 0, 3.0, 0, 0.22, 0.22, 0.22);
      break;
    }
    case "asteroid": {
      add("ico", std(pal.rock, 0.95), 0, 0, 0, 1.8, 1.5, 1.7, 0.3, r * 3, 0.2);
      add("ico", std(pal.rock, 0.95), 1.6, 0.5, 0.3, 0.75, 0.65, 0.7, 0, r * 2, 0);
      add("sphereLo", glow(pal.crystal), 0.4, 0.7, 0.9, 0.26, 0.26, 0.26);
      add("sphereLo", glow(pal.crystal2), -0.7, -0.3, 1.1, 0.2, 0.2, 0.2);
      break;
    }
    case "starPillar": {
      add("cyl", std("#1d1a44", 0.5, 0.4), 0, 0.6, 0, 2.3, 1.2, 2.3);
      add("cyl", shine(pal.crystal, 0.35, 0.2), 0, 4.4, 0, 1.25, 6.6, 1.25);
      add("torusThin", glow("#ffffff"), 0, 2.0, 0, 1.85, 1.85, 1.85, Math.PI / 2, 0, 0);
      add("torusThin", glow(pal.glowB), 0, 6.6, 0, 1.45, 1.45, 1.45, Math.PI / 2, 0, 0);
      add("octa", glow("#ffe27a"), 0, 9.25, 0, 1.3, 1.85, 1.3, 0, r * 2, 0);
      break;
    }
    case "torii": {
      const red = std("#e2433a", 0.6);
      add("cyl", red, -2.5, 3.3, 0, 0.42, 6.6, 0.42);
      add("cyl", red, 2.5, 3.3, 0, 0.42, 6.6, 0.42);
      add("box", red, 0, 6.9, 0, 7.4, 0.6, 0.7);
      add("box", std("#b92f2a", 0.6), 0, 7.8, 0, 8.4, 0.52, 0.95);
      add("box", std("#ffd23f", 0.4, 0.3), 0, 6.0, 0, 0.72, 1.15, 0.42);
      add("box", std("#3a2a2a", 0.8), 0, 0.3, 0, 7.0, 0.6, 1.1);
      break;
    }
    case "lantern": {
      add("cyl", std("#4a3628", 0.85), 0, 1.9, 0, 0.18, 3.8, 0.18);
      add("box", std("#2f2620", 0.8), 0, 0.2, 0, 0.8, 0.4, 0.8);
      add("box", glow("#ffd98a"), 0, 4.1, 0, 0.78, 1.05, 0.78);
      add("cone4", std("#3a2a22", 0.8), 0, 4.85, 0, 0.86, 0.55, 0.86, 0, Math.PI / 4, 0);
      break;
    }
    case "gate": {
      const pm = std(theme.wallA, 0.6, 0.2);
      add("box", pm, -2.8, 3.1, 0, 0.85, 6.2, 0.85);
      add("box", pm, 2.8, 3.1, 0, 0.85, 6.2, 0.85);
      add("box", std(theme.wallB, 0.55, 0.2), 0, 6.5, 0, 7.4, 0.85, 1.0);
      add("torusThin", glow(pal.glowA), 0, 6.5, 0.52, 1.45, 1.45, 1.45);
      add("sphereLo", glow(pal.glowB), 0, 7.6, 0, 0.5, 0.5, 0.5);
      break;
    }
    case "ruin": {
      const sm = std(pal.sand, 0.92);
      add("cyl", sm, -2.2, 2.6, 0, 0.62, 5.2, 0.62);
      add("cyl", sm, 0, 1.7, 0, 0.62, 3.4, 0.62);
      add("cyl", sm, 2.2, 3.3, 0, 0.62, 6.6, 0.62);
      add("box", sm, 0, 6.4, 0, 6.0, 0.7, 1.2);
      add("box", sm, 3.4, 0.45, 1.0, 2.2, 0.9, 1.0, 0, 0.4, 0);
      break;
    }
    case "bubbleTree": {
      add("cyl", std("#2c8a94", 0.8), 0, 2.7, 0, 0.44, 5.4, 0.44);
      add("sphere", std(pal.foliage, 0.3, 0.1, pal.foliage, 0.35), 0, 6.2, 0, 2.3, 2.0, 2.3);
      add("sphere", std(pal.foliage2, 0.3, 0.1, pal.foliage2, 0.4), 1.7, 5.3, 0.4, 1.4, 1.3, 1.4);
      add("sphere", std(pal.foliage3, 0.3, 0.1, pal.foliage3, 0.4), -1.5, 5.0, -0.4, 1.2, 1.1, 1.2);
      break;
    }
    default:
      add("sphere", std(pal.foliage), 0, 1.5, 0, 1.5, 1.5, 1.5);
  }
}

const BALLOON_SETS: Record<string, [string, string, string][]> = {
  meadow: [["#ff5a36", "#fff4e8", "#ffd23f"], ["#35c8ff", "#ffffff", "#ff5fa8"], ["#5ed44a", "#fff7c8", "#ff9f43"]],
  beach: [["#ff8a3d", "#fff5e0", "#18c3dd"], ["#ffd23f", "#ffffff", "#ff5fa8"], ["#18c3dd", "#ffffff", "#ffb347"]],
  candy: [["#ff5fa8", "#fff4fb", "#ffe27a"], ["#b388ff", "#ffffff", "#ff7ac8"], ["#ffd23f", "#ffffff", "#ff5fa8"]],
  flower: [["#ff7eb6", "#ffffff", "#ffd23f"], ["#ffd23f", "#fff8e0", "#ff6b8a"], ["#7dd3fc", "#ffffff", "#ff9f43"]],
  volcano: [["#ff7a2f", "#2a1a1c", "#ffd23f"], ["#ffb347", "#3a2226", "#ff4d3a"], ["#ff4d3a", "#ffe0b0", "#ffd23f"]],
  desert: [["#ffb347", "#fff2d6", "#38bdf8"], ["#e07a2f", "#ffe9c4", "#ffd23f"], ["#38bdf8", "#ffffff", "#ffb347"]],
  ice: [["#7fe6ff", "#ffffff", "#b388ff"], ["#b388ff", "#f2fbff", "#35d6ff"], ["#ffffff", "#bfe9ff", "#7fe6ff"]],
  neon: [["#35e6ff", "#1a1640", "#ff3fae"], ["#ff3fae", "#1a1640", "#35e6ff"], ["#ffd23f", "#201a48", "#35e6ff"]],
  sky: [["#ff70b8", "#ffffff", "#7dd3fc"], ["#5eead4", "#ffffff", "#ffd23f"], ["#c084fc", "#fff4fb", "#7dd3fc"]],
  ocean: [["#ff9a6b", "#e6fffb", "#35d6ff"], ["#35d6ff", "#e6fffb", "#ffe66d"], ["#ff6fb5", "#e6fffb", "#35d6ff"]],
  factory: [["#ffb020", "#2a2a33", "#35e6ff"], ["#35e6ff", "#2a2a33", "#ffb020"], ["#ffd23f", "#3a3742", "#ff7a2f"]],
  space: [["#7cd8ff", "#1a1840", "#ffd23f"], ["#ff5ad1", "#141240", "#35e6ff"], ["#ffd23f", "#1a1840", "#7cd8ff"]],
  starway: [["#35e6ff", "#1c1658", "#ff5ad1"], ["#ff5ad1", "#1c1658", "#ffd23f"], ["#ffd23f", "#1c1658", "#35e6ff"]],
  aurora: [["#5ef0c9", "#0c2d44", "#b388ff"], ["#b388ff", "#0c2d44", "#5ef0c9"], ["#35d6ff", "#0c2d44", "#ff7fd0"]],
  sakura: [["#ff7aa8", "#fff5f8", "#ffd23f"], ["#ffd23f", "#fff5f8", "#ff7aa8"], ["#b388ff", "#fff5f8", "#ff7aa8"]],
  rainbow: [["#ff5ad1", "#1c1658", "#ffd23f"], ["#ffd23f", "#1c1658", "#35e6ff"], ["#35e6ff", "#1c1658", "#ff5ad1"]],
};

const LANDMARK_K: Record<string, number> = {
  meadow: 1.95, beach: 1.7, candy: 1.85, flower: 1.95, volcano: 1.45, desert: 1.6, ice: 1.45, neon: 1.25,
  sky: 1.45, ocean: 1.45, factory: 1.35, space: 1.3, starway: 1.5, aurora: 1.6, sakura: 1.45, rainbow: 1.65,
};
const LANDMARK_LIFT: Record<string, number> = { sky: 17, space: 20, starway: 10, neon: 0 };

function addBalloon(b: Builder, x: number, y: number, z: number, k: number, c1: string, c2: string, c3: string, yaw: number): void {
  const add = propAdd(b, x, y, z, yaw, k);
  add("sphere", std(c1, 0.5, 0.02, c1, 0.2), 0, 9.4, 0, 3.4, 4.1, 3.4);
  add("sphere", std(c2, 0.5, 0.02, c2, 0.14), 0, 9.2, 0, 3.56, 1.05, 3.56);
  add("sphere", std(c3, 0.5, 0.02, c3, 0.14), 0, 10.7, 0, 2.45, 0.95, 2.45);
  add("cone", std(c2, 0.6), 0, 5.5, 0, 1.1, 1.35, 1.1, Math.PI, 0, 0);
  add("box", std("#8a5a3c", 0.85), 0, 4.0, 0, 1.2, 1.0, 1.2);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add("box", std("#3a2a22", 0.9), sx * 0.42, 5.05, sz * 0.42, 0.055, 2.0, 0.055, sz * 0.2, 0, -sx * 0.2);
}

/** 主题地标：每个主题 1 组大型组合建筑，放在赛道环内 / 外侧作为视觉焦点。 */
function addLandmark(b: Builder, theme: ThemeDef, pal: Pal, ox: number, oy: number, oz: number, yaw: number, k: number, r: number): void {
  const add = propAdd(b, ox, oy, oz, yaw, k);
  const white = std("#fff6ea", 0.7);
  switch (theme.id) {
    case "meadow":
    case "flower": {
      add("cyl", std("#f7f1e6", 0.7), 0, 5, 0, 2.6, 10, 2.6);
      add("cone", std("#d94a3a", 0.6), 0, 11.7, 0, 3.1, 3.3, 3.1);
      add("box", std("#7a5236", 0.85), 0, 1.8, 2.56, 1.3, 3.2, 0.3);
      add("sphere", std("#ffd23f", 0.4, 0.3), 0, 9.6, 2.92, 0.56, 0.56, 0.56);
      for (let i = 0; i < 4; i++) {
        const a = (Math.PI / 2) * i + 0.35;
        add("box", std(i % 2 ? "#fff7e6" : "#ffd9c2", 0.7), -Math.sin(a) * 3.4, 9.6 + Math.cos(a) * 3.4, 2.92, 0.62, 6.8, 0.18, 0, 0, a);
      }
      add("box", std("#c53a30", 0.8), 11, 2.6, 2, 8, 5.2, 6);
      add("cone4", std("#7a2a24", 0.7), 11, 6.7, 2, 4.4, 3.2, 5.6, 0, Math.PI / 4, 0);
      add("box", std("#fff1d8", 0.8), 11, 2.2, 5.05, 2.4, 3.6, 0.25);
      add("box", glow("#ffe28a"), 8.2, 3.6, 5.05, 1.1, 1.1, 0.12);
      add("box", glow("#ffe28a"), 13.8, 3.6, 5.05, 1.1, 1.1, 0.12);
      add("cyl", std("#e7e2d8", 0.7), 17.6, 4.2, 0, 2.1, 8.4, 2.1);
      add("sphere", std("#c94a3a", 0.6), 17.6, 8.6, 0, 2.15, 1.5, 2.15);
      break;
    }
    case "beach": {
      buildProp("lighthouse", add, pal, theme, 0.3);
      add("box", std("#b98455", 0.85), 8.5, 1.6, 1.5, 7, 3.2, 5);
      add("cone4", std("#ef7a4a", 0.6), 8.5, 4.6, 1.5, 4.6, 2.7, 3.6, 0, Math.PI / 4, 0);
      add("box", std("#fff1d8", 0.8), 6.2, 1.3, 4.05, 1.3, 2.5, 0.16);
      add("box", glow("#ffe28a"), 10.8, 2.0, 4.05, 0.8, 0.8, 0.1);
      add("box", std("#a9744a", 0.85), 1.5, 0.35, 12, 5, 0.4, 24);
      for (let i = 0; i < 4; i++) add("cyl", std("#7a5236", 0.9), 1.5 + (i % 2 ? 2.1 : -2.1), 1.0, 3 + i * 6, 0.18, 1.8, 0.18);
      break;
    }
    case "candy": {
      // 巨型摩天轮
      add("box", std("#f4f7ff", 0.55, 0.15), -5.6, 7.6, 0, 0.55, 17.5, 0.55, 0, 0, 0.34);
      add("box", std("#f4f7ff", 0.55, 0.15), 5.6, 7.6, 0, 0.55, 17.5, 0.55, 0, 0, -0.34);
      add("box", std("#f4f7ff", 0.55, 0.15), -5.6, 7.6, 0.7, 0.55, 17.5, 0.55, 0, 0, 0.34);
      add("box", std("#f4f7ff", 0.55, 0.15), 5.6, 7.6, 0.7, 0.55, 17.5, 0.55, 0, 0, -0.34);
      add("torus", std("#ff6fb5", 0.32, 0.2, "#ff6fb5", 0.35), 0, 15.6, 0.2, 8.5, 8.5, 1.3);
      add("torus", std("#ffe27a", 0.32, 0.2, "#ffe27a", 0.35), 0, 15.6, 0.6, 8.95, 8.95, 1.1);
      const cabCols = ["#ff5fa8", "#ffd23f", "#35d6ff", "#8b5cf6", "#5ed44a", "#ff8a3d", "#ffffff", "#ff4d6d"];
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        add("box", std("#ffffff", 0.5), Math.cos(a) * 4.25, 15.6 + Math.sin(a) * 4.25, 0.75, 0.22, 8.4, 0.16, 0, 0, a - Math.PI / 2);
        const ca = a + 0.42;
        add("box", std(cabCols[i], 0.5), Math.cos(ca) * 8.7, 15.6 + Math.sin(ca) * 8.7, 1.1, 1.85, 1.75, 2.0);
        add("cone4", std("#ffffff", 0.5), Math.cos(ca) * 8.7, 17.2 + Math.sin(ca) * 8.7, 1.1, 1.35, 0.95, 1.35, Math.PI, Math.PI / 4, 0);
      }
      add("sphere", std("#ffe27a", 0.4, 0.2, "#ffe27a", 0.4), 0, 15.6, 1.4, 1.3, 1.3, 1.3);
      add("box", std("#ff9ed4", 0.7), 0, 0.5, 0.3, 14, 1.0, 4.5);
      break;
    }
    case "volcano": {
      buildProp("volcano", add, pal, theme, 0.35);
      add("torusThin", glow("#ffb02e"), 0, 0.4, 0, 23, 23, 23, Math.PI / 2, 0, 0);
      break;
    }
    case "desert": {
      add("cone4", std("#e8c070", 0.9), 0, 6.4, 0, 11.4, 12.8, 11.4, 0, Math.PI / 4, 0);
      add("cone4", std("#f1cf85", 0.88), 0, 12.2, 0, 3.9, 2.6, 3.9, 0, Math.PI / 4, 0);
      add("cone4", std("#d9a94f", 0.9), 13.5, 4.1, 4.5, 7.2, 8.2, 7.2, 0, Math.PI / 4, 0);
      // 狮身人面像
      const sand = std("#e0b365", 0.9);
      add("box", sand, -12.5, 1.6, 7, 7.6, 3.0, 4.2);
      add("box", sand, -12.5, 4.0, 8.2, 3.0, 2.8, 2.8);
      add("box", std("#c9973f", 0.85), -12.5, 5.0, 8.1, 3.4, 1.0, 3.2);
      add("box", std("#c9973f", 0.85), -14.4, 2.6, 8.0, 0.8, 3.6, 2.6);
      add("box", std("#c9973f", 0.85), -10.6, 2.6, 8.0, 0.8, 3.6, 2.6);
      add("box", sand, -15.4, 1.0, 10.2, 1.7, 2.0, 4.2);
      add("box", sand, -9.6, 1.0, 10.2, 1.7, 2.0, 4.2);
      add("box", glow("#38bdf8"), -8.6, 3.9, 3.6, 0.5, 3.4, 0.12);
      break;
    }
    case "ice":
    case "aurora": {
      const c1 = theme.id === "ice" ? "#bff0ff" : "#5ef0c9";
      const c2 = theme.id === "ice" ? "#7ec8ff" : "#b388ff";
      add("cyl", std("#e8f8ff", 0.35, 0.05, "#bfe9ff", 0.25), 0, 1.1, 0, 9, 2.2, 9);
      add("octa", shine(c1, 0.6, 0.2), 0, 13, 0, 2.7, 12.2, 2.7);
      add("octa", shine(c2, 0.55, 0.2), -5.6, 8.6, 1.2, 1.8, 8.0, 1.8, 0, 0, 0.28);
      add("octa", shine("#ffffff", 0.5, 0.15), 5.6, 9.6, -0.8, 1.9, 9.2, 1.9, 0.12, 0, -0.26);
      add("octa", shine(c1, 0.55, 0.2), -10.2, 5.0, -1.6, 1.3, 5.0, 1.3, 0.1, 0, 0.42);
      add("octa", shine(c2, 0.55, 0.2), 10.4, 5.6, 1.8, 1.4, 5.6, 1.4, -0.1, 0, -0.4);
      add("octa", shine(c1, 0.5, 0.15), 2.8, 4.2, 6.4, 1.0, 4.2, 1.0, 0.2, 0.4, -0.25);
      add("torusThin", glow(c2), 0, 13, 0, 6.4, 6.4, 6.4, Math.PI / 2, 0, 0);
      add("torusThin", glow(c1), 0, 8.5, 0, 10.5, 10.5, 10.5, Math.PI / 2, 0, 0);
      break;
    }
    case "neon": {
      add("box", { color: "#ffffff", win: [311, "#35e6ff"] } as MatSpec, 0, 18, 0, 9, 36, 9);
      add("box", { color: "#ffffff", win: [312, "#ff5fae"] } as MatSpec, -10.5, 11, 2, 6.5, 22, 7);
      add("box", { color: "#ffffff", win: [313, "#ffe28a"] } as MatSpec, 10.5, 14, -2, 7, 28, 7.5);
      add("torus", glow("#35e6ff"), 0, 39.5, 0, 8.5, 8.5, 8.5, Math.PI / 2, 0, 0);
      add("torusThin", glow("#ff3fae"), 0, 39.5, 0, 6.4, 6.4, 6.4, Math.PI / 2, 0, 0);
      add("octa", glow("#ffe27a"), 0, 45.5, 0, 1.9, 2.8, 1.9);
      add("box", glow("#35e6ff"), 0, 31, 4.7, 7.2, 1.2, 0.25);
      add("box", glow("#ff3fae"), 0, 24, 4.7, 5.2, 2.2, 0.25);
      add("box", glow("#ffe27a"), -10.5, 20, 5.6, 4.6, 1.0, 0.25);
      add("box", glow("#35e6ff"), 10.5, 25, 2.3, 4.6, 1.0, 0.25);
      break;
    }
    case "sky": {
      add("cone", std("#8fa8c8", 0.9), 0, -2.8, 0, 10.5, 7.4, 10.5, Math.PI, 0, 0);
      add("cyl", std("#a5e08e", 0.85), 0, 1.05, 0, 9.8, 1.5, 9.8);
      add("cyl", white, 0, 7.6, 0, 2.9, 12.8, 2.9);
      add("cone", std("#6f7bff", 0.5), 0, 15.4, 0, 3.7, 4.3, 3.7);
      add("cyl", white, -5.8, 5.0, 1.0, 1.9, 8.0, 1.9);
      add("cone", std("#ff7fb8", 0.5), -5.8, 10.2, 1.0, 2.5, 3.1, 2.5);
      add("cyl", white, 5.4, 6.2, -0.6, 2.1, 10.4, 2.1);
      add("cone", std("#ffd23f", 0.5), 5.4, 12.4, -0.6, 2.8, 3.3, 2.8);
      add("cyl", white, 1.0, 5.4, 5.2, 1.5, 7.0, 1.5);
      add("cone", std("#5eead4", 0.5), 1.0, 10.0, 5.2, 2.0, 2.6, 2.0);
      add("sphere", glow("#ffe27a"), 0, 9.5, 3.0, 0.72, 0.9, 0.2);
      add("sphere", glow("#ffe27a"), -5.8, 6.0, 2.92, 0.55, 0.75, 0.2);
      add("sphere", glow("#ffe27a"), 5.4, 7.4, 1.54, 0.55, 0.75, 0.2);
      break;
    }
    case "ocean": {
      add("cyl", std("#f2e7d5", 0.8), 0, 0.9, 0, 11.2, 1.8, 11.2);
      add("sphere", { color: "#7fe9f2", rough: 0.1, metal: 0.15, emissive: "#4fd8e6", ei: 0.28, transparent: true, opacity: 0.42 } as MatSpec, 0, 2.2, 0, 9.4, 7.4, 9.4);
      add("torus", std("#ff9a6b", 0.5), 0, 1.8, 0, 10.5, 10.5, 1.4, Math.PI / 2, 0, 0);
      add("cyl", std("#ff8a5c", 0.55), -3.4, 4.4, 0, 1.2, 6.2, 1.2);
      add("cyl", std("#ff9ad5", 0.55), -5.2, 5.6, 1.0, 0.8, 4.6, 0.8, 0, 0, 0.35);
      add("sphereLo", glow("#ffe66d"), -3.4, 7.7, 0, 1.1, 1.1, 1.1);
      add("cyl", std("#35d6ff", 0.55), 3.8, 4.8, 1.2, 1.1, 6.8, 1.1);
      add("cyl", std("#b388ff", 0.55), 5.5, 5.8, 1.4, 0.75, 4.4, 0.75, 0, 0, -0.35);
      add("sphereLo", std("#fff0a8", 0.5, 0.1, "#ffe66d", 0.6), 3.8, 8.4, 1.2, 1.0, 1.0, 1.0);
      add("torusThin", std("#ff8a5c", 0.5), 0, 7.4, 0, 5.4, 5.4, 5.4, Math.PI / 2, 0, 0);
      break;
    }
    case "factory": {
      add("box", std("#4a4652", 0.7, 0.25), 0, 8, 0, 5.2, 16, 5.2);
      add("box", std("#5c5664", 0.7, 0.25), 0, 17.2, 0, 6.4, 1.6, 6.4);
      add("box", std("#3e3a45", 0.6, 0.3), 0, 19.1, 0, 4.2, 3.2, 4.2);
      add("cone", std("#b8282f", 0.5), 0, 22.2, 0, 3.4, 4.4, 3.4);
      add("cyl", std("#fff6dc", 0.4), 0, 16.2, 2.66, 2.25, 0.35, 2.25, Math.PI / 2, 0, 0);
      add("torusThin", std("#c9972e", 0.4, 0.5), 0, 16.2, 2.85, 2.3, 2.3, 2.3);
      add("box", std("#2a2530", 0.5), 0, 17.05, 2.92, 0.24, 2.0, 0.12);
      add("box", std("#2a2530", 0.5), 0.75, 16.0, 2.92, 1.6, 0.22, 0.12);
      add("torus", std("#d9a441", 0.35, 0.75), 5.4, 12.5, 1.6, 3.7, 3.7, 1.0);
      add("torus", std("#c3c9d6", 0.35, 0.75), 6.6, 6.5, 1.2, 2.4, 2.4, 0.9);
      add("box", std("#d9a441", 0.35, 0.75), 5.4, 12.5, 1.6, 7.2, 0.46, 0.5, 0, 0, 0.5);
      for (const sx of [-3.2, 3.2]) {
        add("cyl", std("#3a3642", 0.7, 0.2), sx, 16.5, -3.4, 0.8, 11, 0.8);
        add("torus", std("#5a5660", 0.6, 0.3), sx, 22.1, -3.4, 1.0, 1.0, 1.0, Math.PI / 2, 0, 0);
      }
      add("box", std("#5c5664", 0.65, 0.25), -10, 5.2, 1.5, 8, 10.4, 7);
      add("cone", std("#3a3642", 0.6, 0.2), -10, 12.4, 1.5, 5.6, 3.2, 4.8, 0, Math.PI / 4, 0);
      add("box", glow("#ffb020"), -10, 6.6, 5.05, 3.6, 1.1, 0.12);
      break;
    }
    case "space":
    case "starway":
    case "rainbow": {
      const isSpace = theme.id === "space";
      const g1 = isSpace ? "#7cd8ff" : theme.id === "rainbow" ? "#ffe27a" : "#35e6ff";
      const g2 = isSpace ? "#b388ff" : theme.id === "rainbow" ? "#ff5ad1" : "#ff5ad1";
      const g3 = isSpace ? "#ffd23f" : theme.id === "rainbow" ? "#35e6ff" : "#ffd23f";
      add("torus", glow(g1), 0, 15.5, 0, 11.2, 11.2, 11.2);
      add("torusThin", glow(g2), 0, 15.5, 0.2, 8.9, 8.9, 8.9);
      add("torusThin", glow(g3), 0, 15.5, 0.5, 6.6, 6.6, 6.6);
      add("torusThin", std("#c3c9d6", 0.35, 0.7), 0, 15.5, -0.3, 12.4, 12.4, 12.4);
      add("octa", shine(g3, 0.65, 0.3), 0, 15.5, 0.9, 2.4, 3.4, 2.4);
      add("box", std("#2e2680", 0.5, 0.35), -11.2, 4.6, 0, 2.7, 9.2, 2.7);
      add("box", std("#2e2680", 0.5, 0.35), 11.2, 4.6, 0, 2.7, 9.2, 2.7);
      add("box", std("#231c66", 0.5, 0.35), 0, 0.75, 0, 25, 1.5, 5.2);
      add("octa", shine(g1, 0.55, 0.2), -15, 4.0, 3, 1.2, 4.2, 1.2);
      add("octa", shine(g2, 0.55, 0.2), 15, 4.6, -2, 1.3, 4.8, 1.3);
      add("octa", shine(g3, 0.55, 0.2), -8, 2.8, 5, 0.9, 2.8, 0.9);
      if (isSpace) {
        add("torus", std("#c3c9d6", 0.35, 0.7), 6, 27, -4, 6.5, 6.5, 1.0, 1.25, 0.35, 0.2);
        add("sphere", std("#ff9ad5", 0.65, 0.1, "#ff9ad5", 0.28), 6, 27, -4, 3.2, 3.2, 3.2);
      }
      break;
    }
    case "sakura": {
      add("box", std("#c9b8a0", 0.8), 0, 1.3, 0, 9.4, 2.6, 9.4);
      for (let i = 0; i < 4; i++) {
        const s = 7.8 - i * 1.55;
        const y = 3.3 + i * 4.15;
        add("box", std("#b5312c", 0.65), 0, y + 1.2, 0, s, 2.7, s);
        add("cone4", std("#3a3550", 0.55), 0, y + 3.7, 0, s * 1.4, 2.0, s * 1.4, 0, Math.PI / 4, 0);
        add("box", glow("#ffe28a"), 0, y + 0.95, s / 2 + 0.06, s * 0.26, 1.0, 0.1);
        add("box", glow("#ffe28a"), s / 2 + 0.06, y + 0.95, 0, 0.1, 1.0, s * 0.26);
        add("box", glow("#ffe28a"), -s / 2 - 0.06, y + 0.95, 0, 0.1, 1.0, s * 0.26);
      }
      add("cyl", std("#ffd23f", 0.4, 0.35), 0, 21.4, 0, 0.32, 3.4, 0.32);
      add("torusThin", std("#ffd23f", 0.4, 0.4), 0, 21.2, 0, 1.1, 1.1, 1.1, Math.PI / 2, 0, 0);
      for (const sx of [-1, 1]) {
        add("cyl", std("#e2433a", 0.6), sx * 9.5, 4.6, 9, 0.42, 9.2, 0.42);
        add("box", std("#e2433a", 0.6), sx * 9.5, 9.0, 9, 3.8, 0.5, 0.6);
      }
      break;
    }
    default:
      break;
  }
  void r;
}

function buildScenery(tr: TrackRuntime, theme: ThemeDef): THREE.InstancedMesh[] {
  const b = new Builder();
  const pal = palette(theme);
  const L = tr.length;
  const fs = makeFrame();
  const yGround = tr.groundY;
  const tcfg = terrainCfg(theme);
  const waterLevel = yGround - tcfg.lakeBelow;
  const cx = (tr.bounds.minX + tr.bounds.maxX) / 2;
  const cz = (tr.bounds.minZ + tr.bounds.maxZ) / 2;

  const frameAt = (s: number): void => {
    sampleFrame(tr, s, fs);
  };
  const yAtLat = (latAbs: number): number => {
    const so = tr.shoulderOuter;
    if (latAbs <= so + 3.4) return fs.y + (yGround - fs.y) * 0.42;
    if (latAbs <= so + 8.8) return fs.y + (yGround - fs.y) * (0.42 + (0.58 * (latAbs - so - 3.4)) / 5.4);
    return yGround - 0.05;
  };
  const worldAt = (lat: number): [number, number, number] => [fs.x + fs.rx * lat, 0, fs.z + fs.rz * lat];
  const groundOk = (wx: number, wz: number): number => {
    const lf = lakeFactor(tr, theme, wx, wz);
    if (lf && lf.q < 1.04) return NaN;
    const h = terrainHeightAt(tr, theme, wx, wz);
    if (h < waterLevel + 0.15) return NaN;
    return h;
  };

  /* ---------------- 核心地标（赛道环内） ---------------- */
  const lmK = LANDMARK_K[theme.id] ?? 1.5;
  const lmY = terrainHeightAt(tr, theme, cx, cz) + (LANDMARK_LIFT[theme.id] ?? 0);
  addLandmark(b, theme, pal, cx, lmY, cz, 0.35 + (theme.id.length % 7) * 0.37, lmK, 0.5);

  /* ---------------- 近景道具（含成簇植被） ---------------- */
  const nearAllowed = theme.props.filter((p) => !FAR_ONLY.has(p) && !FLOAT_KINDS.has(p) && p !== "gate" && p !== "rainbowArch");
  const nearPool = nearAllowed.length ? nearAllowed : (["tree", "rock"] as PropKind[]);
  const bigKinds = new Set<PropKind>(["windmill", "hut", "starPillar", "gears", "lighthouse"]);
  const nearCount = 50;
  for (let side = -1; side <= 1; side += 2) {
    for (let j = 0; j < nearCount; j++) {
      const h0 = hash(j, side + 5, 17);
      if (h0 < 0.08) continue;
      const frac = (j + (side > 0 ? 0.25 : 0.75) + hash(j, side + 10, 3) * 0.5) / nearCount;
      if (Math.min(frac, 1 - frac) < 0.03) continue;
      frameAt((frac % 1) * L);
      const h1 = hash(j, side + 20, 31);
      const h2 = hash(j, side + 30, 37);
      const kind = nearPool[Math.floor(h1 * nearPool.length) % nearPool.length];
      const latAbs = tr.shoulderOuter + 2.6 + h2 * 5.8;
      const [wx, , wz] = worldAt(side * latAbs);
      const baseY = yAtLat(latAbs) - 0.14;
      const k = (bigKinds.has(kind) ? 0.7 + h1 * 0.3 : 0.78 + h1 * 0.62) * (kind === "flower" ? 1.35 : 1);
      const yaw = h2 * Math.PI * 2 + Math.atan2(fs.tx, fs.tz);
      buildProp(kind, propAdd(b, wx, baseY, wz, yaw, k), pal, theme, hash(j, side + 40, 7));
    }
    // 成簇灌木 / 花丛
    const clusterKinds = nearPool.filter((p) => !bigKinds.has(p));
    for (let c = 0; c < 18; c++) {
      const hc = hash(c, side + 71, 53);
      if (hc < 0.14 || clusterKinds.length === 0) continue;
      const frac = (c + 0.5 + hash(c, side + 73, 59) * 0.7) / 18;
      if (Math.min(frac, 1 - frac) < 0.035) continue;
      frameAt((frac % 1) * L);
      const cSide = hash(c, side + 75, 61) > 0.18 ? side : -side;
      const kind = clusterKinds[Math.floor(hash(c, side + 77, 67) * clusterKinds.length) % clusterKinds.length];
      const count = 2 + Math.floor(hash(c, side + 79, 71) * 2.4);
      for (let m = 0; m < count; m++) {
        const latAbs = tr.shoulderOuter + 2.2 + hash(c * 7 + m, side + 81, 73) * 7.5;
        const [wx, , wz] = worldAt(cSide * latAbs);
        // 沿赛道方向错开
        const along = (m - (count - 1) / 2) * 2.6 + (hash(c * 3 + m, 5, 79) - 0.5) * 1.4;
        const tx = fs.tx;
        const tz = fs.tz;
        const gx = wx + tx * along;
        const gz = wz + tz * along;
        const baseY = yAtLat(latAbs) - 0.14;
        const k = 0.6 + hash(c + m, side + 83, 83) * 0.55;
        buildProp(kind, propAdd(b, gx, baseY, gz, hash(c + m, 7, 89) * 6.28, k), pal, theme, hash(c + m, 11, 97));
      }
    }
  }

  /* ---------------- 路肩草丛 / 碎石 / 花丛 ---------------- */
  const tuftCols: Record<string, [string, string]> = {
    meadow: ["#63cf52", "#a6e87a"], flower: [pal.foliage2, "#ffd23f"], sakura: ["#6fc46a", "#ffb3d1"], beach: ["#4fc47a", "#a8e08a"],
    candy: ["#ff9ed4", "#ffe27a"], ice: ["#e8f8ff", "#bfe9ff"], desert: ["#c9a55a", "#e8c070"], volcano: ["#5a3a2a", "#ff9a3c"],
    neon: ["#3a3366", "#35e6ff"], sky: ["#cfe9ff", "#ffffff"], ocean: ["#3cc4b0", "#b6f7ea"], factory: ["#5a5660", "#ffb020"],
    space: ["#4a3f96", "#7cd8ff"], starway: ["#463aa8", "#ff5ad1"], aurora: ["#2d9c94", "#5ef0c9"], rainbow: ["#4a3ab0", "#ffd23f"],
  };
  const [tuftA, tuftB] = tuftCols[theme.id] ?? ["#63cf52", "#a6e87a"];
  const matTuftA: MatSpec = { ...std(tuftA, 0.9, 0, tuftA, 0.08), noShadow: true };
  const matTuftB: MatSpec = { ...std(tuftB, 0.85, 0, tuftB, 0.1), noShadow: true };
  const tuftCount = 120;
  for (let side = -1; side <= 1; side += 2) {
    for (let j = 0; j < tuftCount; j++) {
      if (hash(j, side + 121, 211) < 0.2) continue;
      const frac = (j + hash(j, side + 123, 223) * 0.8) / tuftCount;
      if (Math.min(frac, 1 - frac) < 0.022) continue;
      frameAt((frac % 1) * L);
      const latAbs = tr.maxLat + 0.45 + hash(j, side + 125, 227) * 4.2;
      const [wx, , wz] = worldAt(side * latAbs);
      const baseY = yAtLat(latAbs) - 0.05;
      const k = 0.55 + hash(j, side + 127, 229) * 0.8;
      const blades = 2 + Math.floor(hash(j, side + 129, 233) * 2.5);
      for (let m = 0; m < blades; m++) {
        const ox = (hash(j * 5 + m, side + 131, 239) - 0.5) * 0.9 * k;
        const oz = (hash(j * 5 + m, side + 133, 241) - 0.5) * 0.9 * k;
        b.add("cone", m % 2 === 0 ? matTuftA : matTuftB, [wx + fs.tx * ox + fs.rx * oz, baseY + 0.34 * k, wz + fs.tz * ox + fs.rz * oz], [0.16 * k, (0.55 + hash(j + m, 3, 251) * 0.55) * k, 0.16 * k], [hash(j + m, 5, 257) * 0.3, m * 1.7, (hash(j + m, 7, 263) - 0.5) * 0.5]);
      }
    }
  }

  /* ---------------- 远景道具（贴合地形） ---------------- */
  const farPool = theme.props.filter((p) => !TINY.has(p) && p !== "rainbowArch" && p !== "gate");
  const farCount = 54;
  let placedFar = 0;
  for (let j = 0; j < farCount * 2 && placedFar < farCount; j++) {
    const h0 = hash(j, 51, 101);
    if (h0 < 0.08) continue;
    const frac = hash(j, 52, 103);
    if (Math.min(frac, 1 - frac) < 0.02) continue;
    frameAt(frac * L);
    const side = hash(j, 53, 107) > 0.5 ? 1 : -1;
    const h1 = hash(j, 54, 109);
    const h2 = hash(j, 55, 113);
    const kind = farPool.length ? farPool[Math.floor(h1 * farPool.length) % farPool.length] : "tree";
    const yaw = hash(j, 56, 127) * Math.PI * 2;
    if (FLOAT_KINDS.has(kind)) {
      placedFar++;
      if (kind === "planet") {
        const latAbs = 95 + h2 * 130;
        const [wx, , wz] = worldAt(side * latAbs);
        const r = 4.2 + h1 * 7.5;
        const pc = ["#ff9ad5", "#7ff0ff", "#b388ff", "#ffb36b"][j % 4];
        const py = yGround + 46 + h2 * 80;
        b.add("sphere", std(pc, 0.65, 0.1, pc, 0.24), [wx, py, wz], [r, r, r]);
        b.add("torusThin", std(pal.glowA, 0.35, 0.4, pal.glowA, 0.5), [wx, py, wz], [r * 1.75, r * 1.75, r * 1.75], [1.2, 0.3 + j, 0.2]);
      } else if (kind === "cloud") {
        const latAbs = 16 + h2 * 44;
        const [wx, , wz] = worldAt(side * latAbs);
        buildProp("cloud", propAdd(b, wx, fs.y + 13 + h1 * 28, wz, yaw, 0.8 + h2 * 1.4), pal, theme, h1);
      } else if (kind === "island") {
        const latAbs = 21 + h2 * 42;
        const [wx, , wz] = worldAt(side * latAbs);
        buildProp("island", propAdd(b, wx, Math.max(terrainHeightAt(tr, theme, wx, wz), yGround) + 9 + h1 * 24, wz, yaw, 0.9 + h2 * 1.0), pal, theme, h1);
      } else if (kind === "asteroid") {
        const latAbs = 14 + h2 * 22;
        const [wx, , wz] = worldAt(side * latAbs);
        buildProp("asteroid", propAdd(b, wx, fs.y + 4 + h1 * 12, wz, yaw + j, 0.6 + h2 * 0.8), pal, theme, h1);
      } else if (kind === "satellite") {
        const latAbs = 24 + h2 * 30;
        const [wx, , wz] = worldAt(side * latAbs);
        buildProp("satellite", propAdd(b, wx, fs.y + 10 + h1 * 16, wz, yaw + j * 0.7, 0.9 + h2 * 0.9), pal, theme, h1);
      }
      continue;
    }
    const latAbs = 26 + h2 * 44;
    const [wx, , wz] = worldAt(side * latAbs);
    const gy = groundOk(wx, wz);
    if (Number.isNaN(gy)) continue;
    placedFar++;
    let k = 0.95 + h1 * 0.7;
    if (kind === "building") k = 0.8 + h1 * 1.0;
    else if (kind === "volcano") k = 0.8 + h1 * 0.8;
    else if (kind === "pyramid") k = 0.85 + h1 * 0.95;
    else if (kind === "lighthouse") k = 0.9 + h1 * 0.4;
    else if (kind === "tree" || kind === "pine" || kind === "palm") k = 1.1 + h1 * 0.9;
    buildProp(kind, propAdd(b, wx, gy - 0.2, wz, yaw, k), pal, theme, hash(j, 57, 131));
  }

  /* ---------------- 热气球 ---------------- */
  const bsets = BALLOON_SETS[theme.id] ?? BALLOON_SETS.meadow;
  for (let i = 0; i < 5; i++) {
    const frac = 0.08 + (i + 0.5) * 0.17;
    const side = i % 2 === 0 ? 1 : -1;
    frameAt(frac * L);
    const latAbs = 36 + hash(i, 91, 301) * 46;
    const [wx, , wz] = worldAt(side * latAbs);
    const gy = Math.max(terrainHeightAt(tr, theme, wx, wz), yGround);
    const cs = bsets[i % bsets.length];
    addBalloon(b, wx, gy + 18 + hash(i, 93, 307) * 16, wz, 0.85 + hash(i, 95, 311) * 0.35, cs[0], cs[1], cs[2], hash(i, 97, 313) * 6.28);
  }

  /* ---------------- 横跨赛道的彩虹拱 / 星环拱 ---------------- */
  if (theme.props.includes("rainbowArch")) {
    const archCols = ["#ff5a5a", "#ff9f43", "#ffe45c", "#5ed44a", "#35c8ff", "#8b5cf6", "#ff6fd0"];
    const arches = 8;
    for (let i = 0; i < arches; i++) {
      const frac = (i + 0.5) / arches;
      frameAt(frac * L);
      const yaw = Math.atan2(fs.tx, fs.tz);
      b.add("torusArch", glow("#ffffff"), [fs.x, fs.y - 0.25, fs.z], [tr.maxLat + 1.15, tr.maxLat + 1.15, tr.maxLat + 1.15], [0, yaw, 0], archCols[i % archCols.length]);
      b.add("torusArch", glow("#ffffff"), [fs.x, fs.y - 0.25, fs.z], [tr.maxLat + 0.35, tr.maxLat + 0.35, tr.maxLat + 0.35], [0, yaw, 0], archCols[(i + 3) % archCols.length]);
    }
  }

  return b.build();
}

export function Scenery({ tr, theme }: { tr: TrackRuntime; theme: ThemeDef }) {
  const meshes = useMemo(() => buildScenery(tr, theme), [tr, theme]);
  useEffect(() => () => meshes.forEach((m) => m.dispose()), [meshes]);
  return (
    <group>
      {meshes.map((m, i) => (
        <primitive key={i} object={m} />
      ))}
    </group>
  );
}

export default Scenery;
