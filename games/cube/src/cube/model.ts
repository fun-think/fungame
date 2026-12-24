import * as THREE from "three";

export type Face = "U" | "D" | "L" | "R" | "F" | "B";

export type Move = { face: Face; prime: boolean };

export const FACES: Face[] = ["U", "D", "L", "R", "F", "B"];

/** 每个面所在的坐标轴与层号（层号同时是该面法线的方向符号） */
export const FACE_META: Record<Face, { axis: 0 | 1 | 2; layer: -1 | 1 }> = {
  R: { axis: 0, layer: 1 },
  L: { axis: 0, layer: -1 },
  U: { axis: 1, layer: 1 },
  D: { axis: 1, layer: -1 },
  F: { axis: 2, layer: 1 },
  B: { axis: 2, layer: -1 },
};

const COLORS: Record<string, string> = {
  white: "#f6f6f1",
  yellow: "#ffd60a",
  red: "#ff3b30",
  orange: "#ff9500",
  green: "#2ecc71",
  blue: "#2f7bf6",
};

/** 初始状态下，各外法线方向对应的贴纸颜色 */
const NORMAL_COLORS: Record<string, string> = {
  "1,0,0": COLORS.red,
  "-1,0,0": COLORS.orange,
  "0,1,0": COLORS.white,
  "0,-1,0": COLORS.yellow,
  "0,0,1": COLORS.green,
  "0,0,-1": COLORS.blue,
};

export type Sticker = { normal: THREE.Vector3; color: string };

export type Cubie = {
  id: number;
  home: THREE.Vector3;
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
  stickers: Sticker[];
};

export function colorForNormal(normal: THREE.Vector3): string {
  const key = `${Math.round(normal.x)},${Math.round(normal.y)},${Math.round(normal.z)}`;
  return NORMAL_COLORS[key] ?? "#0b0d12";
}

/** 27 个块中除去被完全包住的核心块，共 26 块 */
export function createCubies(): Cubie[] {
  const cubies: Cubie[] = [];
  for (let x = -1; x <= 1; x += 1) {
    for (let y = -1; y <= 1; y += 1) {
      for (let z = -1; z <= 1; z += 1) {
        if (x === 0 && y === 0 && z === 0) continue;
        const stickers: Sticker[] = [];
        const addSticker = (nx: number, ny: number, nz: number) => {
          const normal = new THREE.Vector3(nx, ny, nz);
          stickers.push({ normal, color: colorForNormal(normal) });
        };
        if (x === 1) addSticker(1, 0, 0);
        if (x === -1) addSticker(-1, 0, 0);
        if (y === 1) addSticker(0, 1, 0);
        if (y === -1) addSticker(0, -1, 0);
        if (z === 1) addSticker(0, 0, 1);
        if (z === -1) addSticker(0, 0, -1);
        cubies.push({
          id: (x + 1) * 9 + (y + 1) * 3 + (z + 1),
          home: new THREE.Vector3(x, y, z),
          pos: new THREE.Vector3(x, y, z),
          quat: new THREE.Quaternion(),
          stickers,
        });
      }
    }
  }
  return cubies;
}

export function moveGeometry(move: Move): {
  axis: 0 | 1 | 2;
  layer: -1 | 1;
  angle: number;
  axisVec: THREE.Vector3;
} {
  const { axis, layer } = FACE_META[move.face];
  // 从该面外侧看顺时针，等于绕法线方向旋转 -90°
  const angle = (-Math.PI / 2) * layer * (move.prime ? -1 : 1);
  const axisVec = new THREE.Vector3();
  axisVec.setComponent(axis, 1);
  return { axis, layer, angle, axisVec };
}

function roundVector(vector: THREE.Vector3): void {
  vector.set(Math.round(vector.x), Math.round(vector.y), Math.round(vector.z));
}

/** 把浮点四元数吸附到最接近的 90° 朝向，避免多次转动后累积误差 */
export function snapQuaternion(quat: THREE.Quaternion): void {
  const matrix = new THREE.Matrix4().makeRotationFromQuaternion(quat.normalize());
  const elements = matrix.elements;
  for (let i = 0; i < 16; i += 1) elements[i] = Math.round(elements[i]);
  quat.setFromRotationMatrix(matrix);
}

export function applyMove(cubies: Cubie[], move: Move): void {
  const { axis, layer, angle, axisVec } = moveGeometry(move);
  const rotation = new THREE.Quaternion().setFromAxisAngle(axisVec, angle);
  for (const cubie of cubies) {
    if (cubie.pos.getComponent(axis) !== layer) continue;
    cubie.pos.applyAxisAngle(axisVec, angle);
    roundVector(cubie.pos);
    cubie.quat.premultiply(rotation);
    snapQuaternion(cubie.quat);
  }
}

export function invertMove(move: Move): Move {
  return { face: move.face, prime: !move.prime };
}

export function isSolved(cubies: Cubie[]): boolean {
  for (const cubie of cubies) {
    for (const sticker of cubie.stickers) {
      const worldNormal = sticker.normal.clone().applyQuaternion(cubie.quat);
      if (colorForNormal(worldNormal) !== sticker.color) return false;
    }
  }
  return true;
}

export function generateScramble(length = 20): Move[] {
  const moves: Move[] = [];
  let last: Face | null = null;
  for (let i = 0; i < length; i += 1) {
    let face = FACES[Math.floor(Math.random() * FACES.length)];
    while (face === last) {
      face = FACES[Math.floor(Math.random() * FACES.length)];
    }
    moves.push({ face, prime: Math.random() < 0.5 });
    last = face;
  }
  return moves;
}
