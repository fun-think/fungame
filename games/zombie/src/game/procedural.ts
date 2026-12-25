import * as THREE from "three";

/**
 * 原创程序化模型：太阳、割草机、路障、水桶、子弹与 6 种炮塔。
 * 全部用 Three.js 基础几何体拼装，不依赖任何外部模型文件。
 * 约定：炮塔与子弹的炮口/前进方向朝 +X，模型底部落在 y = 0。
 */

type V3 = [number, number, number];

const materialCache = new Map<string, THREE.MeshStandardMaterial>();

function mat(color: string, rough = 0.72, metal = 0): THREE.MeshStandardMaterial {
  const key = `${color}|${rough}|${metal}`;
  let material = materialCache.get(key);
  if (!material) {
    material = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
    materialCache.set(key, material);
  }
  return material;
}

/** 自发光材质，关闭色调映射让光球/晶体保持鲜亮 */
function glow(color: string, intensity = 1.5): THREE.MeshStandardMaterial {
  const key = `glow|${color}|${intensity}`;
  let material = materialCache.get(key);
  if (!material) {
    material = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: intensity,
      roughness: 0.35,
      toneMapped: false,
    });
    materialCache.set(key, material);
  }
  return material;
}

function part(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  material: THREE.Material,
  pos: V3 = [0, 0, 0],
  rot: V3 = [0, 0, 0],
  scale: V3 = [1, 1, 1]
) {
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(...pos);
  mesh.rotation.set(...rot);
  mesh.scale.set(...scale);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function group(parent: THREE.Object3D, pos: V3 = [0, 0, 0], rot: V3 = [0, 0, 0]) {
  const g = new THREE.Group();
  g.position.set(...pos);
  g.rotation.set(...rot);
  parent.add(g);
  return g;
}

const cyl = (rt: number, rb: number, h: number, seg = 16) => new THREE.CylinderGeometry(rt, rb, h, seg);
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const sph = (r: number, w = 18, h = 14) => new THREE.SphereGeometry(r, w, h);
const HORIZONTAL: V3 = [0, 0, -Math.PI / 2];

/** 太阳：发光球体 + 一圈短光芒 */
export function createSunModel() {
  const root = new THREE.Group();
  part(root, sph(0.36, 24, 18), glow("#ffd23f", 1.35), [0, 0.45, 0]);
  for (let i = 0; i < 8; i += 1) {
    const ray = group(root, [0, 0, 0], [0, (i / 8) * Math.PI * 2, 0]);
    part(ray, new THREE.ConeGeometry(0.075, 0.22, 8), glow("#ffc21a", 1.2), [0.48, 0.45, 0], HORIZONTAL);
  }
  return root;
}

/** 割草机：红色机身 + 四个轮子 + 推杆，车头朝 +X */
export function createMowerModel() {
  const root = new THREE.Group();
  part(root, box(0.92, 0.34, 0.72), mat("#e23b3b", 0.55, 0.15), [0, 0.42, 0]);
  part(root, box(0.5, 0.16, 0.56), mat("#b91c1c", 0.6, 0.15), [0.1, 0.63, 0]);
  part(root, cyl(0.16, 0.16, 0.24, 16), mat("#cbd5e1", 0.35, 0.8), [-0.16, 0.78, 0]);
  part(root, cyl(0.05, 0.05, 0.26, 10), mat("#475569", 0.4, 0.7), [-0.32, 0.86, 0.16]);
  for (const x of [-0.3, 0.32]) {
    for (const z of [-0.42, 0.42]) {
      part(root, cyl(0.17, 0.17, 0.12, 18), mat("#1f2937", 0.85), [x, 0.17, z], [Math.PI / 2, 0, 0]);
      part(root, cyl(0.07, 0.07, 0.14, 12), mat("#9ca3af", 0.4, 0.7), [x, 0.17, z], [Math.PI / 2, 0, 0]);
    }
  }
  for (const z of [-0.3, 0.3]) {
    part(root, cyl(0.035, 0.035, 0.78, 10), mat("#334155", 0.5, 0.6), [-0.68, 0.86, z], [0, 0, 0.72]);
  }
  part(root, cyl(0.035, 0.035, 0.66, 10), mat("#334155", 0.5, 0.6), [-0.95, 1.14, 0], [Math.PI / 2, 0, 0]);
  return root;
}

/** 路障锥 */
export function createConeProp() {
  const root = new THREE.Group();
  part(root, box(0.52, 0.06, 0.52), mat("#c2410c", 0.8), [0, 0.03, 0]);
  part(root, new THREE.ConeGeometry(0.2, 0.72, 16), mat("#f97316", 0.7), [0, 0.42, 0]);
  part(root, cyl(0.125, 0.155, 0.13, 16), mat("#f8fafc", 0.6), [0, 0.39, 0]);
  return root;
}

/** 铁皮水桶 */
export function createBucketProp() {
  const root = new THREE.Group();
  part(root, cyl(0.24, 0.18, 0.52, 18), mat("#94a3b8", 0.35, 0.75), [0, 0.26, 0]);
  part(root, new THREE.TorusGeometry(0.24, 0.026, 8, 20), mat("#cbd5e1", 0.3, 0.8), [0, 0.52, 0], [Math.PI / 2, 0, 0]);
  part(root, cyl(0.2, 0.2, 0.02, 16), mat("#38bdf8", 0.2, 0.1), [0, 0.5, 0]);
  return root;
}

/** 子弹：最长边为 1（沿 X 轴 -0.5 ~ 0.5），由外部按 projectile.scale 缩放 */
export function createBulletModel(kind: string) {
  const root = new THREE.Group();
  if (kind === "laser") {
    part(root, sph(0.2, 16, 12), glow("#67e8f9", 1.6), [0.05, 0, 0], [0, 0, 0], [1.4, 0.8, 0.8]);
    part(root, cyl(0.07, 0.02, 0.36, 10), glow("#a5f3fc", 1.2), [-0.28, 0, 0], HORIZONTAL);
    return root;
  }
  if (kind === "shell") {
    part(root, sph(0.3, 18, 14), mat("#1f2937", 0.45, 0.6), [0.08, 0, 0]);
    part(root, cyl(0.1, 0.1, 0.2, 10), mat("#f97316", 0.5), [-0.18, 0, 0], HORIZONTAL);
    return root;
  }
  if (kind === "rocket") {
    part(root, cyl(0.11, 0.11, 0.56, 14), mat("#e5e7eb", 0.5, 0.2), [0, 0, 0], HORIZONTAL);
    part(root, new THREE.ConeGeometry(0.11, 0.28, 14), mat("#ef4444", 0.5), [0.42, 0, 0], HORIZONTAL);
    part(root, new THREE.ConeGeometry(0.09, 0.3, 10), glow("#fbbf24", 1.6), [-0.42, 0, 0], [0, 0, Math.PI / 2]);
    for (let i = 0; i < 4; i += 1) {
      const fin = group(root, [-0.2, 0, 0], [(i * Math.PI) / 2, 0, 0]);
      part(fin, box(0.16, 0.2, 0.03), mat("#ef4444", 0.6), [0, 0.14, 0]);
    }
    return root;
  }
  // 默认：加特林 / 激光塔的小光弹
  part(root, cyl(0.11, 0.11, 0.5, 12), glow("#fde047", 1.5), [0, 0, 0], HORIZONTAL);
  part(root, new THREE.ConeGeometry(0.11, 0.2, 12), glow("#fb923c", 1.4), [0.35, 0, 0], HORIZONTAL);
  return root;
}

function pedestal(root: THREE.Object3D, radius = 0.55) {
  part(root, cyl(radius, radius * 1.08, 0.26, 20), mat("#475569", 0.65, 0.35), [0, 0.13, 0]);
  part(root, cyl(radius * 0.78, radius * 0.78, 0.12, 20), mat("#94a3b8", 0.5, 0.5), [0, 0.32, 0]);
}

function createGatling() {
  const root = new THREE.Group();
  pedestal(root);
  part(root, box(0.68, 0.5, 0.66), mat("#3b82f6", 0.55, 0.25), [0, 0.64, 0]);
  part(root, box(0.5, 0.16, 0.52), mat("#93c5fd", 0.5, 0.2), [0, 0.97, 0]);
  part(root, box(0.3, 0.34, 0.36), mat("#f59e0b", 0.55, 0.3), [-0.05, 0.6, 0.48]);
  part(root, cyl(0.16, 0.16, 0.32, 14), mat("#1e293b", 0.45, 0.6), [0.36, 0.78, 0], HORIZONTAL);
  for (const [dy, dz] of [
    [0.09, 0.09],
    [0.09, -0.09],
    [-0.09, 0.09],
    [-0.09, -0.09],
  ]) {
    part(root, cyl(0.06, 0.06, 0.95, 10), mat("#cbd5e1", 0.35, 0.8), [0.82, 0.78 + dy, dz], HORIZONTAL);
  }
  part(root, cyl(0.03, 0.03, 0.5, 8), mat("#1e293b", 0.5, 0.5), [-0.26, 1.26, -0.2]);
  return root;
}

function createTank() {
  const root = new THREE.Group();
  for (const z of [-0.43, 0.43]) {
    part(root, box(1.12, 0.34, 0.24), mat("#334155", 0.8, 0.2), [0, 0.2, z]);
    for (const x of [-0.36, 0, 0.36]) {
      part(root, cyl(0.17, 0.17, 0.27, 14), mat("#0f172a", 0.85), [x, 0.2, z], [Math.PI / 2, 0, 0]);
    }
  }
  part(root, box(1.0, 0.3, 0.68), mat("#d9a441", 0.65, 0.25), [0, 0.52, 0]);
  part(root, sph(0.34), mat("#fbbf24", 0.55, 0.3), [0, 0.78, 0], [0, 0, 0], [1.05, 0.8, 1]);
  part(root, cyl(0.09, 0.09, 0.95, 12), mat("#475569", 0.45, 0.65), [0.75, 0.82, 0], HORIZONTAL);
  part(root, cyl(0.135, 0.135, 0.18, 12), mat("#1e293b", 0.5, 0.6), [1.22, 0.82, 0], HORIZONTAL);
  part(root, cyl(0.12, 0.12, 0.08, 12), mat("#fde68a", 0.5, 0.3), [-0.05, 1.04, 0.1]);
  return root;
}

function createCannon() {
  const root = new THREE.Group();
  for (const z of [-0.42, 0.42]) {
    part(root, cyl(0.36, 0.36, 0.16, 20), mat("#7c5a3a", 0.75), [0, 0.36, z], [Math.PI / 2, 0, 0]);
    part(root, cyl(0.12, 0.12, 0.2, 12), mat("#d6b48a", 0.6), [0, 0.36, z], [Math.PI / 2, 0, 0]);
  }
  part(root, box(0.72, 0.28, 0.62), mat("#8b5e3c", 0.72), [0, 0.56, 0]);
  const barrel = group(root, [0.18, 0.72, 0], [0, 0, 0.2]);
  part(barrel, cyl(0.17, 0.2, 0.95, 16), mat("#4b5563", 0.5, 0.55), [0, 0, 0], HORIZONTAL);
  part(barrel, cyl(0.22, 0.22, 0.18, 16), mat("#374151", 0.45, 0.6), [0.56, 0, 0], HORIZONTAL);
  part(barrel, new THREE.TorusGeometry(0.19, 0.035, 8, 18), mat("#f97316", 0.55), [0.2, 0, 0], [0, Math.PI / 2, 0]);
  part(barrel, sph(0.15), mat("#1e293b", 0.6), [-0.48, 0, 0]);
  return root;
}

function createLaser() {
  const root = new THREE.Group();
  part(root, cyl(0.52, 0.56, 0.22, 20), mat("#334155", 0.65, 0.35), [0, 0.11, 0]);
  part(root, cyl(0.28, 0.34, 0.4, 16), mat("#64748b", 0.55, 0.45), [0, 0.42, 0]);
  part(root, cyl(0.19, 0.24, 0.4, 16), mat("#94a3b8", 0.5, 0.5), [0, 0.8, 0]);
  part(root, new THREE.TorusGeometry(0.36, 0.06, 10, 24), mat("#22d3ee", 0.4, 0.4), [0, 1.14, 0], [Math.PI / 2, 0, 0]);
  const crystal = part(root, new THREE.OctahedronGeometry(0.3, 0), glow("#22d3ee", 1.5), [0, 1.46, 0], [0, 0.4, 0], [1, 1.35, 1]);
  part(root, sph(0.12, 12, 10), glow("#ecfeff", 1.8), [0, 1.46, 0]);
  for (let i = 0; i < 3; i += 1) {
    const angle = (i / 3) * Math.PI * 2;
    part(root, new THREE.ConeGeometry(0.05, 0.34, 8), mat("#e2e8f0", 0.4, 0.6), [Math.cos(angle) * 0.34, 1.14, Math.sin(angle) * 0.34], [0, 0, -Math.cos(angle) * 0.25]);
  }
  part(root, cyl(0.025, 0.025, 0.44, 8), mat("#64748b", 0.4, 0.6), [-0.3, 1.36, 0]);
  part(root, sph(0.06, 10, 8), glow("#f0abfc", 1.6), [-0.3, 1.6, 0]);
  root.userData.spin = [crystal];
  return root;
}

function createRocket() {
  const root = new THREE.Group();
  pedestal(root, 0.52);
  part(root, box(0.46, 0.44, 0.56), mat("#52525b", 0.6, 0.4), [0, 0.52, 0]);
  const rack = group(root, [0, 0.82, 0], [0, 0, 0.26]);
  for (const dy of [-0.16, 0.16]) {
    for (const dz of [-0.17, 0.17]) {
      part(rack, cyl(0.125, 0.125, 1.1, 14), mat("#a1a1aa", 0.45, 0.55), [0.05, dy, dz], HORIZONTAL);
      part(rack, cyl(0.1, 0.1, 0.06, 12), mat("#1e293b", 0.6), [0.34, dy, dz], HORIZONTAL);
      part(rack, new THREE.ConeGeometry(0.12, 0.3, 14), mat("#ef4444", 0.5), [0.75, dy, dz], HORIZONTAL);
      part(rack, cyl(0.13, 0.13, 0.08, 14), mat("#f8fafc", 0.5), [-0.12, dy, dz], HORIZONTAL);
    }
  }
  part(rack, box(0.3, 0.5, 0.56), mat("#3f3f46", 0.6, 0.35), [-0.42, 0, 0]);
  return root;
}

function createOmni() {
  const root = new THREE.Group();
  part(root, cyl(0.56, 0.6, 0.24, 20), mat("#312e81", 0.6, 0.35), [0, 0.12, 0]);
  part(root, cyl(0.26, 0.34, 0.2, 16), mat("#6d28d9", 0.5, 0.3), [0, 0.34, 0]);
  part(root, cyl(0.16, 0.2, 0.62, 14), mat("#4c1d95", 0.55, 0.3), [0, 0.68, 0]);
  part(root, new THREE.TorusGeometry(0.42, 0.07, 10, 28), mat("#8b5cf6", 0.4, 0.4), [0, 1.0, 0], [Math.PI / 2, 0, 0]);
  const core = part(root, new THREE.IcosahedronGeometry(0.3, 1), glow("#d8b4fe", 1.35), [0, 1.32, 0]);
  part(root, sph(0.15, 14, 12), glow("#faf5ff", 1.8), [0, 1.32, 0]);
  part(root, new THREE.ConeGeometry(0.12, 0.32, 12), mat("#a78bfa", 0.45, 0.4), [0, 1.62, 0]);
  const orbit = group(root, [0, 1.32, 0]);
  const colors = ["#67e8f9", "#fde047", "#f472b6"];
  colors.forEach((color, i) => {
    const angle = (i / 3) * Math.PI * 2;
    part(orbit, new THREE.OctahedronGeometry(0.09, 0), glow(color, 1.6), [Math.cos(angle) * 0.54, 0, Math.sin(angle) * 0.54]);
  });
  root.userData.spin = [core, orbit];
  return root;
}

/** 6 种原创炮塔，炮口朝 +X，底部在 y = 0 */
export function buildTurret(id: string) {
  switch (id) {
    case "tank":
      return createTank();
    case "cannon":
      return createCannon();
    case "laser":
      return createLaser();
    case "rocket":
      return createRocket();
    case "omni":
      return createOmni();
    default:
      return createGatling();
  }
}
