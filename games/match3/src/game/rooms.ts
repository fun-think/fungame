import { ITEM_META, itemHeight, type ItemKind } from "./items";

export type RoomId = "bedroom" | "kitchen" | "living";

/** 一个可叠放的落点（家具表面上的锚点）：y 为底面高度 */
export interface Anchor {
  id: string;
  x: number;
  y: number;
  z: number;
  /** 该锚点最多叠几件物品 */
  maxStack: number;
}

export interface RoomKindCount {
  kind: ItemKind;
  count: number;
}

export interface RoomSpec {
  id: RoomId;
  /** 房间名文案键，例如「room.bedroom.name」 */
  name: string;
  /** 完整标题文案键，例如「room.bedroom.title」 */
  title: string;
  /** 入场提示文案键 */
  blurb: string;
  seed: number;
  kinds: RoomKindCount[];
  anchors: Anchor[];
}

export interface LevelItem {
  id: string;
  kind: ItemKind;
  /** 世界坐标：物品底部中心 */
  x: number;
  y: number;
  z: number;
  /** 绕 Y 轴朝向（弧度） */
  rotY: number;
  anchorId: string;
  /** 同一叠内自下而上的层号，0 为最底层 */
  layer: number;
  /** 压在该物品上方的所有物品 id（只要其中任意一件还在场，本物品就不可拿取） */
  blockedBy: string[];
}

export interface Level {
  roomId: RoomId;
  name: string;
  title: string;
  blurb: string;
  index: number;
  items: LevelItem[];
  /** 构造时使用的通关顺序（物品 id，按拾取先后排列）。 */
  solution: string[];
}

/** 叠放时上层物品与下层之间轻微下沉，避免看起来悬空 */
const STACK_SINK = 0.015;
const JITTER_XZ = 0.05;
const JITTER_ROT = 0.36;

export const ROOM_SPECS: RoomSpec[] = [
  {
    id: "bedroom",
    name: "room.bedroom.name",
    title: "room.bedroom.title",
    blurb: "room.bedroom.blurb",
    seed: 0x0bed01,
    kinds: [
      { kind: "pillow", count: 6 },
      { kind: "book", count: 6 },
      { kind: "sock", count: 6 },
      { kind: "clock", count: 6 },
    ],
    anchors: [
      // 床垫/毯子表面（y≈0.66）
      { id: "bed-l", x: -3.2, y: 0.66, z: -1.6, maxStack: 3 },
      { id: "bed-c", x: -2.45, y: 0.66, z: -1.42, maxStack: 3 },
      { id: "bed-r", x: -1.68, y: 0.66, z: -1.62, maxStack: 3 },
      // 床头柜台面（y≈0.68）
      { id: "night", x: -0.35, y: 0.69, z: -2.9, maxStack: 2 },
      // 书桌桌面（y≈0.82）
      { id: "desk-l", x: 1.92, y: 0.84, z: -2.86, maxStack: 2 },
      { id: "desk-c", x: 2.68, y: 0.84, z: -2.78, maxStack: 2 },
      { id: "desk-r", x: 3.42, y: 0.84, z: -2.86, maxStack: 2 },
      // 地板 / 地毯
      { id: "floor-a", x: -3.25, y: 0, z: 0.8, maxStack: 3 },
      { id: "floor-b", x: -1.9, y: 0, z: 1.75, maxStack: 2 },
      { id: "floor-c", x: -0.3, y: 0, z: 0.95, maxStack: 2 },
      { id: "floor-d", x: 1.3, y: 0, z: 1.7, maxStack: 2 },
      { id: "floor-e", x: 3.05, y: 0, z: 0.95, maxStack: 2 },
    ],
  },
  {
    id: "kitchen",
    name: "room.kitchen.name",
    title: "room.kitchen.title",
    blurb: "room.kitchen.blurb",
    seed: 0x0c17c4e,
    kinds: [
      { kind: "pot", count: 6 },
      { kind: "mug", count: 6 },
      { kind: "apple", count: 6 },
      { kind: "bottle", count: 6 },
      { kind: "plate", count: 6 },
    ],
    anchors: [
      // 靠墙操作台（台面 y≈0.92）
      { id: "counter-a", x: -3.55, y: 0.94, z: -2.88, maxStack: 3 },
      { id: "counter-b", x: -2.55, y: 0.94, z: -2.84, maxStack: 3 },
      { id: "counter-c", x: -1.55, y: 0.94, z: -2.88, maxStack: 3 },
      { id: "counter-d", x: -0.55, y: 0.94, z: -2.84, maxStack: 3 },
      // 餐桌桌面（y≈0.82）
      { id: "table-a", x: 1.8, y: 0.84, z: -0.85, maxStack: 3 },
      { id: "table-b", x: 2.55, y: 0.84, z: -0.62, maxStack: 3 },
      { id: "table-c", x: 3.3, y: 0.84, z: -0.85, maxStack: 3 },
      // 地板
      { id: "floor-a", x: -3.3, y: 0, z: 0.8, maxStack: 3 },
      { id: "floor-b", x: -1.8, y: 0, z: 1.7, maxStack: 2 },
      { id: "floor-c", x: -0.2, y: 0, z: 1.05, maxStack: 3 },
      { id: "floor-d", x: 0.9, y: 0, z: 2.0, maxStack: 2 },
      { id: "floor-e", x: 2.6, y: 0, z: 1.65, maxStack: 2 },
      { id: "floor-f", x: 3.95, y: 0, z: 0.95, maxStack: 2 },
    ],
  },
  {
    id: "living",
    name: "room.living.name",
    title: "room.living.title",
    blurb: "room.living.blurb",
    seed: 0x117e1c3,
    kinds: [
      { kind: "cushion", count: 6 },
      { kind: "book", count: 6 },
      { kind: "plant", count: 6 },
      { kind: "vase", count: 6 },
      { kind: "remote", count: 6 },
      { kind: "car", count: 6 },
    ],
    anchors: [
      // 沙发坐垫（y≈0.53）
      { id: "sofa-a", x: -3.15, y: 0.55, z: -1.85, maxStack: 3 },
      { id: "sofa-b", x: -2.3, y: 0.55, z: -1.8, maxStack: 3 },
      { id: "sofa-c", x: -1.45, y: 0.55, z: -1.85, maxStack: 3 },
      // 边柜台面（y≈0.8）
      { id: "console-a", x: 2.85, y: 0.83, z: -2.95, maxStack: 2 },
      { id: "console-b", x: 3.65, y: 0.83, z: -2.9, maxStack: 2 },
      // 茶几桌面（y≈0.44）
      { id: "table-a", x: -1.0, y: 0.46, z: 0.5, maxStack: 2 },
      { id: "table-b", x: -0.4, y: 0.46, z: 0.45, maxStack: 2 },
      { id: "table-c", x: 0.2, y: 0.46, z: 0.55, maxStack: 2 },
      // 地板 / 地毯
      { id: "floor-a", x: -3.45, y: 0, z: 0.8, maxStack: 3 },
      { id: "floor-b", x: -2.2, y: 0, z: 1.9, maxStack: 3 },
      { id: "floor-c", x: -0.75, y: 0, z: 2.05, maxStack: 2 },
      { id: "floor-d", x: 0.9, y: 0, z: 2.1, maxStack: 3 },
      { id: "floor-e", x: 2.35, y: 0, z: 1.65, maxStack: 2 },
      { id: "floor-f", x: 3.45, y: 0, z: 0.8, maxStack: 2 },
      { id: "floor-g", x: 1.6, y: 0, z: 0.95, maxStack: 3 },
      { id: "floor-h", x: -1.95, y: 0, z: 0.65, maxStack: 2 },
      { id: "floor-i", x: 3.65, y: 0, z: 2.25, maxStack: 2 },
    ],
  },
];

/** 确定性伪随机数发生器（mulberry32） */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(list: T[], rng: () => number): T[] {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/** 生成一个保证可通关的房间关卡。 */
export function buildLevel(spec: RoomSpec, index: number): Level {
  const rng = mulberry32(spec.seed);

  // 1) 通关顺序 S：三连组块打乱
  const triples: ItemKind[] = [];
  for (const { kind, count } of spec.kinds) {
    if (count % 3 !== 0) throw new Error(`${spec.id}: 物品 ${kind} 的数量必须是 3 的倍数`);
    for (let n = 0; n < count / 3; n++) triples.push(kind);
  }
  shuffle(triples, rng);
  const kindsInOrder = triples.flatMap((kind) => [kind, kind, kind]);
  const total = kindsInOrder.length;

  // 2) 逆向发牌
  interface StackEntry {
    id: string;
    kind: ItemKind;
  }
  const stacks = new Map<string, StackEntry[]>(spec.anchors.map((a) => [a.id, []]));
  const solutionIds: string[] = new Array(total);

  for (let i = total - 1; i >= 0; i--) {
    const kind = kindsInOrder[i];
    const candidates = spec.anchors.filter((a) => (stacks.get(a.id)?.length ?? 0) < a.maxStack);
    if (candidates.length === 0) {
      throw new Error(`${spec.id}: 锚点容量不足，无法放置全部物品`);
    }
    // 近似最少装载优先（加一点随机，允许出现高矮不一的堆）
    let picked = candidates[0];
    let bestScore = Infinity;
    for (const anchor of candidates) {
      const load = stacks.get(anchor.id)?.length ?? 0;
      const score = load + rng() * 0.9;
      if (score < bestScore) {
        bestScore = score;
        picked = anchor;
      }
    }
    const stack = stacks.get(picked.id) as StackEntry[];
    const id = `${spec.id}-${picked.id}-${stack.length}`;
    stack.push({ id, kind });
    solutionIds[i] = id;
  }

  // 3) 计算世界坐标与遮挡关系
  const items: LevelItem[] = [];
  for (const anchor of spec.anchors) {
    const stack = stacks.get(anchor.id) ?? [];
    let cursorY = anchor.y;
    for (let layer = 0; layer < stack.length; layer++) {
      const entry = stack[layer];
      const height = itemHeight(entry.kind);
      const jitterX = (rng() * 2 - 1) * JITTER_XZ;
      const jitterZ = (rng() * 2 - 1) * JITTER_XZ;
      const rotY = (rng() * 2 - 1) * JITTER_ROT;
      const blockedBy = stack.slice(layer + 1).map((upper) => upper.id);
      items.push({
        id: entry.id,
        kind: entry.kind,
        x: anchor.x + jitterX,
        y: cursorY,
        z: anchor.z + jitterZ,
        rotY,
        anchorId: anchor.id,
        layer,
        blockedBy,
      });
      cursorY += height - STACK_SINK;
    }
  }

  // 按锚点顺序（自下而上）稳定排序，便于调试与测试复现
  return {
    roomId: spec.id,
    name: spec.name,
    title: spec.title,
    blurb: spec.blurb,
    index,
    items,
    solution: solutionIds,
  };
}

/** 三间房间（卧室 → 厨房 → 客厅） */
export const LEVELS: Level[] = ROOM_SPECS.map((spec, index) => buildLevel(spec, index));

export function levelOfRoom(roomId: RoomId): Level {
  const level = LEVELS.find((l) => l.roomId === roomId);
  if (!level) throw new Error(`未知房间：${roomId}`);
  return level;
}

export { ITEM_META };
