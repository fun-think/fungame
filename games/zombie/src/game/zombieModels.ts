import * as THREE from "three";

/**
 * 原创程序化僵尸造型：9 种全部用基础几何体现场拼装，不含任何外部模型。
 * 约定：面朝 +Z，底部落在 y = 0。骨架引用挂在 root.userData.rig 上，
 * 由 Zombies.tsx 按实体状态（行走 / 攻击 / 倒地）驱动程序动画。
 */

type V3 = [number, number, number];

export interface ZombieRig {
  kind: "biped" | "hover" | "critter";
  body: THREE.Object3D;
  legs: THREE.Object3D[];
  arms: THREE.Object3D[];
}

const materialCache = new Map<string, THREE.MeshStandardMaterial>();

function mat(color: string, rough = 0.75, metal = 0): THREE.MeshStandardMaterial {
  const key = `${color}|${rough}|${metal}`;
  let material = materialCache.get(key);
  if (!material) {
    material = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
    materialCache.set(key, material);
  }
  return material;
}

function glow(color: string, intensity = 1.4): THREE.MeshStandardMaterial {
  const key = `glow|${color}|${intensity}`;
  let material = materialCache.get(key);
  if (!material) {
    material = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: intensity,
      roughness: 0.4,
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

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const sph = (r: number, w = 18, h = 14) => new THREE.SphereGeometry(r, w, h);
const cyl = (rt: number, rb: number, h: number, seg = 16) => new THREE.CylinderGeometry(rt, rb, h, seg);

interface BipedOptions {
  h: number;
  skin: string;
  top: string;
  pants: string;
  shoulderW?: number;
  headScale?: number;
  armW?: number;
  legW?: number;
  fist?: boolean;
  fistScale?: number;
  eye?: string;
  lean?: number;
  /** 在骨架搭好之后追加服饰 / 配件 */
  extras?: (ctx: { body: THREE.Object3D; head: THREE.Object3D; torsoY: number; headR: number; shoulderW: number; h: number }) => void;
}

function createBiped(o: BipedOptions) {
  const h = o.h;
  const legH = h * 0.46;
  const torsoH = h * 0.33;
  const headR = h * 0.13 * (o.headScale ?? 1);
  const shoulderW = h * (o.shoulderW ?? 0.3);
  const legW = h * (o.legW ?? 0.13);
  const armW = h * (o.armW ?? 0.11);
  const armLen = h * 0.36;
  const torsoY = legH + torsoH / 2;

  const root = new THREE.Group();
  const body = group(root);
  body.rotation.x = o.lean ?? 0.06;

  // 腿：枢轴在髋部，向下垂
  const legs: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const leg = group(body, [side * legW * 0.85, legH, 0]);
    part(leg, box(legW, legH, legW * 1.15), mat(o.pants, 0.8), [0, -legH / 2, 0]);
    part(leg, box(legW * 1.1, legH * 0.14, legW * 1.7), mat("#2f2a2a", 0.8), [0, -legH * 0.93, legW * 0.25]);
    legs.push(leg);
  }

  // 躯干
  part(body, box(shoulderW, torsoH, h * 0.2), mat(o.top, 0.8), [0, torsoY, 0]);

  // 手臂：枢轴在肩部，常态前伸（rotation.x = -1.15 指向 +Z）
  const arms: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const arm = group(body, [side * (shoulderW / 2 + armW * 0.35), legH + torsoH * 0.92, 0], [-1.15, 0, 0]);
    part(arm, box(armW, armLen, armW), mat(o.skin, 0.8), [0, -armLen / 2, 0]);
    if (o.fist) {
      part(arm, sph(armW * 0.62 * (o.fistScale ?? 1.5), 12, 10), mat(o.skin, 0.75), [0, -armLen, 0]);
    }
    arms.push(arm);
  }

  // 头
  const head = group(body, [0, legH + torsoH + headR * 0.72, 0]);
  part(head, sph(headR), mat(o.skin, 0.8), [0, 0, 0], [0, 0, 0], [1, 1.05, 0.95]);
  const eyeMat = glow(o.eye ?? "#ffe066", 1.3);
  for (const side of [-1, 1]) {
    part(head, sph(headR * 0.17, 10, 8), eyeMat, [side * headR * 0.38, headR * 0.1, headR * 0.84]);
  }
  part(head, box(headR * 0.9, headR * 0.16, headR * 0.2), mat("#3b2323", 0.85), [0, -headR * 0.38, headR * 0.86]);

  o.extras?.({ body, head, torsoY, headR, shoulderW, h });
  return { root, body, head, legs, arms, torsoY, headR, shoulderW, h };
}

function createWalker() {
  const b = createBiped({
    h: 1.85,
    skin: "#8fc7a8",
    top: "#8a6240",
    pants: "#4b5563",
    headScale: 1.05,
    extras: ({ body, torsoY, h }) => {
      part(body, box(h * 0.1, h * 0.08, h * 0.02), mat("#6d4c33", 0.85), [h * 0.06, torsoY + h * 0.04, h * 0.1]);
      part(body, box(h * 0.06, h * 0.14, h * 0.02), mat("#6d4c33", 0.85), [-h * 0.07, torsoY - h * 0.02, h * 0.1], [0, 0, 0.25]);
    },
  });
  b.root.userData.rig = { kind: "biped", body: b.body, legs: b.legs, arms: b.arms } satisfies ZombieRig;
  return b.root;
}

function createRunner() {
  const b = createBiped({
    h: 1.85,
    skin: "#9fd0a8",
    top: "#3b82f6",
    pants: "#1e3a8a",
    shoulderW: 0.26,
    legW: 0.115,
    armW: 0.1,
    lean: 0.16,
    extras: ({ head, torsoY, h, headR, body }) => {
      // 白色鸭舌帽 + 帽檐
      part(head, cyl(headR * 0.88, headR * 0.92, headR * 0.42, 16), mat("#f8fafc", 0.7), [0, headR * 0.62, 0]);
      part(head, box(headR * 1.25, headR * 0.14, headR * 0.85), mat("#f8fafc", 0.7), [0, headR * 0.5, headR * 0.75]);
      part(body, box(h * 0.2, h * 0.04, h * 0.015), mat("#f8fafc", 0.7), [0, torsoY + h * 0.03, h * 0.102]);
    },
  });
  b.root.userData.rig = { kind: "biped", body: b.body, legs: b.legs, arms: b.arms } satisfies ZombieRig;
  return b.root;
}

function createBruiser() {
  const b = createBiped({
    h: 1.9,
    skin: "#7aa87a",
    top: "#f08a3c",
    pants: "#ea580c",
    shoulderW: 0.4,
    armW: 0.15,
    legW: 0.15,
    fist: true,
    fistScale: 1.7,
    headScale: 0.82,
    extras: ({ body, torsoY, h, shoulderW }) => {
      part(body, box(shoulderW * 0.42, h * 0.04, h * 0.015), mat("#fde68a", 0.7), [0, torsoY + h * 0.06, h * 0.1]);
      part(body, box(shoulderW * 1.04, h * 0.05, h * 0.21), mat("#3f3f46", 0.8), [0, torsoY - h * 0.15, 0]);
    },
  });
  b.root.userData.rig = { kind: "biped", body: b.body, legs: b.legs, arms: b.arms } satisfies ZombieRig;
  return b.root;
}

function createEngineer() {
  const b = createBiped({
    h: 1.85,
    skin: "#9ab59a",
    top: "#6b7280",
    pants: "#4b5563",
    headScale: 0.98,
    extras: ({ head, body, torsoY, h, headR, shoulderW }) => {
      // 黄色安全帽
      part(head, sph(headR * 1.08, 18, 12), mat("#f5c542", 0.55), [0, headR * 0.42, 0], [0, 0, 0], [1, 0.85, 1]);
      part(head, cyl(headR * 1.32, headR * 1.32, headR * 0.12, 20), mat("#eab308", 0.55), [0, headR * 0.36, 0]);
      part(head, box(headR * 0.24, headR * 0.12, headR * 1.9), mat("#eab308", 0.55), [0, headR * 0.46, 0]);
      // 反光条
      part(body, box(shoulderW * 0.9, h * 0.035, h * 0.015), mat("#fde047", 0.6), [0, torsoY + h * 0.05, h * 0.102]);
      part(body, box(shoulderW * 0.9, h * 0.035, h * 0.015), mat("#fde047", 0.6), [0, torsoY - h * 0.05, h * 0.102]);
    },
  });
  b.root.userData.rig = { kind: "biped", body: b.body, legs: b.legs, arms: b.arms } satisfies ZombieRig;
  return b.root;
}

function createBrute() {
  const b = createBiped({
    h: 2.35,
    skin: "#a86a55",
    top: "#7c4a3d",
    pants: "#3b3340",
    shoulderW: 0.44,
    armW: 0.17,
    legW: 0.17,
    fist: true,
    fistScale: 1.9,
    headScale: 0.72,
    lean: 0.18,
    extras: ({ body, torsoY, h, shoulderW }) => {
      // 宽肩 + 胸口疤痕
      for (const side of [-1, 1]) {
        part(body, sph(shoulderW * 0.15, 12, 10), mat("#7c4a3d", 0.8), [side * shoulderW * 0.48, torsoY + h * 0.13, 0]);
      }
      part(body, box(h * 0.025, h * 0.16, h * 0.015), mat("#6b2f2f", 0.8), [h * 0.05, torsoY, h * 0.1], [0, 0, 0.35]);
      part(body, box(h * 0.025, h * 0.12, h * 0.015), mat("#6b2f2f", 0.8), [-h * 0.06, torsoY + h * 0.02, h * 0.1], [0, 0, -0.4]);
    },
  });
  b.root.userData.rig = { kind: "biped", body: b.body, legs: b.legs, arms: b.arms } satisfies ZombieRig;
  return b.root;
}

function createArmored() {
  const b = createBiped({
    h: 2.5,
    skin: "#6b7f99",
    top: "#465a7a",
    pants: "#334155",
    shoulderW: 0.34,
    armW: 0.14,
    legW: 0.15,
    fist: true,
    fistScale: 1.5,
    eye: "#c084fc",
    lean: 0.1,
    extras: ({ body, head, torsoY, h, headR, shoulderW }) => {
      // 胸甲 + 护肩
      part(body, box(shoulderW * 0.86, h * 0.2, h * 0.04), mat("#8a97a8", 0.35, 0.65), [0, torsoY + h * 0.02, h * 0.1]);
      part(body, box(shoulderW * 0.5, h * 0.06, h * 0.045), mat("#cbd5e1", 0.3, 0.7), [0, torsoY + h * 0.06, h * 0.105]);
      for (const side of [-1, 1]) {
        part(body, sph(h * 0.1, 12, 10), mat("#8a97a8", 0.35, 0.65), [side * shoulderW * 0.52, torsoY + h * 0.13, 0], [0, 0, 0], [1.1, 0.75, 1]);
        part(body, new THREE.ConeGeometry(h * 0.035, h * 0.11, 8), mat("#cbd5e1", 0.3, 0.7), [side * shoulderW * 0.6, torsoY + h * 0.2, 0], [0, 0, side * -0.5]);
      }
      // 铁盔 + 顶刺
      part(head, sph(headR * 1.12, 18, 12), mat("#8a97a8", 0.35, 0.65), [0, headR * 0.18, 0], [0, 0, 0], [1, 0.95, 1]);
      part(head, new THREE.ConeGeometry(headR * 0.2, headR * 0.7, 10), mat("#cbd5e1", 0.3, 0.7), [0, headR * 1.2, 0]);
      part(head, box(headR * 1.1, headR * 0.18, headR * 0.16), mat("#1e293b", 0.5, 0.5), [0, headR * 0.02, headR * 0.98]);
    },
  });
  b.root.userData.rig = { kind: "biped", body: b.body, legs: b.legs, arms: b.arms } satisfies ZombieRig;
  return b.root;
}

function createTitan() {
  const b = createBiped({
    h: 3.1,
    skin: "#8b4fc7",
    top: "#5b21b6",
    pants: "#3b0764",
    shoulderW: 0.4,
    armW: 0.16,
    legW: 0.17,
    fist: true,
    fistScale: 2.0,
    eye: "#fbbf24",
    lean: 0.2,
    extras: ({ body, head, torsoY, h, headR, shoulderW }) => {
      // 双角
      for (const side of [-1, 1]) {
        part(head, new THREE.ConeGeometry(headR * 0.22, headR * 0.95, 10), mat("#fde68a", 0.55), [side * headR * 0.62, headR * 0.72, 0], [0, 0, side * -0.55]);
      }
      // 腹部浅色斑块与背刺
      part(body, sph(h * 0.09, 14, 10), mat("#c4b5fd", 0.7), [0, torsoY - h * 0.02, h * 0.1], [0, 0, 0], [1.05, 1.1, 0.35]);
      for (let i = 0; i < 3; i += 1) {
        part(body, new THREE.ConeGeometry(h * 0.045, h * 0.16, 8), mat("#4c1d95", 0.6), [0, torsoY + h * 0.1 - i * h * 0.09, -h * 0.11], [-0.9, 0, 0]);
      }
      for (const side of [-1, 1]) {
        part(body, sph(h * 0.08, 12, 10), mat("#5b21b6", 0.7), [side * shoulderW * 0.52, torsoY + h * 0.13, 0], [0, 0, 0], [1.1, 0.8, 1]);
      }
      part(body, box(shoulderW * 0.5, h * 0.04, h * 0.22), mat("#3b0764", 0.8), [0, torsoY - h * 0.08, 0]);
    },
  });
  b.root.userData.rig = { kind: "biped", body: b.body, legs: b.legs, arms: b.arms } satisfies ZombieRig;
  return b.root;
}

function createWarlock() {
  const h = 1.9;
  const root = new THREE.Group();
  const body = group(root);
  // 长袍：圆锥袍身 + 下摆
  part(body, cyl(0.26, 0.56, 1.16, 20), mat("#5b21b6", 0.75), [0, 0.58, 0]);
  part(body, new THREE.TorusGeometry(0.54, 0.05, 8, 24), mat("#a855f7", 0.6), [0, 0.08, 0], [Math.PI / 2, 0, 0]);
  part(body, box(0.16, 0.72, 0.03), mat("#a855f7", 0.6), [0, 0.62, 0.42], [-0.28, 0, 0]);
  // 兜帽 + 阴影脸 + 发光眼
  const head = group(body, [0, 1.38, 0]);
  part(head, sph(0.28, 18, 14), mat("#5b21b6", 0.75), [0, 0.02, -0.02], [0, 0, 0], [1, 1.08, 1]);
  part(head, new THREE.ConeGeometry(0.25, 0.44, 14), mat("#4c1d95", 0.75), [0, 0.28, -0.08], [-0.3, 0, 0]);
  part(head, sph(0.2, 16, 12), mat("#1e1b4b", 0.9), [0, -0.02, 0.13], [0, 0, 0], [1, 1, 0.5]);
  for (const side of [-1, 1]) {
    part(head, sph(0.055, 10, 8), glow("#fde047", 1.5), [side * 0.085, 0.02, 0.27]);
  }
  // 悬浮的袖口与手
  const arms: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const arm = group(body, [side * 0.5, 1.05, 0.16], [-0.5, side * 0.2, 0]);
    part(arm, cyl(0.1, 0.17, 0.46, 12), mat("#7c3aed", 0.7), [0, 0, 0.16], [Math.PI / 2, 0, 0]);
    part(arm, sph(0.12, 12, 10), mat("#8fc7a8", 0.8), [0, 0, 0.44]);
    arms.push(arm);
  }
  // 袍底暗影，让悬浮感更稳
  part(body, cyl(0.42, 0.3, 0.1, 20), mat("#3b0764", 0.9), [0, -0.02, 0]);
  root.userData.rig = { kind: "hover", body, legs: [], arms } satisfies ZombieRig;
  void h;
  return root;
}

function createCritter() {
  const root = new THREE.Group();
  const body = group(root);
  const shell = mat("#8bd450", 0.7);
  part(body, sph(0.27, 20, 14), shell, [0, 0.27, 0], [0, 0, 0], [1, 0.74, 1.16]);
  // 背上的深色斑点
  for (const [x, y, z, r] of [
    [0.1, 0.44, -0.02, 0.09],
    [-0.12, 0.42, -0.1, 0.075],
    [0.02, 0.42, -0.18, 0.08],
  ]) {
    part(body, sph(r, 10, 8), mat("#4d7c0f", 0.8), [x, y, z], [0, 0, 0], [1, 0.3, 1]);
  }
  // 大眼睛 + 瞳孔 + 小嘴
  for (const side of [-1, 1]) {
    part(body, sph(0.1, 14, 12), glow("#fef9c3", 1.1), [side * 0.13, 0.34, 0.24]);
    part(body, sph(0.05, 10, 8), mat("#1c1917", 0.5), [side * 0.13, 0.34, 0.32]);
    // 触角
    part(body, cyl(0.014, 0.014, 0.22, 6), mat("#4d7c0f", 0.7), [side * 0.11, 0.55, 0.12], [0.35, 0, side * -0.25]);
    part(body, sph(0.035, 8, 6), glow("#bef264", 1.2), [side * 0.15, 0.66, 0.16]);
  }
  part(body, box(0.16, 0.05, 0.05), mat("#3f2a1d", 0.85), [0, 0.17, 0.29]);
  // 六条腿
  const legs: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    for (const z of [-0.2, 0, 0.2]) {
      const leg = group(body, [side * 0.22, 0.18, z], [0, 0, side * 0.6]);
      part(leg, box(0.26, 0.055, 0.055), mat("#3f6212", 0.8), [side * 0.13, 0, 0]);
      legs.push(leg);
    }
  }
  root.userData.rig = { kind: "critter", body, legs, arms: [] } satisfies ZombieRig;
  return root;
}

/** 9 种原创僵尸，id 对应 config.ts 中的 ZOMBIES */
export function buildZombie(id: string) {
  switch (id) {
    case "crawler":
      return createCritter();
    case "runner":
      return createRunner();
    case "bruiser":
      return createBruiser();
    case "warlock":
      return createWarlock();
    case "engineer":
      return createEngineer();
    case "brute":
      return createBrute();
    case "armored":
      return createArmored();
    case "titan":
      return createTitan();
    default:
      return createWalker();
  }
}
