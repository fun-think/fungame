/** 卡丁车驾驶物理：漂移蓄力、mini-turbo、跳台/滑翔翼、特技、金币极速与道具状态。 */
import type { CharacterDef } from "./types";
import type { ItemId } from "./items";

export interface DriveInput {
  throttle: number;
  brake: boolean;
  steer: number;
  drift: boolean;
  driftPressed: boolean;
  itemPressed: boolean;
}

export interface StepContext {
  ccSpeed: number;
  curv: number;
  anti: boolean;
  halfWidth: number;
  maxLat: number;
}

export type SimEventType =
  | "driftStart"
  | "driftBoost"
  | "driftTierUp"
  | "trick"
  | "trickBoost"
  | "land"
  | "wall"
  | "ramp"
  | "boostPad"
  | "coin"
  | "box"
  | "itemGet"
  | "itemUse"
  | "hit"
  | "starStart"
  | "boltStrike"
  | "horn"
  | "meteorExplode"
  | "lap"
  | "finish"
  | "bump"
  | "overtake"
  | "rocketStart";

export interface SimEvent {
  type: SimEventType;
  racer?: number;
  other?: number;
  kind?: string;
  tier?: number;
  item?: ItemId;
  value?: number;
  time?: number;
  place?: number;
  lap?: number;
  x?: number;
  dist?: number;
  glider?: boolean;
  anti?: boolean;
}

export interface RacerState {
  idx: number;
  id: string;
  charId: string;
  name: string;
  isPlayer: boolean;
  color: string;

  /* 运动学（赛道空间） */
  dist: number;
  x: number;
  vx: number;
  speed: number;
  steer: number;

  /* 腾空 */
  yOff: number;
  vy: number;
  airborne: boolean;
  glider: boolean;
  gliderPending: boolean;
  airTime: number;
  trickDone: boolean;
  trickT: number;
  trickDir: number;

  /* 漂移 */
  drifting: boolean;
  driftDir: -1 | 0 | 1;
  driftCharge: number;
  driftT: number;
  driftTier: number;
  hopT: number;
  driftCountForBoost: number;

  /* 状态计时 */
  boostTime: number;
  boostMul: number;
  starTime: number;
  shockTime: number;
  spinTime: number;
  spinT: number;
  invuln: number;
  itemUseCool: number;
  bumpCooldown: number;
  wallCool: number;

  /* 金币与道具 */
  coins: number;
  item: ItemId | null;
  itemCount: number;
  roulette: number;
  rollItem: ItemId | null;
  rouletteAcc: number;

  /* 圈数 */
  lap: number;
  nextLapAt: number;
  lapStart: number;
  lastLap: number;
  bestLap: number;
  lapTimes: number[];
  finished: boolean;
  finishTime: number;
  place: number;
  finishOrder: number;

  /* 环境 */
  inAnti: boolean;
  offRoad: boolean;
  wrongWay: number;

  /* 能力修正 */
  speedMul: number;
  accelMul: number;
  handlingMul: number;
  driftMul: number;
  weightMul: number;

  /* 统计 */
  drifts: number;
  tricks: number;
  hits: number;
  topSpeed: number;
  coinsTotal: number;
  wallHits: number;
  distanceTotal: number;

  /* AI */
  aiSkill: number;
  aiLane: number;
  aiLaneTarget: number;
  aiTimer: number;
  aiItemT: number;
  aiDriftHold: number;
  aiDriftDir: -1 | 0 | 1;
  aiTrickAt: number;
  aiStuck: number;

  /* 视觉辅助 */
  antiBlend: number;
}

export const MAX_COINS = 10;
export const COIN_SPEED_BONUS = 0.006;
export const STEER_SPEED = 8.4;
export const DRIFT_STEER_IN = 7.0;
export const DRIFT_STEER_OUT = 5.2;
export const CENTRIFUGAL = 0.16;
export const GRAVITY = 27;
export const GLIDER_GRAVITY = 7.5;
export const GLIDER_FALL_CAP = 2.4;
export const RAMP_VY = 7.6;
export const GLIDER_VY = 6.6;
export const OFFROAD_TOP = 0.5;
export const ANTI_TOP = 1.035;
export const SHOCK_TOP = 0.55;
export const DRIFT_TIERS = [0, 0.75, 1.55, 2.6] as const;
export const DRIFT_BOOST_TIME = [0, 0.55, 0.95, 1.45] as const;
export const DRIFT_BOOST_MUL = [0, 1.2, 1.27, 1.36] as const;
export const MUSHROOM_TIME = 1.3;
export const MUSHROOM_MUL = 1.46;
export const TRICK_TIME = 0.95;
export const TRICK_MUL = 1.3;
export const STAR_TIME = 7.5;
export const STAR_MUL = 1.12;
export const SPIN_TIME = 1.25;
export const SHOCK_TIME = 3.2;
export const TRICK_DURATION = 0.55;

export function makeInput(): DriveInput {
  return { throttle: 0, brake: false, steer: 0, drift: false, driftPressed: false, itemPressed: false };
}

export interface RacerInit {
  idx: number;
  char: CharacterDef;
  isPlayer: boolean;
  dist: number;
  x: number;
  aiSkill?: number;
  speedMul?: number;
}

export function createRacer(init: RacerInit): RacerState {
  const c = init.char;
  return {
    idx: init.idx,
    id: c.id,
    charId: c.id,
    name: c.name,
    isPlayer: init.isPlayer,
    color: c.body,
    dist: init.dist,
    x: init.x,
    vx: 0,
    speed: 0,
    steer: 0,
    yOff: 0,
    vy: 0,
    airborne: false,
    glider: false,
    gliderPending: false,
    airTime: 0,
    trickDone: false,
    trickT: 0,
    trickDir: 1,
    drifting: false,
    driftDir: 0,
    driftCharge: 0,
    driftT: 0,
    driftTier: 0,
    hopT: 0,
    driftCountForBoost: 0,
    boostTime: 0,
    boostMul: 1,
    starTime: 0,
    shockTime: 0,
    spinTime: 0,
    spinT: 0,
    invuln: 0,
    itemUseCool: 0,
    bumpCooldown: 0,
    wallCool: 0,
    coins: 0,
    item: null,
    itemCount: 0,
    roulette: 0,
    rollItem: null,
    rouletteAcc: 0,
    lap: 0,
    nextLapAt: 0,
    lapStart: 0,
    lastLap: 0,
    bestLap: 0,
    lapTimes: [],
    finished: false,
    finishTime: 0,
    place: 0,
    finishOrder: 0,
    inAnti: false,
    offRoad: false,
    wrongWay: 0,
    speedMul: init.speedMul ?? c.mods.speed,
    accelMul: c.mods.accel,
    handlingMul: c.mods.handling,
    driftMul: c.mods.drift,
    weightMul: c.mods.weight,
    drifts: 0,
    tricks: 0,
    hits: 0,
    topSpeed: 0,
    coinsTotal: 0,
    wallHits: 0,
    distanceTotal: 0,
    aiSkill: init.aiSkill ?? 0.8,
    aiLane: 0,
    aiLaneTarget: 0,
    aiTimer: 0,
    aiItemT: 0,
    aiDriftHold: 0,
    aiDriftDir: 0,
    aiTrickAt: 0,
    aiStuck: 0,
    antiBlend: 0,
  };
}

export function grantBoost(r: RacerState, time: number, mul: number): void {
  r.boostTime = Math.max(r.boostTime, time);
  r.boostMul = Math.max(r.boostTime > 0 ? r.boostMul : 1, mul);
  r.speed += 4.5;
}

export function cancelDrift(r: RacerState): void {
  r.drifting = false;
  r.driftDir = 0;
  r.driftCharge = 0;
  r.driftT = 0;
  r.driftTier = 0;
}

export function launchKart(r: RacerState, glider: boolean, events: SimEvent[]): void {
  if (r.airborne) return;
  cancelDrift(r);
  r.airborne = true;
  r.glider = false;
  r.gliderPending = glider;
  r.vy = glider ? GLIDER_VY : RAMP_VY;
  r.airTime = 0;
  r.trickDone = false;
  r.trickT = 0;
  r.trickDir = r.x > 0 ? -1 : 1;
  r.hopT = 0;
  events.push({ type: "ramp", racer: r.idx, glider });
}

/** 命中转圈：取消漂移/加速，掉落金币，退出无敌（除非处于无敌星） */
export function spinOut(r: RacerState, duration = SPIN_TIME): boolean {
  if (r.starTime > 0 || r.invuln > 0 || r.finished) return false;
  cancelDrift(r);
  r.spinTime = Math.max(r.spinTime, duration);
  r.spinT = 0;
  r.boostTime = 0;
  r.boostMul = 1;
  r.coins = Math.max(0, r.coins - 3);
  r.item = null;
  r.itemCount = 0;
  r.roulette = 0;
  r.rollItem = null;
  r.invuln = Math.max(r.invuln, duration + 0.7);
  r.speed = Math.min(r.speed, r.speed * 0.4);
  r.vx *= 0.2;
  r.hits += 1;
  return true;
}

/** 松开漂移时结算 mini-turbo 等级 */
export function settleDrift(r: RacerState, events: SimEvent[]): void {
  const tier = driftTierFor(r.driftCharge);
  if (tier > 0) {
    grantBoost(r, DRIFT_BOOST_TIME[tier], DRIFT_BOOST_MUL[tier]);
    r.drifts += 1;
    events.push({ type: "driftBoost", racer: r.idx, tier });
  }
  cancelDrift(r);
}

export function driftTierFor(charge: number): number {
  if (charge >= DRIFT_TIERS[3]) return 3;
  if (charge >= DRIFT_TIERS[2]) return 2;
  if (charge >= DRIFT_TIERS[1]) return 1;
  return 0;
}

export function currentTopSpeed(r: RacerState, ctx: StepContext): number {
  const base = ctx.ccSpeed * r.speedMul * (1 + Math.min(MAX_COINS, r.coins) * COIN_SPEED_BONUS);
  let top = base;
  if (r.starTime > 0) top *= STAR_MUL;
  if (ctx.anti && !r.airborne) top *= ANTI_TOP;
  if (r.shockTime > 0) top *= SHOCK_TOP;
  if (r.offRoad && !ctx.anti && r.boostTime <= 0 && r.starTime <= 0 && !r.airborne) top *= OFFROAD_TOP;
  if (r.drifting) top *= 1.03;
  if (r.airborne) top = Math.max(top, base * 0.96);
  if (r.boostTime > 0) top = Math.max(top, base * r.boostMul);
  return top;
}

export function stepKart(r: RacerState, input: DriveInput, ctx: StepContext, dt: number, events: SimEvent[]): void {
  /* 计时器 */
  r.itemUseCool = Math.max(0, r.itemUseCool - dt);
  r.bumpCooldown = Math.max(0, r.bumpCooldown - dt);
  r.wallCool = Math.max(0, r.wallCool - dt);
  r.invuln = Math.max(0, r.invuln - dt);
  r.hopT = Math.max(0, r.hopT - dt);
  if (r.starTime > 0) r.starTime = Math.max(0, r.starTime - dt);
  if (r.shockTime > 0) r.shockTime = Math.max(0, r.shockTime - dt);
  if (r.boostTime > 0) {
    r.boostTime -= dt;
    if (r.boostTime <= 0) {
      r.boostTime = 0;
      r.boostMul = 1;
    }
  }
  const spinning = r.spinTime > 0;
  if (spinning) {
    r.spinTime = Math.max(0, r.spinTime - dt);
    r.spinT += dt;
  }
  if (r.trickT > 0) r.trickT = Math.max(0, r.trickT - dt);

  r.inAnti = ctx.anti;
  r.antiBlend += ((ctx.anti && !r.airborne ? 1 : 0) - r.antiBlend) * Math.min(1, dt * 7);

  const steerTarget = spinning ? 0 : clamp(input.steer, -1, 1);
  const steerK = 1 - Math.exp(-(spinning ? 4 : 15) * dt);
  r.steer += (steerTarget - r.steer) * steerK;
  const st = spinning ? 0 : clamp(input.steer, -1, 1);

  /* 离地 / 落地 */
  if (r.airborne) {
    r.airTime += dt;
    if (r.gliderPending && !r.glider && (r.vy < 2.4 || r.airTime > 0.3)) {
      r.glider = true;
      r.gliderPending = false;
    }
    const g = r.glider ? GLIDER_GRAVITY : GRAVITY;
    r.vy -= g * dt;
    if (r.glider && r.vy < -GLIDER_FALL_CAP) r.vy = -GLIDER_FALL_CAP;
    r.yOff += r.vy * dt;
    if (r.yOff <= 0 && r.vy < 0) {
      r.yOff = 0;
      r.vy = 0;
      r.airborne = false;
      r.glider = false;
      r.gliderPending = false;
      const hadTrick = r.trickDone;
      r.airTime = 0;
      r.trickDone = false;
      r.trickT = 0;
      if (hadTrick) {
        grantBoost(r, TRICK_TIME, TRICK_MUL);
        r.tricks += 1;
        events.push({ type: "trickBoost", racer: r.idx });
      }
      events.push({ type: "land", racer: r.idx, value: hadTrick ? 1 : 0 });
    }
  }

  /* 漂移状态机 */
  if (r.airborne) {
    if (input.driftPressed && !r.trickDone && r.airTime > 0.04 && !spinning) {
      r.trickDone = true;
      r.trickT = TRICK_DURATION;
      r.trickDir = r.x > 1 ? -1 : 1;
      events.push({ type: "trick", racer: r.idx });
    }
    if (r.drifting) cancelDrift(r);
  } else if (!spinning) {
    if (!r.drifting) {
      if (input.driftPressed) {
        r.hopT = 0.22;
        if (Math.abs(st) > 0.25 && r.speed > 7) {
          r.drifting = true;
          r.driftDir = st > 0 ? 1 : -1;
          r.driftCharge = 0;
          r.driftT = 0;
          r.driftTier = 0;
          events.push({ type: "driftStart", racer: r.idx });
        }
      }
    } else if (!input.drift || r.speed < 5) {
      settleDrift(r, events);
    } else {
      r.driftT += dt;
      const before = driftTierFor(r.driftCharge);
      r.driftCharge += dt * r.driftMul;
      const after = driftTierFor(r.driftCharge);
      r.driftTier = after;
      if (after > before) events.push({ type: "driftTierUp", racer: r.idx, tier: after });
    }
  }

  /* 横向运动 */
  let targetVx = 0;
  if (r.airborne) {
    targetVx = st * 5.0 * r.handlingMul;
    r.vx += (targetVx - r.vx) * (1 - Math.exp(-3.4 * dt));
  } else if (r.drifting && !spinning) {
    const dir = r.driftDir;
    const rel = st * dir;
    targetVx = dir * (rel >= 0 ? rel * DRIFT_STEER_IN * r.handlingMul : rel * DRIFT_STEER_OUT * r.handlingMul);
    r.vx += (targetVx - r.vx) * (1 - Math.exp(-5.6 * dt));
  } else {
    targetVx = st * STEER_SPEED * r.handlingMul;
    const resp = spinning ? 0.8 : 10.5;
    r.vx += (targetVx - r.vx) * (1 - Math.exp(-resp * dt));
  }
  if (!r.airborne) {
    // 弯道离心力：向弯外推（向弯心曲率的反方向）
    const antiScale = ctx.anti ? 0.65 : 1;
    r.vx -= ctx.curv * r.speed * r.speed * CENTRIFUGAL * antiScale * dt;
  }

  /* 离路判定 */
  const offRoadNow = !r.airborne && Math.abs(r.x) > ctx.halfWidth + 0.03;
  if (offRoadNow && r.drifting && !ctx.anti && r.boostTime <= 0) {
    cancelDrift(r);
  }
  r.offRoad = offRoadNow;

  /* 纵向速度 */
  const top = currentTopSpeed(r, ctx);
  if (spinning) {
    const floor = ctx.ccSpeed * 0.16;
    r.speed = Math.max(floor, r.speed - 34 * dt);
  } else if (input.brake) {
    r.speed = Math.max(0, r.speed - 36 * dt);
  } else if (r.airborne) {
    const airTop = Math.max(top, r.speed - 0.5 * dt);
    r.speed += (airTop - r.speed) * Math.min(1, 1.5 * dt);
  } else if (input.throttle > 0.01) {
    if (r.speed < top) {
      const ratio = r.speed / Math.max(1, top);
      const accel = 14.5 * r.accelMul * input.throttle * (1.18 - 0.62 * ratio);
      r.speed = Math.min(top, r.speed + accel * dt);
      if (r.boostTime > 0) r.speed = Math.min(top, r.speed + 16 * dt);
    } else {
      r.speed = Math.max(top, r.speed - (5 + (r.speed - top) * 2.2) * dt);
    }
  } else {
    r.speed = Math.max(0, r.speed - 7 * dt);
    if (r.speed > top) r.speed = Math.max(top, r.speed - 8 * dt);
  }

  /* 位置推进 */
  const prevDist = r.dist;
  r.dist += r.speed * dt;
  r.x += r.vx * dt;
  r.distanceTotal += r.dist - prevDist;

  /* 边界墙 */
  if (r.x > ctx.maxLat) {
    r.x = ctx.maxLat;
    handleWall(r, ctx, events, 1);
  } else if (r.x < -ctx.maxLat) {
    r.x = -ctx.maxLat;
    handleWall(r, ctx, events, -1);
  }

  /* 状态 */
  if (r.speed > r.topSpeed) r.topSpeed = r.speed;
  if (r.speed < 2 && !spinning && r.roulette <= 0) r.wrongWay = Math.min(1, r.wrongWay + dt * 0.5);
  else r.wrongWay = Math.max(0, r.wrongWay - dt * 2);
}

function handleWall(r: RacerState, ctx: StepContext, events: SimEvent[], side: 1 | -1): void {
  const vx = r.vx;
  const outward = vx * side;
  if (outward <= 0) return;
  const bounce = ctx.anti ? 0.48 : 0.22;
  r.vx = -vx * bounce;
  if (r.wallCool <= 0) {
    const strength = Math.min(1, outward / 9);
    if (outward > 1.6) {
      r.speed *= ctx.anti ? 0.97 : 0.9;
      r.wallHits += 1;
      events.push({ type: "wall", racer: r.idx, value: strength, anti: ctx.anti });
    }
    r.wallCool = 0.18;
  }
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}
