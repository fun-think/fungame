/** AI 车手：走线、超车、躲陷阱、漂移过弯与道具使用。所有状态保存在 RacerState.ai* 字段，纯函数式推进。 */
import type { ItemId } from "./items";
import {
  CENTRIFUGAL,
  STEER_SPEED,
  clamp,
  makeInput,
  type DriveInput,
  type RacerState,
} from "./physics";
import { curvatureAhead, mod, type TrackRuntime } from "./spline";

export interface AiHazard {
  dist: number;
  x: number;
}

export function aiInput(
  r: RacerState,
  tr: TrackRuntime,
  racers: RacerState[],
  dt: number,
  rng: () => number,
  hazards: AiHazard[] = [],
  raceDist?: number,
): DriveInput {
  const input = makeInput();
  input.throttle = 1;
  // 引擎可传入"当前比赛有效里程之和"用于修正被套圈车辆的相对位置，这里默认用 dist 差
  void raceDist;

  r.aiTimer -= dt;
  r.aiDriftHold -= dt;

  if (r.spinTime > 0 || r.finished) {
    input.steer = 0;
    input.drift = r.drifting;
    return input;
  }

  /* ---------------- 走线 ---------------- */
  const hw = tr.halfWidth;
  const kNear = curvatureAhead(tr, r.dist, 20, 2);
  const kMid = curvatureAhead(tr, r.dist, 34, 8);
  const kFar = curvatureAhead(tr, r.dist, 52, 16);

  // 弯心一侧（curv>0 右弯 → 靠右 +x）
  let lane = clamp(kMid * 105, -1, 1) * (hw * 0.5);
  // 轻微个性摆动（直道上更明显）
  const wander = Math.sin(r.dist * 0.015 + r.idx * 1.9) * 0.65 * clamp(1 - Math.abs(kMid) * 45, 0, 1);
  lane += wander;

  // 超车 / 避让前车
  let overtake = 0;
  for (const o of racers) {
    if (o.idx === r.idx) continue;
    const gap = o.dist - r.dist;
    if (gap > 0.8 && gap < 10) {
      const lateral = o.x - lane;
      if (Math.abs(lateral) < 2.3) {
        // 从空间更大的一侧绕过
        const side = o.x > 0 ? -1 : 1;
        const alt = side < 0 && o.x < -hw * 0.45 ? 1 : side;
        overtake = clamp(o.x + alt * 3.2, -hw * 0.82, hw * 0.82);
      }
    } else if (gap <= 0.8 && gap > -4.5) {
      // 并排：保持距离避免挤碰
      const d = r.x - o.x;
      if (Math.abs(d) < 1.9) {
        overtake = clamp(r.x + (d >= 0 ? 1 : -1) * 1.5, -hw * 0.84, hw * 0.84);
      }
    }
  }
  if (overtake !== 0) lane = lane * 0.35 + overtake * 0.65;

  // 躲开前方的果冻陷阱
  for (const hz of hazards) {
    const gap = hz.dist - r.dist;
    if (gap > -1 && gap < 15 && Math.abs(hz.x - lane) < 2.6) {
      const side = hz.x > 0 ? -1 : 1;
      lane = clamp(hz.x + side * 3.4, -hw * 0.84, hw * 0.84);
    }
  }

  // 偶尔主动去踩加速带 / 吃金币（高技巧 AI 更积极）
  if (r.aiSkill > 0.66) {
    for (const b of tr.boosts) {
      let gap = b.s - mod(r.dist, tr.length);
      if (gap < -tr.length / 2) gap += tr.length;
      if (gap > 6 && gap < 26 && Math.abs(kNear) < 0.018) {
        lane = clamp(b.x, -hw * 0.8, hw * 0.8);
        break;
      }
    }
  }

  lane = clamp(lane, -hw * 0.86, hw * 0.86);
  r.aiLane = r.aiLane + (lane - r.aiLane) * Math.min(1, dt * 3.5);
  r.aiLaneTarget = lane;

  /* ---------------- 漂移 ---------------- */
  let driftPressed = false;
  let driftHeld = false;

  if (r.airborne) {
    driftHeld = false;
    if (r.drifting) {
      // 腾空会取消漂移
    }
    if (!r.trickDone && r.airTime > 0.07 && r.aiSkill > 0.52) {
      driftPressed = true;
    }
  } else if (r.drifting) {
    driftHeld = true;
    r.aiDriftDir = r.driftDir;
    if (r.aiDriftHold <= 0 || kNear * r.driftDir < -0.006 || r.speed < 8) {
      driftHeld = false;
      r.aiDriftDir = 0;
      r.aiDriftHold = 0.55 + rng() * 0.5; // 冷却
    }
  } else {
    r.aiDriftDir = 0;
    const canDrift = r.aiSkill > 0.52 && r.speed > 15 && r.aiDriftHold <= 0;
    const wantDrift = Math.abs(kFar) > 0.018 + (1 - r.aiSkill) * 0.012;
    if (canDrift && wantDrift) {
      // 只往弯道内侧发起漂移，偶尔失误/放弃
      const dir: -1 | 1 = kFar > 0 ? 1 : -1;
      const chance = dt * (1.2 + r.aiSkill * 3.0);
      if (rng() < chance) {
        r.aiDriftDir = dir;
        r.aiDriftHold = 0.8 + r.aiSkill * 0.95 + rng() * 0.45;
        driftPressed = true;
        driftHeld = true;
      }
    }
  }

  /* ---------------- 转向 ---------------- */
  let steer = 0;
  const driftingNow = r.drifting || driftPressed;
  if (driftingNow) {
    const dir = r.drifting ? r.driftDir : r.aiDriftDir;
    const err = r.aiLane - r.x;
    if (err * dir > 0.35) {
      steer = dir * clamp(Math.abs(err) / 2.0, 0.4, 1);
    } else if (err * dir < -0.5) {
      steer = dir * -clamp(Math.abs(err) / 2.8, 0.3, 0.85);
    } else {
      steer = 0;
    }
    // 若预计会撞向外墙，提前向外修正
    if ((r.x > hw * 0.78 && r.vx > 0) || (r.x < -hw * 0.78 && r.vx < 0)) {
      steer = -Math.sign(r.x) * 0.9;
    }
  } else {
    const desiredVx = clamp((r.aiLane - r.x) * 2.3, -7.2, 7.2);
    const ff = kNear * r.speed * r.speed * CENTRIFUGAL * 0.012;
    steer = clamp((desiredVx - r.vx) / (STEER_SPEED * r.handlingMul) + ff, -1, 1);
  }
  input.steer = clamp(steer, -1, 1);
  input.drift = driftHeld;
  input.driftPressed = driftPressed;

  /* ---------------- 道具 ---------------- */
  if (r.item && r.itemUseCool <= 0 && r.roulette <= 0) {
    r.aiItemT -= dt;
    if (shouldUseItem(r, r.item, racers, kNear, tr, rng)) {
      input.itemPressed = true;
    }
  } else if (!r.item) {
    r.aiItemT = 0;
  }

  return input;
}

function shouldUseItem(
  r: RacerState,
  item: ItemId,
  racers: RacerState[],
  kNear: number,
  tr: TrackRuntime,
  rng: () => number,
): boolean {
  if (r.aiItemT > 0) return false;
  let ahead = 0;
  let aheadMin = Infinity;
  let behindMin = Infinity;
  let aheadAny = 0;
  let nearestSide = Infinity;
  for (const o of racers) {
    if (o.idx === r.idx) continue;
    const gap = o.dist - r.dist;
    if (gap > 0) {
      ahead++;
      aheadAny = Math.max(aheadAny, gap);
      if (gap < aheadMin) aheadMin = gap;
    } else if (gap < 0) {
      behindMin = Math.min(behindMin, -gap);
    }
    const ad = Math.abs(gap);
    if (ad < 9) nearestSide = Math.min(nearestSide, Math.hypot(gap, o.x - r.x));
  }
  const straight = Math.abs(kNear) < 0.014;
  switch (item) {
    case "mushroom":
    case "triple":
      return straight || r.aiItemT < -3;
    case "homing":
      return Number.isFinite(aheadMin) || r.aiItemT < -5;
    case "bouncer":
      return (Number.isFinite(aheadMin) && aheadMin < 55 && (straight || aheadMin < 16)) || r.aiItemT < -3;
    case "slick":
      return behindMin < 26 || r.aiItemT < -6;
    case "star":
      return true;
    case "bolt":
      return ahead > 0 || r.aiItemT < -2;
    case "horn":
      return nearestSide < 11 || r.aiItemT < -2.5;
    case "meteor":
      return r.aiItemT < -0.4 || (r.aiItemT < 0 && ahead > 0);
    default: {
      // 保底：随机短暂延迟后使用
      void rng;
      void tr;
      return r.aiItemT < -2;
    }
  }
}

/** 给 AI 道具设一个反应延迟（新拿到道具时调用） */
export function setAiItemDelay(r: RacerState, item: ItemId, rng: () => number): void {
  const base: Record<ItemId, number> = {
    mushroom: 0.4 + rng() * 1.4,
    triple: 0.4 + rng() * 1.2,
    homing: 0.35 + rng() * 0.9,
    bouncer: 0.5 + rng() * 1.4,
    slick: 0.4 + rng() * 1.2,
    star: 0.15 + rng() * 0.5,
    bolt: 0.35 + rng() * 1.1,
    horn: 0.3 + rng() * 0.8,
    meteor: 0.3 + rng() * 0.9,
  };
  const slow = 1.25 - r.aiSkill * 0.45;
  r.aiItemT = base[item] * slow;
}
