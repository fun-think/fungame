/** 自动试玩机器人：只通过合法输入（engine.action）操作，用于单测 / QA 长局回归与调试自动演示。 */
import { GRAVITY, JUMP_BUFFER, OBSTACLE_SPECS, PLAYER_HALF_D, PLAYER_HALF_W } from "./constants";
import type { SplashEngine } from "./engine";
import type { Action, ObstacleEntity, PlayerState } from "./types";

const LOOKAHEAD_TIME = 1.35;
const JUMP_LEAD = 0.44;
const LANE_JUMPABLE_COST = 0.55;
const BUOY_COST = 2.2;
/** 落地瞬间正好撞上障碍的车道惩罚（空中变道时要避开「一落地就吃障碍」的车道） */
const LANDING_TRAP_COST = 3.4;
/** 非当前车道在 0.38 s 内就有障碍到达：来不及变道并起跳，视为不可进入 */
const ENTER_BLOCK_LEAD = 0.38;
const ENTER_BLOCK_COST = 12;

/** 当前抛物线还剩多久落地（落地瞬间额外起跳时考虑） */
function timeToLand(p: PlayerState): number {
  if (p.grounded) return 0;
  const disc = Math.sqrt(Math.max(0, p.vy * p.vy + 2 * GRAVITY * Math.max(0, p.y)));
  return Math.max(0, (p.vy + disc) / GRAVITY);
}

function nearestObstacle(e: SplashEngine, lane: number, horizonZ: number): ObstacleEntity | null {
  let best: ObstacleEntity | null = null;
  for (const o of e.obstacles) {
    if (o.hit || o.lane !== lane) continue;
    if (o.z < -horizonZ) continue;
    // 已经完全擦身而过的障碍不再参与选道
    if (o.z > OBSTACLE_SPECS[o.kind].halfD + PLAYER_HALF_D) continue;
    if (!best || o.z > best.z) best = o;
  }
  return best;
}

function laneCost(e: SplashEngine, lane: number, horizonZ: number, speed: number, tLand: number, isCurrent: boolean): number {
  const o = nearestObstacle(e, lane, horizonZ);
  let cost = 0;
  if (o) {
    const spec = OBSTACLE_SPECS[o.kind];
    const lead = -o.z - spec.halfD; // 距进入接触还有多少米（负值 = 正重叠）
    const t = Math.max(0, lead / speed);
    if (!isCurrent && lead < speed * ENTER_BLOCK_LEAD) cost += ENTER_BLOCK_COST;
    if (o.kind === "buoy") cost += BUOY_COST - t * 0.45;
    else cost += LANE_JUMPABLE_COST - t * 0.2 + Math.max(0, 0.35 - t) * 0.6;
  }
  // 空中时：若某条车道有障碍恰好在落地前后到达，给该车道加高额惩罚
  if (!e.player.grounded) {
    for (const ob of e.obstacles) {
      if (ob.hit || ob.lane !== lane) continue;
      if (ob.z < -horizonZ || ob.z > 1.2) continue;
      const tc = -ob.z / speed;
      if (tc >= tLand - 0.07 && tc <= tLand + 0.34) {
        cost += LANDING_TRAP_COST;
        break;
      }
    }
  }
  // 附近海星轻微加分（在同等安全度下顺路吃星）
  let stars = 0;
  for (const p of e.pickups) {
    if (p.taken || p.lane !== lane || p.z > 0 || p.z < -Math.min(horizonZ, 12)) continue;
    if (p.y < 1.4) stars += 1;
  }
  return cost - Math.min(stars, 5) * 0.035;
}

export function decideBot(e: SplashEngine): Action | null {
  if (e.status !== "playing") return null;
  const p = e.player;
  const speed = e.speed;
  const horizonZ = Math.max(14, speed * LOOKAHEAD_TIME);
  const tLand = timeToLand(p);

  // 1) 选道：当前道与相邻道中挑代价最低（更安全）的
  const costs = [0, 1, 2].map((lane) => laneCost(e, lane, horizonZ, speed, tLand, lane === p.lane));
  const current = p.lane;
  let bestLane = current;
  let bestCost = costs[current] - 0.14; // 当前道有轻微惯性加权，避免无意义来回摆
  for (const lane of [current - 1, current + 1]) {
    if (lane < 0 || lane > 2) continue;
    if (costs[lane] < bestCost) {
      bestLane = lane;
      bestCost = costs[lane];
    }
  }
  if (bestLane < current) return "left";
  if (bestLane > current) return "right";

  // 2) 起跳 / 空中预输入
  if (p.grounded) {
    for (const o of e.obstacles) {
      if (o.hit) continue;
      const spec = OBSTACLE_SPECS[o.kind];
      if (o.z > spec.halfD + PLAYER_HALF_D) continue; // 已经完全擦身而过，别为它惊慌起跳
      if (Math.abs(o.x - p.x) > PLAYER_HALF_W + spec.halfW + 0.04) continue;
      const tCenter = -o.z / speed;
      // 在接触前 0.44 s 内起跳；若已压线也立刻补跳
      if (tCenter <= JUMP_LEAD && tCenter > -0.45) return "jump";
    }
  } else {
    // 空中：若落地后立刻就需要起跳，提前按跳把 0.14 s 输入缓冲留给落地瞬间
    for (const o of e.obstacles) {
      if (o.hit) continue;
      const spec = OBSTACLE_SPECS[o.kind];
      if (o.z > spec.halfD + PLAYER_HALF_D) continue;
      if (Math.abs(o.x - p.x) > PLAYER_HALF_W + spec.halfW + 0.04) continue;
      const tCenter = -o.z / speed;
      const idealJumpAt = tCenter - 0.42;
      if (idealJumpAt <= tLand + 0.02 && idealJumpAt >= tLand - JUMP_BUFFER + 0.02 && tCenter > tLand - 0.02) return "jump";
    }
  }
  return null;
}
