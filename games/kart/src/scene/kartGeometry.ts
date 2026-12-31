/** 程序化卡丁车 + 驾驶员（8 种动物）+ 滑翔翼：把静态部件按顶点色合并为单个几何体，降低 draw call。 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { CharacterDef } from "../game/types";

export interface KartGeos {
  chassis: THREE.BufferGeometry;
  wheel: THREE.BufferGeometry;
  glider: THREE.BufferGeometry;
}

interface Part {
  geo: THREE.BufferGeometry;
  color: string;
}

const BOX = new THREE.BoxGeometry(1, 1, 1);
const SPH = new THREE.SphereGeometry(1, 14, 10);
const CONE = new THREE.ConeGeometry(1, 1, 16);
const CYL = new THREE.CylinderGeometry(1, 1, 1, 16);
const CYL6 = new THREE.CylinderGeometry(1, 1, 1, 6);
const TORUS = new THREE.TorusGeometry(1, 0.2, 8, 22);

const _v = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _up = new THREE.Vector3(0, 1, 0);

function mat4(pos: [number, number, number], scale: number | [number, number, number], rot: [number, number, number] = [0, 0, 0]): THREE.Matrix4 {
  _e.set(rot[0], rot[1], rot[2], "XYZ");
  _q.setFromEuler(_e);
  const sc: [number, number, number] = typeof scale === "number" ? [scale, scale, scale] : scale;
  return new THREE.Matrix4().compose(new THREE.Vector3(pos[0], pos[1], pos[2]), _q, new THREE.Vector3(sc[0], sc[1], sc[2]));
}

function addPart(parts: Part[], geo: THREE.BufferGeometry, color: string, pos: [number, number, number], scale: number | [number, number, number], rot?: [number, number, number]): void {
  const g = geo.clone();
  g.applyMatrix4(mat4(pos, scale, rot));
  parts.push({ geo: g, color });
}

/** 在两点之间放一段圆柱（四肢、支架） */
function addLimb(parts: Part[], color: string, a: [number, number, number], b: [number, number, number], r: number): void {
  const va = new THREE.Vector3(a[0], a[1], a[2]);
  const vb = new THREE.Vector3(b[0], b[1], b[2]);
  const dir = new THREE.Vector3().subVectors(vb, va);
  const len = dir.length();
  if (len < 1e-4) return;
  dir.normalize();
  _q.setFromUnitVectors(_up, dir);
  const mid = new THREE.Vector3().addVectors(va, vb).multiplyScalar(0.5);
  const m = new THREE.Matrix4().compose(mid, _q.clone(), new THREE.Vector3(r, len, r));
  const g = CYL.clone();
  g.applyMatrix4(m);
  parts.push({ geo: g, color });
}

function addSphere(parts: Part[], color: string, pos: [number, number, number], scale: number | [number, number, number], rot?: [number, number, number]): void {
  addPart(parts, SPH, color, pos, scale, rot);
}
function addBox(parts: Part[], color: string, pos: [number, number, number], scale: [number, number, number], rot?: [number, number, number]): void {
  addPart(parts, BOX, color, pos, scale, rot);
}
function addCone(parts: Part[], color: string, pos: [number, number, number], scale: [number, number, number], rot?: [number, number, number]): void {
  addPart(parts, CONE, color, pos, scale, rot);
}

function merge(parts: Part[]): THREE.BufferGeometry {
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
    g.deleteAttribute("uv");
    if (g.attributes.uv1) g.deleteAttribute("uv1");
    p.geo.dispose();
    return g;
  });
  const merged = mergeGeometries(list, false);
  list.forEach((g) => g.dispose());
  if (!merged) throw new Error("kart geometry merge failed");
  merged.computeBoundingSphere();
  return merged;
}

function buildDriver(parts: Part[], c: CharacterDef): void {
  const outfit = c.body;
  const fur = c.fur;
  const trim = c.trim;
  const accent = c.accent;

  // 身体与手臂（坐姿）
  addSphere(parts, outfit, [0, 1.04, -0.32], [0.44, 0.52, 0.4]);
  addSphere(parts, trim, [0, 1.0, -0.14], [0.3, 0.36, 0.22]);
  addLimb(parts, outfit, [-0.36, 1.2, -0.2], [-0.22, 1.12, 0.16], 0.12);
  addLimb(parts, outfit, [0.36, 1.2, -0.2], [0.22, 1.12, 0.16], 0.12);
  addSphere(parts, fur, [-0.21, 1.13, 0.18], 0.13);
  addSphere(parts, fur, [0.21, 1.13, 0.18], 0.13);

  const hy = 1.56;
  const hz = -0.16;
  switch (c.animal) {
    case "fox": {
      addSphere(parts, fur, [0, hy, hz], [0.4, 0.36, 0.38]);
      addSphere(parts, "#fff6ea", [0, hy - 0.1, hz + 0.24], [0.26, 0.2, 0.24]);
      addSphere(parts, "#2b1b16", [0, hy - 0.06, hz + 0.45], [0.08, 0.07, 0.07]);
      addCone(parts, fur, [-0.25, hy + 0.34, hz - 0.02], [0.17, 0.36, 0.14], [0, 0, 0.28]);
      addCone(parts, fur, [0.25, hy + 0.34, hz - 0.02], [0.17, 0.36, 0.14], [0, 0, -0.28]);
      addCone(parts, "#2b1b16", [-0.28, hy + 0.46, hz], [0.08, 0.16, 0.07], [0, 0, 0.28]);
      addCone(parts, "#2b1b16", [0.28, hy + 0.46, hz], [0.08, 0.16, 0.07], [0, 0, -0.28]);
      addSphere(parts, "#1d1410", [-0.15, hy + 0.05, hz + 0.34], [0.045, 0.06, 0.04]);
      addSphere(parts, "#1d1410", [0.15, hy + 0.05, hz + 0.34], [0.045, 0.06, 0.04]);
      addSphere(parts, "#ff8a7a", [-0.26, hy - 0.08, hz + 0.24], [0.07, 0.04, 0.04]);
      addSphere(parts, "#ff8a7a", [0.26, hy - 0.08, hz + 0.24], [0.07, 0.04, 0.04]);
      // 蓬松尾巴从座椅后翘起
      addSphere(parts, fur, [0.42, 1.32, -0.62], [0.22, 0.2, 0.46], [0.7, 0, -0.5]);
      addSphere(parts, "#fff6ea", [0.52, 1.48, -0.82], [0.16, 0.15, 0.22], [0.7, 0, -0.5]);
      break;
    }
    case "panda": {
      addSphere(parts, fur, [0, hy, hz], [0.42, 0.38, 0.39]);
      addSphere(parts, "#1f2430", [-0.28, hy + 0.32, hz - 0.02], [0.14, 0.14, 0.12]);
      addSphere(parts, "#1f2430", [0.28, hy + 0.32, hz - 0.02], [0.14, 0.14, 0.12]);
      addSphere(parts, "#1f2430", [-0.15, hy + 0.03, hz + 0.32], [0.135, 0.155, 0.08], [0, 0, 0.4]);
      addSphere(parts, "#1f2430", [0.15, hy + 0.03, hz + 0.32], [0.135, 0.155, 0.08], [0, 0, -0.4]);
      addSphere(parts, "#ffffff", [-0.14, hy + 0.04, hz + 0.37], [0.05, 0.055, 0.04]);
      addSphere(parts, "#ffffff", [0.14, hy + 0.04, hz + 0.37], [0.05, 0.055, 0.04]);
      addSphere(parts, "#1b1b22", [-0.13, hy + 0.04, hz + 0.4], 0.035);
      addSphere(parts, "#1b1b22", [0.13, hy + 0.04, hz + 0.4], 0.035);
      addSphere(parts, "#1f2430", [0, hy - 0.07, hz + 0.4], [0.09, 0.065, 0.06]);
      break;
    }
    case "penguin": {
      addSphere(parts, fur, [0, hy, hz], [0.38, 0.37, 0.36]);
      addSphere(parts, "#ffffff", [0, hy - 0.06, hz + 0.22], [0.27, 0.24, 0.2]);
      addCone(parts, accent, [0, hy - 0.05, hz + 0.44], [0.11, 0.26, 0.1], [Math.PI / 2, 0, 0]);
      addSphere(parts, "#ffffff", [-0.15, hy + 0.08, hz + 0.31], [0.085, 0.095, 0.05]);
      addSphere(parts, "#ffffff", [0.15, hy + 0.08, hz + 0.31], [0.085, 0.095, 0.05]);
      addSphere(parts, "#141a2e", [-0.14, hy + 0.08, hz + 0.36], 0.042);
      addSphere(parts, "#141a2e", [0.14, hy + 0.08, hz + 0.36], 0.042);
      addSphere(parts, "#ff8a7a", [-0.25, hy - 0.08, hz + 0.25], [0.06, 0.04, 0.04]);
      addSphere(parts, "#ff8a7a", [0.25, hy - 0.08, hz + 0.25], [0.06, 0.04, 0.04]);
      addSphere(parts, fur, [-0.33, 1.12, -0.3], [0.12, 0.26, 0.2], [0, 0, 0.5]);
      addSphere(parts, fur, [0.33, 1.12, -0.3], [0.12, 0.26, 0.2], [0, 0, -0.5]);
      addCone(parts, accent, [0, 1.54, 0.26], [0.1, 0.18, 0.08], [Math.PI / 2, 0, 0]);
      break;
    }
    case "frog": {
      addSphere(parts, fur, [0, hy - 0.04, hz], [0.43, 0.33, 0.37]);
      addSphere(parts, "#e8ffb0", [0, hy - 0.13, hz + 0.16], [0.32, 0.2, 0.25]);
      for (const sx of [-1, 1]) {
        addSphere(parts, fur, [sx * 0.22, hy + 0.28, hz + 0.04], [0.16, 0.18, 0.15]);
        addSphere(parts, "#ffffff", [sx * 0.22, hy + 0.3, hz + 0.17], [0.11, 0.12, 0.06]);
        addSphere(parts, "#16210f", [sx * 0.22, hy + 0.3, hz + 0.22], 0.06);
        addSphere(parts, "#ff9bb0", [sx * 0.32, hy - 0.08, hz + 0.22], [0.06, 0.04, 0.04]);
      }
      addBox(parts, "#2f5e1e", [0, hy - 0.08, hz + 0.36], [0.2, 0.025, 0.03]);
      break;
    }
    case "unicorn": {
      addSphere(parts, fur, [0, hy, hz], [0.39, 0.37, 0.37]);
      addCone(parts, accent, [0, hy + 0.31, hz + 0.28], [0.09, 0.46, 0.09], [1.0, 0, 0]);
      addSphere(parts, "#ff7fb8", [0, hy + 0.36, hz - 0.16], [0.15, 0.17, 0.22]);
      addSphere(parts, "#ffd23f", [0, hy + 0.34, hz - 0.36], [0.14, 0.15, 0.2]);
      addSphere(parts, "#8b5cf6", [0, hy + 0.24, hz - 0.52], [0.13, 0.14, 0.18]);
      addCone(parts, fur, [-0.26, hy + 0.3, hz - 0.06], [0.12, 0.28, 0.1], [0, 0, 0.3]);
      addCone(parts, fur, [0.26, hy + 0.3, hz - 0.06], [0.12, 0.28, 0.1], [0, 0, -0.3]);
      addSphere(parts, "#3a2a4a", [-0.15, hy + 0.05, hz + 0.34], [0.05, 0.075, 0.04]);
      addSphere(parts, "#3a2a4a", [0.15, hy + 0.05, hz + 0.34], [0.05, 0.075, 0.04]);
      addSphere(parts, "#ffb0cf", [-0.25, hy - 0.07, hz + 0.25], [0.07, 0.04, 0.04]);
      addSphere(parts, "#ffb0cf", [0.25, hy - 0.07, hz + 0.25], [0.07, 0.04, 0.04]);
      break;
    }
    case "dino": {
      addSphere(parts, fur, [0, hy - 0.02, hz], [0.4, 0.35, 0.4]);
      addSphere(parts, fur, [0, hy - 0.08, hz + 0.24], [0.28, 0.22, 0.24]);
      addSphere(parts, "#fff3c4", [0, hy - 0.16, hz + 0.2], [0.22, 0.14, 0.2]);
      addSphere(parts, "#1f3a36", [-0.15, hy + 0.08, hz + 0.33], [0.05, 0.07, 0.04]);
      addSphere(parts, "#1f3a36", [0.15, hy + 0.08, hz + 0.33], [0.05, 0.07, 0.04]);
      addSphere(parts, "#1f3a36", [-0.07, hy - 0.02, hz + 0.47], 0.035);
      addSphere(parts, "#1f3a36", [0.07, hy - 0.02, hz + 0.47], 0.035);
      for (let i = 0; i < 3; i++) addCone(parts, accent, [0, hy + 0.34 - i * 0.02, hz - 0.2 - i * 0.2], [0.1, 0.22, 0.12], [-0.35, 0, 0]);
      addCone(parts, accent, [0, hy + 0.3, hz + 0.02], [0.09, 0.2, 0.11], [0.15, 0, 0]);
      break;
    }
    case "cat": {
      addSphere(parts, fur, [0, hy, hz], [0.4, 0.35, 0.37]);
      addSphere(parts, accent, [-0.16, hy + 0.2, hz + 0.04], [0.19, 0.16, 0.2]);
      addSphere(parts, accent, [0.22, hy - 0.02, hz - 0.12], [0.14, 0.14, 0.16]);
      addCone(parts, fur, [-0.25, hy + 0.32, hz], [0.16, 0.32, 0.13], [0, 0, 0.26]);
      addCone(parts, fur, [0.25, hy + 0.32, hz], [0.16, 0.32, 0.13], [0, 0, -0.26]);
      addCone(parts, "#ffb3c0", [-0.25, hy + 0.3, hz + 0.06], [0.08, 0.2, 0.06], [0, 0, 0.26]);
      addCone(parts, "#ffb3c0", [0.25, hy + 0.3, hz + 0.06], [0.08, 0.2, 0.06], [0, 0, -0.26]);
      addSphere(parts, "#5a3a1a", [-0.15, hy + 0.05, hz + 0.32], [0.06, 0.075, 0.04]);
      addSphere(parts, "#5a3a1a", [0.15, hy + 0.05, hz + 0.32], [0.06, 0.075, 0.04]);
      addSphere(parts, "#ff7a8a", [0, hy - 0.05, hz + 0.4], [0.055, 0.045, 0.04]);
      for (const sx of [-1, 1]) {
        addBox(parts, "#ffffff", [sx * 0.28, hy - 0.08, hz + 0.34], [0.22, 0.018, 0.018], [0, sx * 0.35, 0]);
        addBox(parts, "#ffffff", [sx * 0.28, hy - 0.13, hz + 0.32], [0.2, 0.018, 0.018], [0, sx * 0.3, -sx * 0.12]);
      }
      break;
    }
    case "robot": {
      addBox(parts, c.fur, [0, hy, hz], [0.64, 0.52, 0.56], [0, 0, 0]);
      addBox(parts, "#1a1f3a", [0, hy + 0.04, hz + 0.29], [0.5, 0.2, 0.08]);
      addBox(parts, accent, [0, hy + 0.04, hz + 0.33], [0.4, 0.08, 0.04]);
      addBox(parts, accent, [-0.14, hy + 0.04, hz + 0.35], [0.09, 0.12, 0.03]);
      addBox(parts, accent, [0.14, hy + 0.04, hz + 0.35], [0.09, 0.12, 0.03]);
      addBox(parts, c.body, [0, hy - 0.14, hz + 0.3], [0.34, 0.08, 0.05]);
      addPart(parts, CYL, palMetal(c), [0, hy + 0.38, hz], [0.035, 0.3, 0.035]);
      addSphere(parts, accent, [0, hy + 0.55, hz], 0.075);
      addPart(parts, CYL6, palMetal(c), [-0.34, hy, hz], [0.1, 0.1, 0.1], [0, 0, Math.PI / 2]);
      addPart(parts, CYL6, palMetal(c), [0.34, hy, hz], [0.1, 0.1, 0.1], [0, 0, Math.PI / 2]);
      addBox(parts, accent, [0, 1.32, -0.44], [0.3, 0.2, 0.18]);
      addSphere(parts, accent, [0, 1.32, -0.54], 0.08);
      break;
    }
    default:
      addSphere(parts, fur, [0, hy, hz], 0.38);
  }
}

function palMetal(c: CharacterDef): string {
  return c.id === "robot" ? "#cbd5e1" : c.accent;
}

function buildChassis(c: CharacterDef): THREE.BufferGeometry {
  const parts: Part[] = [];
  const body = c.body;
  const trim = c.trim;
  const accent = c.accent;
  const dark = "#252a38";
  const tire = "#1b1e27";
  const metal = "#c3cad8";

  // 底盘与前后保险杠
  addBox(parts, dark, [0, 0.36, 0.02], [1.16, 0.2, 2.3]);
  addBox(parts, trim, [0, 0.42, 1.16], [1.34, 0.2, 0.24]);
  addBox(parts, dark, [0, 0.44, -1.12], [1.3, 0.22, 0.22]);
  addBox(parts, accent, [0, 0.56, 1.29], [0.86, 0.1, 0.08]);
  // 车头与引擎盖
  addBox(parts, body, [0, 0.62, 0.62], [0.72, 0.3, 1.02]);
  addBox(parts, body, [0, 0.56, 1.02], [0.52, 0.26, 0.5], [0.1, 0, 0]);
  addBox(parts, trim, [0, 0.79, 0.58], [0.46, 0.07, 0.72]);
  addBox(parts, accent, [0, 0.84, 0.46], [0.3, 0.04, 0.32]);
  // 圆头灯
  addSphere(parts, "#fff6c4", [-0.27, 0.62, 1.2], [0.1, 0.09, 0.07]);
  addSphere(parts, "#fff6c4", [0.27, 0.62, 1.2], [0.1, 0.09, 0.07]);
  // 侧箱与侧裙
  addBox(parts, body, [-0.64, 0.56, 0.0], [0.26, 0.32, 1.28]);
  addBox(parts, body, [0.64, 0.56, 0.0], [0.26, 0.32, 1.28]);
  addBox(parts, accent, [-0.78, 0.48, 0.0], [0.06, 0.14, 1.05]);
  addBox(parts, accent, [0.78, 0.48, 0.0], [0.06, 0.14, 1.05]);
  // 座舱与座椅
  addBox(parts, dark, [0, 0.58, -0.3], [0.86, 0.26, 0.92]);
  addBox(parts, "#2d3345", [0, 0.92, -0.5], [0.72, 0.72, 0.18], [-0.16, 0, 0]);
  addBox(parts, trim, [0, 1.28, -0.56], [0.74, 0.12, 0.2], [-0.16, 0, 0]);
  // 方向盘
  addPart(parts, TORUS, accent, [0, 1.13, 0.18], [0.23, 0.23, 0.23], [-0.85, 0, 0]);
  addSphere(parts, dark, [0, 1.13, 0.18], 0.07);
  // 后引擎与排气管
  addBox(parts, body, [0, 0.66, -0.82], [0.92, 0.44, 0.62]);
  addBox(parts, dark, [0, 0.9, -0.84], [0.64, 0.16, 0.5]);
  addPart(parts, CYL, metal, [-0.3, 0.58, -1.12], [0.085, 0.42, 0.085], [Math.PI / 2, 0, 0]);
  addPart(parts, CYL, metal, [0.3, 0.58, -1.12], [0.085, 0.42, 0.085], [Math.PI / 2, 0, 0]);
  // 尾翼
  addBox(parts, dark, [-0.5, 1.06, -1.0], [0.08, 0.36, 0.14]);
  addBox(parts, dark, [0.5, 1.06, -1.0], [0.08, 0.36, 0.14]);
  addBox(parts, accent, [0, 1.26, -1.04], [1.44, 0.09, 0.44]);
  addBox(parts, trim, [-0.7, 1.37, -1.08], [0.08, 0.24, 0.5]);
  addBox(parts, trim, [0.7, 1.37, -1.08], [0.08, 0.24, 0.5]);
  // 号码圆牌
  addPart(parts, CYL, trim, [0, 0.67, 1.125], [0.15, 0.035, 0.15], [Math.PI / 2, 0, 0]);
  addPart(parts, CYL, body, [0, 0.72, 1.13], [0.085, 0.035, 0.085], [Math.PI / 2, 0, 0]);

  buildDriver(parts, c);
  // 轮胎也属于独立网格，这里不放
  void tire;
  return merge(parts);
}

function buildWheel(c: CharacterDef): THREE.BufferGeometry {
  const parts: Part[] = [];
  const tire = "#1b1e27";
  const rim = c.trim;
  const hub = c.accent;
  // 圆柱轴沿 X（轮胎）
  addPart(parts, CYL, tire, [0, 0, 0], [0.36, 0.34, 0.36], [0, 0, Math.PI / 2]);
  // 六边形轮毂（转动清晰可见）
  addPart(parts, CYL6, rim, [-0.015, 0, 0], [0.21, 0.36, 0.21], [0, 0, Math.PI / 2]);
  addPart(parts, CYL6, hub, [-0.02, 0, 0], [0.1, 0.38, 0.1], [0, 0, Math.PI / 2]);
  return merge(parts);
}

function buildGlider(c: CharacterDef): THREE.BufferGeometry {
  const parts: Part[] = [];
  const body = c.body;
  const trim = c.trim;
  const accent = c.accent;
  // 伞翼（扁椭球切成机翼感）+ 条纹
  addPart(parts, SPH, body, [0, 2.52, -0.1], [1.45, 0.24, 1.15]);
  addPart(parts, SPH, trim, [0, 2.6, -0.1], [0.55, 0.2, 1.0]);
  addPart(parts, SPH, accent, [-1.25, 2.48, -0.1], [0.32, 0.14, 0.92]);
  addPart(parts, SPH, accent, [1.25, 2.48, -0.1], [0.32, 0.14, 0.92]);
  // 支架
  addLimb(parts, "#3a3f52", [-0.52, 1.26, -0.5], [-0.36, 2.42, -0.2], 0.04);
  addLimb(parts, "#3a3f52", [0.52, 1.26, -0.5], [0.36, 2.42, -0.2], 0.04);
  addLimb(parts, "#3a3f52", [0, 1.3, -0.62], [0, 2.4, -0.42], 0.045);
  return merge(parts);
}

const cache = new Map<string, KartGeos>();

export function getKartGeos(c: CharacterDef): KartGeos {
  let g = cache.get(c.id);
  if (!g) {
    g = { chassis: buildChassis(c), wheel: buildWheel(c), glider: buildGlider(c) };
    cache.set(c.id, g);
  }
  return g;
}

/** 共享的顶点色材质（每辆车复用同一材质，仅几何体不同） */
export const KART_BODY_MATERIAL = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.46,
  metalness: 0.18,
});

export const WHEEL_MATERIAL = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.7,
  metalness: 0.1,
});

export function disposeKartGeos(): void {
  for (const g of cache.values()) {
    g.chassis.dispose();
    g.wheel.dispose();
    g.glider.dispose();
  }
  cache.clear();
}

export { _v as _tmpVec };
