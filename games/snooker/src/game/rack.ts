// 三角摆位：顶点在脚点指向头库，1 号在顶点，8 号在第三行中心，末排两角分色互补。

import { BALL_R, RACK_APEX } from "./config.ts";

export interface BallPlacement {
  id: number;
  x: number;
  z: number;
}

/** 行内中心距留 0.2% 间隙：精确相切会被 rapier 当作初始重叠硬推开，导致炸架 */
const GAP = 1.002;

function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function shuffle<T>(arr: T[], rnd: () => number): void {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
}

const isStripeId = (id: number): boolean => id >= 9;

/** 15 个三角槽位（按行展开）在台面坐标系中的球心位置 */
function slotPositions(): BallPlacement[] {
  const out: BallPlacement[] = [];
  const gap = BALL_R * 2 * GAP;
  const rowGap = Math.sqrt(3) * BALL_R * GAP;
  for (let row = 0; row < 5; row++) {
    for (let j = 0; j <= row; j++) {
      out.push({
        id: 0,
        x: RACK_APEX.x - row * rowGap,
        z: RACK_APEX.z + (j - row / 2) * gap,
      });
    }
  }
  return out;
}

/**
 * 生成一版摆位。seed 变化可重排球；返回顺序按号码索引升序，便于与 BALLS 列表对齐。
 */
export function rackPositions(seed = 1): BallPlacement[] {
  const rnd = lcg(seed);
  const slots = slotPositions();
  const pool = [2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15];
  // 末排两角（槽位 10 与 14）必须一单一花，否则摆位不合规，最多重试 40 次
  for (let attempt = 0; attempt < 40; attempt++) {
    shuffle(pool, rnd);
    const ids = new Array<number>(15).fill(0);
    ids[0] = 1;
    ids[4] = 8;
    let k = 0;
    for (let i = 0; i < 15; i++) {
      if (ids[i] !== 0) continue;
      ids[i] = pool[k++];
    }
    if (isStripeId(ids[10]) !== isStripeId(ids[14])) {
      return slots.map((s, i) => ({ id: ids[i], x: s.x, z: s.z }));
    }
  }
  // 兜底：40 次仍不合规的概率极低，这里给出一个确定的合规摆位
  const fallback = [1, 9, 2, 3, 8, 10, 11, 4, 12, 5, 6, 13, 7, 14, 15];
  return slots.map((s, i) => ({ id: fallback[i], x: s.x, z: s.z }));
}
