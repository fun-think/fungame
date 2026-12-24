import { COIN_Y, type ObstacleKind } from "./constants.ts";

export interface RowObstacle {
  kind: ObstacleKind;
  lane: number;
}

export interface RowCoin {
  lane: number;
  y: number;
  z: number;
}

export interface SpawnRow {
  z: number;
  obstacles: RowObstacle[];
  coins: RowCoin[];
}

function shuffle<T>(items: T[], random: () => number): T[] {
  const result = items.slice();
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const swap = result[i];
    result[i] = result[j];
    result[j] = swap;
  }
  return result;
}

function addCoinLine(coins: RowCoin[], lane: number, z: number, random: () => number) {
  const count = 3 + Math.floor(random() * 3);
  for (let i = 0; i < count; i += 1) {
    coins.push({ lane, y: COIN_Y, z: z + (i - (count - 1) / 2) * 1.8 });
  }
}

/**
 * 生成一行关卡。最多阻塞两条车道，保证始终有一条可通行路线。
 * level 从 0 递增到 1，用于控制出现双障碍的概率。
 */
export function makeRow(z: number, random: () => number, level: number): SpawnRow {
  const laneOrder = shuffle([0, 1, 2], random);
  const obstacles: RowObstacle[] = [];
  const coins: RowCoin[] = [];

  if (random() < 0.16) {
    addCoinLine(coins, laneOrder[0], z, random);
    return { z, obstacles, coins };
  }

  const doubleBlock = level > 0.25 && random() < 0.25 + level * 0.35;
  const count = doubleBlock ? 2 : 1;

  for (let i = 0; i < count; i += 1) {
    const roll = random();
    let kind: ObstacleKind = "train";
    if (roll < 0.42) {
      kind = "barrier";
    } else if (roll < 0.78) {
      kind = "gate";
    }
    obstacles.push({ kind, lane: laneOrder[i] });
  }

  const blocked = new Set(obstacles.map((obstacle) => obstacle.lane));
  const freeLanes = laneOrder.filter((lane) => !blocked.has(lane));

  if (freeLanes.length > 0 && random() < 0.72) {
    const lane = freeLanes[Math.floor(random() * freeLanes.length)];
    addCoinLine(coins, lane, z, random);
  } else if (obstacles[0] && obstacles[0].kind === "barrier") {
    for (let i = 0; i < 3; i += 1) {
      coins.push({ lane: obstacles[0].lane, y: 1.7, z: z + (i - 1) * 1.6 });
    }
  }

  return { z, obstacles, coins };
}
