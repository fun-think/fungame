/** 关卡行生成器：每行给出障碍组合与收集物路线，保证「每一行都至少有一条安全路线」。 */
import { LANES } from "./constants";
import type { ObstacleKind, PickupKind } from "./constants";

export interface SpawnObstacle {
  kind: ObstacleKind;
  lane: number;
}

export interface SpawnPickup {
  kind: PickupKind;
  lane: number;
  /** 相对行锚点的 z 偏移：正值更靠近玩家（先到达），负值更远（后到达） */
  zOff: number;
  y: number;
}

export interface SpawnRowResult {
  obstacles: SpawnObstacle[];
  pickups: SpawnPickup[];
  /** 到下一行锚点的距离（米） */
  gap: number;
  pattern: string;
  /** 整行三车道都有障碍、需要起跳通过 */
  fullRow: boolean;
}

export interface RowContext {
  rowIndex: number;
  /** 本行到达玩家所在 z 平面时的累计距离（用于难度分档） */
  arrivalDistance: number;
  speed: number;
  rng: () => number;
  prevPattern?: string;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function rInt(rng: () => number, n: number): number {
  return Math.min(n - 1, Math.floor(rng() * n));
}

function pick<T>(rng: () => number, arr: readonly T[]): T {
  return arr[rInt(rng, arr.length)];
}

const ALL_LANES = [0, 1, 2] as const;

interface PatternPlan {
  obstacles: SpawnObstacle[];
  trailLanes?: number[];
  arcLane?: number;
  timeGap: [number, number];
}

interface PatternDef {
  name: string;
  minDistance: number;
  weight: number;
  fullRow?: boolean;
  build: (rng: () => number) => PatternPlan;
}

/** 三车道全封、必须起跳的组合：不允许连续出现两次 */
export const FULL_ROW_PATTERNS = new Set(["ringRow", "jumpCorridor", "fullBarricade", "ringCorridor"]);

const PATTERNS: PatternDef[] = [
  {
    name: "single",
    minDistance: 0,
    weight: 12,
    build(rng) {
      const lane = rInt(rng, LANES);
      const roll = rng();
      const kind: ObstacleKind = roll < 0.42 ? "buoy" : roll < 0.62 ? "ring" : "barricade";
      return {
        obstacles: [{ kind, lane }],
        trailLanes: ALL_LANES.filter((l) => l !== lane),
        timeGap: [0.84, 1.0],
      };
    },
  },
  {
    name: "doubleBuoys",
    minDistance: 130,
    weight: 9,
    build(rng) {
      const safe = rInt(rng, LANES);
      return {
        obstacles: ALL_LANES.filter((l) => l !== safe).map((lane) => ({ kind: "buoy" as const, lane })),
        trailLanes: [safe],
        timeGap: [0.88, 1.04],
      };
    },
  },
  {
    name: "ringDuo",
    minDistance: 160,
    weight: 8,
    build(rng) {
      const safe = rInt(rng, LANES);
      return {
        obstacles: ALL_LANES.filter((l) => l !== safe).map((lane) => ({ kind: "ring" as const, lane })),
        trailLanes: [safe],
        timeGap: [0.86, 1.0],
      };
    },
  },
  {
    name: "mixedPair",
    minDistance: 190,
    weight: 10,
    build(rng) {
      const safe = rInt(rng, LANES);
      const blocked = ALL_LANES.filter((l) => l !== safe);
      const second: ObstacleKind = rng() < 0.55 ? "ring" : "barricade";
      return {
        obstacles: [
          { kind: "buoy", lane: blocked[0] },
          { kind: second, lane: blocked[1] },
        ],
        trailLanes: [safe],
        timeGap: [0.88, 1.02],
      };
    },
  },
  {
    name: "barricadeDouble",
    minDistance: 280,
    weight: 7,
    build(rng) {
      const safe = rInt(rng, LANES);
      return {
        obstacles: ALL_LANES.filter((l) => l !== safe).map((lane) => ({ kind: "barricade" as const, lane })),
        trailLanes: [safe],
        timeGap: [0.92, 1.06],
      };
    },
  },
  {
    name: "ringCorridor",
    minDistance: 420,
    weight: 6,
    fullRow: true,
    build(rng) {
      const lane = rInt(rng, LANES);
      const side: ObstacleKind = rng() < 0.5 ? "ring" : "barricade";
      return {
        obstacles: ALL_LANES.map((l) => ({ kind: l === lane ? "ring" : side, lane: l })),
        arcLane: lane,
        timeGap: [1.0, 1.12],
      };
    },
  },
  {
    name: "ringRow",
    minDistance: 150,
    weight: 7,
    fullRow: true,
    build(rng) {
      const lane = rInt(rng, LANES);
      return {
        obstacles: ALL_LANES.map((l) => ({ kind: "ring" as const, lane: l })),
        arcLane: lane,
        timeGap: [1.0, 1.12],
      };
    },
  },
  {
    name: "jumpCorridor",
    minDistance: 360,
    weight: 8,
    fullRow: true,
    build() {
      return {
        obstacles: [
          { kind: "buoy", lane: 0 },
          { kind: "ring", lane: 1 },
          { kind: "buoy", lane: 2 },
        ],
        arcLane: 1,
        timeGap: [1.02, 1.14],
      };
    },
  },
  {
    name: "fullBarricade",
    minDistance: 560,
    weight: 6,
    fullRow: true,
    build() {
      return {
        obstacles: ALL_LANES.map((l) => ({ kind: "barricade" as const, lane: l })),
        arcLane: 1,
        timeGap: [1.1, 1.22],
      };
    },
  },
];

const ARC_OFFSETS = [3.6, 1.8, 0, -1.8, -3.6];
const ARC_HEIGHTS = [1.5, 2.1, 2.3, 2.1, 1.5];
const DUCK_CHANCE = 0.1;

function buildArc(lane: number): SpawnPickup[] {
  return ARC_OFFSETS.map((zOff, i) => ({
    kind: "starfish" as const,
    lane,
    zOff,
    y: ARC_HEIGHTS[i],
  }));
}

function buildTrail(lanes: number[], gap: number, rng: () => number, allowDuck: boolean): SpawnPickup[] {
  const lane = pick(rng, lanes);
  const count = Math.max(3, Math.min(8, Math.floor((gap - 5.6) / 1.7) + 1));
  const out: SpawnPickup[] = [];
  const duckAt = allowDuck && rng() < DUCK_CHANCE ? 1 + rInt(rng, Math.max(1, count - 2)) : -1;
  for (let i = 0; i < count; i += 1) {
    const duck = i === duckAt;
    out.push({
      kind: duck ? "duck" : "starfish",
      lane,
      zOff: -2.4 - i * 1.7,
      y: duck ? 1.12 : 1.02,
    });
  }
  return out;
}

const TUTORIAL_GAP = [16, 15, 15.5];

function tutorialRow(rowIndex: number, speed: number): SpawnRowResult | null {
  if (rowIndex > 2) return null;
  // 前 3 行固定教学：圆环（跳）→ 浮标（转向）→ 路障（绕开 / 起跳）
  const plans: Array<{ obstacles: SpawnObstacle[]; pickups: SpawnPickup[]; pattern: string; fullRow: boolean }> = [
    {
      obstacles: [{ kind: "ring", lane: 1 }],
      pickups: buildArc(1),
      pattern: "tutorialRing",
      fullRow: false,
    },
    {
      obstacles: [{ kind: "buoy", lane: 1 }],
      pickups: buildTrail([0], TUTORIAL_GAP[1], mulberry32(7), false),
      pattern: "tutorialBuoy",
      fullRow: false,
    },
    {
      obstacles: [{ kind: "barricade", lane: 2 }],
      pickups: buildTrail([0], TUTORIAL_GAP[2], mulberry32(11), false),
      pattern: "tutorialBarricade",
      fullRow: false,
    },
  ];
  const p = plans[rowIndex];
  const gap = Math.max(TUTORIAL_GAP[rowIndex], speed * 0.72 + 2);
  return { ...p, gap };
}

/** 生成第 rowIndex 行（0 起）。同一种子 + 相同参数输出完全一致。 */
export function generateRow(ctx: RowContext): SpawnRowResult {
  const tut = tutorialRow(ctx.rowIndex, ctx.speed);
  if (tut) return tut;

  const dist = ctx.arrivalDistance;
  const candidates = PATTERNS.filter((p) => dist >= p.minDistance);
  let pool = candidates;
  if (ctx.prevPattern && FULL_ROW_PATTERNS.has(ctx.prevPattern)) {
    const nonFull = candidates.filter((p) => !FULL_ROW_PATTERNS.has(p.name));
    if (nonFull.length > 0) pool = nonFull;
  }
  let total = 0;
  for (const p of pool) total += p.weight;
  let roll = ctx.rng() * total;
  let chosen = pool[pool.length - 1];
  for (const p of pool) {
    roll -= p.weight;
    if (roll <= 0) {
      chosen = p;
      break;
    }
  }

  const plan = chosen.build(ctx.rng);
  const tg = plan.timeGap[0] + ctx.rng() * (plan.timeGap[1] - plan.timeGap[0]);
  const gap = Math.max(12.5, Math.min(38, ctx.speed * tg + 1.8));
  const allowDuck = dist >= 130 && !plan.arcLane;
  const pickups = plan.arcLane !== undefined
    ? buildArc(plan.arcLane)
    : buildTrail(plan.trailLanes ?? [1], gap, ctx.rng, allowDuck);

  return {
    obstacles: plan.obstacles.map((o) => ({ ...o })),
    pickups,
    gap,
    pattern: chosen.name,
    fullRow: !!chosen.fullRow,
  };
}
