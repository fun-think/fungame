/** 单场比赛模拟：8 位车手、道具、金币、跳台、反重力、碰撞、圈数与名次（纯逻辑，可无渲染跑完整场比赛）。 */
import { aiInput, setAiItemDelay, type AiHazard } from "./ai";
import { CC_BY_VALUE, CHARACTERS, CHAR_BY_ID, PLACE_POINTS, SPEED_DISPLAY } from "./data";
import { rollItem, type ItemId } from "./items";
import {
  DRIFT_TIERS,
  MUSHROOM_MUL,
  MUSHROOM_TIME,
  SHOCK_TIME,
  STAR_MUL,
  STAR_TIME,
  SPIN_TIME,
  clamp,
  createRacer,
  grantBoost,
  launchKart,
  makeInput,
  spinOut,
  stepKart,
  type DriveInput,
  type RacerState,
  type SimEvent,
  type StepContext,
} from "./physics";
import {
  antiAt,
  curvatureAt,
  fracOf,
  type TrackRuntime,
} from "./spline";
import type { CcClass, HudRacer, HudSnapshot } from "./types";

export const RACER_COUNT = 8;
export const TOTAL_LAPS = 3;

export interface EngineConfig {
  tr: TrackRuntime;
  cc: CcClass;
  playerCharId: string;
  seed: number;
  /** 0..1，越高 AI 越快、越会漂移 */
  aiSkill: number;
  /** 调试 / 自动驾驶：玩家也由 AI 操控 */
  autoPlayer?: boolean;
}

export interface Projectile {
  id: number;
  kind: "homing" | "bouncer" | "meteor";
  owner: number;
  dist: number;
  x: number;
  vx: number;
  speed: number;
  target: number;
  life: number;
  bounces: number;
  age: number;
}

export interface Hazard {
  id: number;
  owner: number;
  dist: number;
  x: number;
  life: number;
  arm: number;
}

export interface BoxView {
  x: number;
  dist: number;
  active: boolean;
}

export interface CoinView {
  x: number;
  dist: number;
  active: boolean;
}

function makeRng(seed: number): () => number {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function crossing(prev: number, cur: number, s: number, L: number): boolean {
  if (cur <= prev) return false;
  const k = Math.ceil((prev - s) / L);
  const target = s + k * L;
  return target > prev && target <= cur;
}

export class RaceEngine {
  readonly tr: TrackRuntime;
  readonly cc: CcClass;
  readonly ccSpeed: number;
  readonly laps: number;
  readonly seed: number;
  autoPlayer: boolean;
  readonly racers: RacerState[] = [];
  readonly order: RacerState[] = [];
  readonly projectiles: Projectile[] = [];
  readonly hazards: Hazard[] = [];
  readonly boxT: number[] = [];
  readonly coinOn: boolean[] = [];
  readonly coinT: number[] = [];
  readonly events: SimEvent[] = [];

  raceTime = 0;
  started = false;
  playerFinished = false;
  allFinished = false;
  finishCounter = 0;
  readonly rng: () => number;
  private nextProjId = 1;
  private nextHazardId = 1;
  private readonly aiBaseMul: number[] = [];
  private fast = false;

  constructor(config: EngineConfig) {
    this.tr = config.tr;
    this.cc = config.cc;
    this.ccSpeed = CC_BY_VALUE[config.cc].maxSpeed;
    this.laps = config.tr.laps;
    this.seed = config.seed >>> 0 || 1;
    this.autoPlayer = config.autoPlayer ?? false;
    this.rng = makeRng(this.seed * 2654435761 + 97);
    this.boxT = new Array(this.tr.boxes.length).fill(0);
    this.coinOn = new Array(this.tr.coins.length).fill(true);
    this.coinT = new Array(this.tr.coins.length).fill(0);

    const playerChar = CHAR_BY_ID[config.playerCharId] ?? CHARACTERS[0];
    const aiChars = CHARACTERS.filter((c) => c.id !== playerChar.id);
    // 确定性洗牌 AI 发车位
    for (let i = aiChars.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [aiChars[i], aiChars[j]] = [aiChars[j], aiChars[i]];
    }
    const L = this.tr.length;
    const gridSlot = (slot: number): { dist: number; x: number } => {
      const row = Math.floor(slot / 2);
      const col = slot % 2;
      return { dist: -4.2 - row * 4.6 - col * 1.7, x: col === 0 ? 1.75 : -1.75 };
    };

    const baseAI = 0.86 + 0.14 * config.aiSkill + (config.tr.def.difficulty - 1) * 0.01;
    // 玩家槽位 0；AI 槽位 1..7，发车位 AI 占 0..6、玩家第 8 位发车
    const playerSlot = gridSlot(7);
    const player = createRacer({
      idx: 0,
      char: playerChar,
      isPlayer: true,
      dist: playerSlot.dist,
      x: playerSlot.x,
      aiSkill: config.aiSkill,
    });
    player.speedMul = playerChar.mods.speed;
    player.nextLapAt = L;
    // 自动玩家也使用 AI 能力
    if (this.autoPlayer) player.speedMul = baseAI * playerChar.mods.speed;
    this.racers.push(player);
    this.aiBaseMul.push(baseAI);
    aiChars.forEach((c, i) => {
      const slot = gridSlot(i);
      const r = createRacer({
        idx: i + 1,
        char: c,
        isPlayer: false,
        dist: slot.dist,
        x: slot.x,
        aiSkill: config.aiSkill,
      });
      r.speedMul = baseAI * c.mods.speed;
      r.aiLane = slot.x;
      r.aiLaneTarget = slot.x;
      r.nextLapAt = L;
      this.racers.push(r);
      this.aiBaseMul.push(baseAI);
    });
    this.order.push(...this.racers);
    this.recomputePlaces();
  }

  start(): void {
    this.started = true;
  }

  drainEvents(): SimEvent[] {
    const out = this.events.splice(0, this.events.length);
    return out;
  }

  update(dt: number, playerInput: DriveInput): void {
    if (!this.started || this.playerFinished) return;
    const step = 1 / 60;
    let remaining = Math.min(dt, 0.25);
    let first = true;
    while (remaining > 1e-6) {
      const h = Math.min(step, remaining);
      remaining -= h;
      let pin: DriveInput;
      if (first) {
        pin = playerInput;
        first = false;
      } else {
        pin = {
          throttle: playerInput.throttle,
          brake: playerInput.brake,
          steer: playerInput.steer,
          drift: playerInput.drift,
          driftPressed: false,
          itemPressed: false,
        };
      }
      this.tick(h, pin);
      if (this.playerFinished) break;
    }
  }

  private tick(dt: number, playerInput: DriveInput): void {
    this.raceTime += dt;

    const tr = this.tr;
    const L = tr.length;
    const ev = this.events;
    this.recomputePlaces();

    // 陷阱列表（供 AI 躲避）
    const aiHazards: AiHazard[] = this.hazards.map((h) => ({ dist: h.dist, x: h.x }));

    // 道具箱 / 金币恢复计时
    if (!this.fast) {
      for (let i = 0; i < this.boxT.length; i++) if (this.boxT[i] > 0) this.boxT[i] = Math.max(0, this.boxT[i] - dt);
      for (let i = 0; i < this.coinT.length; i++) {
        if (!this.coinOn[i]) {
          this.coinT[i] -= dt;
          if (this.coinT[i] <= 0) this.coinOn[i] = true;
        }
      }
    }

    const player = this.racers[0];
    const inputs: DriveInput[] = [];

    for (const r of this.racers) {
      // 橡皮筋：AI 相对玩家领先则略减速、落后则略加速
      if (!r.isPlayer) {
        const gap = r.dist - player.dist;
        let rubber = 1;
        if (gap > 22) rubber -= Math.min(0.055, ((gap - 22) / 110) * 0.055);
        else if (gap < -12) rubber += Math.min(0.06, ((-gap - 12) / 110) * 0.06);
        r.speedMul = this.aiBaseMul[r.idx] * CHAR_BY_ID[r.charId].mods.speed * rubber;
      }

      let input: DriveInput;
      if (r.isPlayer && !this.autoPlayer) {
        input = playerInput;
      } else {
        input = aiInput(r, tr, this.racers, dt, this.rng, aiHazards);
        if (r.isPlayer) {
          // 自动玩家：用橡皮筋不影响玩家（对手 AI 会围绕它调节），保持基准速度
          r.speedMul = this.aiBaseMul[0] * CHAR_BY_ID[r.charId].mods.speed * 1.02;
        }
      }
      inputs.push(input);

      if (input.itemPressed && r.item && r.roulette <= 0 && !r.finished) {
        this.useItem(r, ev);
      }

      const prevDist = r.dist;
      const ctx: StepContext = {
        ccSpeed: this.ccSpeed,
        curv: curvatureAt(tr, r.dist),
        anti: antiAt(tr, r.dist),
        halfWidth: tr.halfWidth,
        maxLat: tr.maxLat,
      };
      stepKart(r, input, ctx, dt, ev);

      // 道具轮盘完成
      if (r.roulette > 0) {
        r.roulette = Math.max(0, r.roulette - dt);
        if (r.roulette <= 0 && r.rollItem && !r.item) {
          r.item = r.rollItem;
          r.itemCount = r.item === "triple" ? 3 : 1;
          r.rollItem = null;
          if (!r.isPlayer) setAiItemDelay(r, r.item, this.rng);
          if (!this.fast) ev.push({ type: "itemGet", racer: r.idx, item: r.item });
        }
      }

      if (r.finished) continue;

      // 跳台
      if (!r.airborne && r.yOff <= 0 && r.spinTime <= 0) {
        for (const ramp of tr.ramps) {
          if (crossing(prevDist, r.dist, ramp.s, L)) {
            launchKart(r, ramp.glider, ev);
            break;
          }
        }
      }
      // 加速带
      if (!r.airborne && r.spinTime <= 0) {
        for (const b of tr.boosts) {
          if (crossing(prevDist, r.dist, b.s, L) && Math.abs(r.x - b.x) <= b.halfW + 0.35) {
            grantBoost(r, 1.05, 1.38);
            if (!this.fast) ev.push({ type: "boostPad", racer: r.idx, dist: b.s + Math.floor(r.dist / L) * L, x: b.x });
          }
        }
      }
      // 金币
      if (!r.airborne) {
        for (let ci = 0; ci < tr.coins.length; ci++) {
          if (!this.coinOn[ci]) continue;
          const c = tr.coins[ci];
          if (Math.abs(r.x - c.x) > 1.65) continue;
          if (crossing(prevDist, r.dist, c.s, L)) {
            this.coinOn[ci] = false;
            this.coinT[ci] = 9;
            r.coinsTotal += 1;
            if (r.coins < 10) r.coins += 1;
            if (!this.fast) ev.push({ type: "coin", racer: r.idx, x: c.x, dist: c.s + Math.floor(r.dist / L) * L, value: r.coins });
          }
        }
        // 道具箱
        for (let bi = 0; bi < tr.boxes.length; bi++) {
          if (this.boxT[bi] > 0) continue;
          const b = tr.boxes[bi];
          if (Math.abs(r.x - b.x) > 1.55) continue;
          if (crossing(prevDist, r.dist, b.s, L)) {
            this.boxT[bi] = 2.4;
            if (!this.fast) ev.push({ type: "box", racer: r.idx, x: b.x, dist: b.s + Math.floor(r.dist / L) * L });
            if (!r.item && r.roulette <= 0 && !r.rollItem) {
              r.rollItem = rollItem(r.place, this.racers.length, this.rng);
              r.roulette = 0.85;
              r.rouletteAcc = 0;
            }
          }
        }
      }

      // 圈数 / 完赛
      if (r.dist >= r.nextLapAt) {
        const lapTime = this.raceTime - r.lapStart;
        r.lapTimes.push(lapTime);
        r.lastLap = lapTime;
        const isBest = r.bestLap <= 0 || lapTime < r.bestLap;
        if (isBest) r.bestLap = lapTime;
        r.lap += 1;
        r.lapStart = this.raceTime;
        r.nextLapAt += L;
        if (!this.fast) ev.push({ type: "lap", racer: r.idx, lap: r.lap, time: lapTime, value: isBest ? 1 : 0 });
        if (r.lap >= this.laps) {
          r.finished = true;
          const over = r.dist - r.nextLapAt + L;
          r.finishTime = Math.max(0, this.raceTime - over / Math.max(4, r.speed));
          r.finishOrder = ++this.finishCounter;
          r.place = r.finishOrder;
          if (!this.fast) ev.push({ type: "finish", racer: r.idx, place: r.finishOrder, time: r.finishTime });
          if (r.isPlayer) this.playerFinished = true;
        }
      }
    }

    this.handleRacerCollisions(ev);
    this.updateProjectiles(dt, ev);
    this.updateHazards(dt, ev);
    this.recomputePlaces();

    if (this.racers.every((r) => r.finished)) this.allFinished = true;
  }

  /* ------------------------------------------------------------------ */
  /* 道具                                                                */
  /* ------------------------------------------------------------------ */

  private consume(r: RacerState): void {
    r.item = null;
    r.itemCount = 0;
    r.itemUseCool = 0.3;
  }

  private useItem(r: RacerState, ev: SimEvent[]): void {
    const item = r.item;
    if (!item || r.itemUseCool > 0 || r.roulette > 0 || r.spinTime > 0) return;
    const L = this.tr.length;
    if (!this.fast) ev.push({ type: "itemUse", racer: r.idx, item });
    switch (item) {
      case "mushroom":
        grantBoost(r, MUSHROOM_TIME, MUSHROOM_MUL);
        this.consume(r);
        break;
      case "triple":
        grantBoost(r, MUSHROOM_TIME * 0.92, MUSHROOM_MUL * 0.98);
        r.itemCount -= 1;
        if (r.itemCount <= 0) this.consume(r);
        else r.itemUseCool = 0.45;
        break;
      case "star":
        r.starTime = STAR_TIME;
        grantBoost(r, 0.5, 1.22);
        r.invuln = Math.max(r.invuln, 0.2);
        this.consume(r);
        if (!this.fast) ev.push({ type: "starStart", racer: r.idx });
        break;
      case "bolt": {
        this.consume(r);
        for (const o of this.racers) {
          if (o.idx === r.idx || o.finished) continue;
          if (this.applyHit(o, r.idx, "bolt", 1.45, ev)) {
            o.shockTime = Math.max(o.shockTime, SHOCK_TIME);
            if (!this.fast) ev.push({ type: "boltStrike", racer: o.idx, other: r.idx });
          }
        }
        break;
      }
      case "horn": {
        this.consume(r);
        // 震飞附近对手
        for (const o of this.racers) {
          if (o.idx === r.idx || o.finished) continue;
          if (Math.abs(o.dist - r.dist) < 15 && Math.abs(o.x - r.x) < 15) {
            this.applyHit(o, r.idx, "horn", 1.05, ev);
          }
        }
        // 清除附近陷阱
        for (let i = this.hazards.length - 1; i >= 0; i--) {
          const hz = this.hazards[i];
          if (Math.abs(hz.dist - r.dist) < 16 && Math.abs(hz.x - r.x) < 12) {
            if (!this.fast) ev.push({ type: "meteorExplode", other: 2, dist: hz.dist, x: hz.x, value: 0 });
            this.hazards.splice(i, 1);
          }
        }
        // 清除附近飞行道具
        for (let i = this.projectiles.length - 1; i >= 0; i--) {
          const p = this.projectiles[i];
          if (Math.abs(p.dist - r.dist) < 22 && Math.abs(p.x - r.x) < 12) {
            if (!this.fast) ev.push({ type: "meteorExplode", other: 2, dist: p.dist, x: p.x, value: 0 });
            this.projectiles.splice(i, 1);
          }
        }
        if (!this.fast) ev.push({ type: "horn", racer: r.idx, dist: r.dist, x: r.x });
        break;
      }
      case "slick": {
        if (r.airborne) return;
        this.consume(r);
        this.hazards.push({
          id: this.nextHazardId++,
          owner: r.idx,
          dist: r.dist - 3.6,
          x: clamp(r.x, -this.tr.halfWidth * 0.88, this.tr.halfWidth * 0.88),
          life: 28,
          arm: 0.55,
        });
        break;
      }
      case "homing": {
        this.consume(r);
        const idx = this.order.indexOf(r);
        const targetRacer = idx > 0 ? this.order[idx - 1] : null;
        if (targetRacer) {
          this.projectiles.push({
            id: this.nextProjId++,
            kind: "homing",
            owner: r.idx,
            dist: r.dist + 2.2,
            x: r.x,
            vx: 0,
            speed: this.ccSpeed * 1.28 + 12,
            target: targetRacer.idx,
            life: 11,
            bounces: 0,
            age: 0,
          });
        } else {
          this.spawnBouncer(r, 0);
        }
        break;
      }
      case "bouncer":
        this.consume(r);
        this.spawnBouncer(r, r.vx * 0.4);
        break;
      case "meteor": {
        this.consume(r);
        const leader = this.order.find((o) => o.idx !== r.idx && !o.finished) ?? this.order[0];
        this.projectiles.push({
          id: this.nextProjId++,
          kind: "meteor",
          owner: r.idx,
          dist: leader.dist - 60,
          x: clamp(leader.x * 0.4, -2, 2),
          vx: 0,
          speed: this.ccSpeed + 34,
          target: leader.idx,
          life: 8,
          bounces: 0,
          age: 0,
        });
        break;
      }
      default:
        break;
    }
    void L;
  }

  private spawnBouncer(r: RacerState, vx: number): void {
    const v =
      Math.abs(vx) > 0.5
        ? clamp(vx, -6, 6)
        : Math.abs(r.steer) > 0.15
          ? Math.sign(r.steer) * 6
          : r.idx % 2 === 0
            ? 5
            : -5;
    this.projectiles.push({
      id: this.nextProjId++,
      kind: "bouncer",
      owner: r.idx,
      dist: r.dist + 2.4,
      x: r.x,
      vx: v,
      speed: this.ccSpeed * 1.3 + 12,
      target: -1,
      life: 5,
      bounces: 0,
      age: 0,
    });
  }

  private applyHit(target: RacerState, by: number, kind: string, duration = SPIN_TIME, ev: SimEvent[]): boolean {
    if (target.finished || target.starTime > 0 || target.invuln > 0) return false;
    const ok = spinOut(target, duration);
    if (!ok) return false;
    if (by >= 0 && by !== target.idx) {
      const attacker = this.racers[by];
      if (attacker) attacker.hits += 1;
    }
    if (!this.fast) ev.push({ type: "hit", racer: target.idx, other: by, kind });
    return true;
  }

  /* ------------------------------------------------------------------ */
  /* 车手碰撞                                                            */
  /* ------------------------------------------------------------------ */

  private handleRacerCollisions(ev: SimEvent[]): void {
    const rs = this.racers;
    const tr = this.tr;
    for (let i = 0; i < rs.length; i++) {
      const a = rs[i];
      for (let j = i + 1; j < rs.length; j++) {
        const b = rs[j];
        if (Math.abs(a.dist - b.dist) > 2.5) continue;
        if (Math.abs(a.yOff - b.yOff) > 1.4) continue;
        const dx = b.x - a.x;
        if (Math.abs(dx) >= 1.75) continue;
        const dir = dx >= 0 ? 1 : -1;
        const overlap = 1.75 - Math.abs(dx);
        const wa = Math.max(0.6, a.weightMul);
        const wb = Math.max(0.6, b.weightMul);
        const total = wa + wb;
        // 轻车被推得更多
        a.x -= dir * overlap * (wb / total);
        b.x += dir * overlap * (wa / total);
        const xfer = (b.vx - a.vx) * 0.25;
        a.vx += xfer;
        b.vx -= xfer;
        a.x = clamp(a.x, -tr.maxLat, tr.maxLat);
        b.x = clamp(b.x, -tr.maxLat, tr.maxLat);

        const bothAnti = a.inAnti && b.inAnti;
        if (a.starTime > 0 && b.starTime <= 0) {
          this.applyHit(b, a.idx, "star", SPIN_TIME, ev);
        } else if (b.starTime > 0 && a.starTime <= 0) {
          this.applyHit(a, b.idx, "star", SPIN_TIME, ev);
        }

        if (bothAnti && a.bumpCooldown <= 0 && b.bumpCooldown <= 0) {
          // 反重力碰撞：双方获得旋转加速
          grantBoost(a, 0.55, 1.22);
          grantBoost(b, 0.55, 1.22);
          a.bumpCooldown = 1.1;
          b.bumpCooldown = 1.1;
          if (!this.fast) ev.push({ type: "bump", racer: a.idx, other: b.idx, anti: true });
        } else if (!bothAnti && a.bumpCooldown <= 0 && b.bumpCooldown <= 0) {
          a.bumpCooldown = 0.45;
          b.bumpCooldown = 0.45;
          if (!this.fast) ev.push({ type: "bump", racer: a.idx, other: b.idx, anti: false });
        }
      }
    }
  }

  /* ------------------------------------------------------------------ */
  /* 飞行道具与陷阱                                                      */
  /* ------------------------------------------------------------------ */

  private updateProjectiles(dt: number, ev: SimEvent[]): void {
    const tr = this.tr;
    const L = tr.length;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.age += dt;
      p.life -= dt;
      let remove = p.life <= 0;

      if (p.kind === "homing") {
        const target = this.racers[p.target];
        if (!target || target.finished) {
          remove = true;
        } else {
          p.dist += p.speed * dt;
          const tx = clamp(target.x + Math.sin(p.age * 7.5) * 0.45, -tr.maxLat + 0.4, tr.maxLat - 0.4);
          p.x += clamp(tx - p.x, -1, 1) * Math.min(1, dt * 5.2);
          if (Math.abs(p.x - target.x) < 2.2 && p.dist >= target.dist - 0.2 && p.dist <= target.dist + 8) {
            const hit = this.applyHit(target, p.owner, "homing", SPIN_TIME, ev);
            if (!hit && !this.fast) ev.push({ type: "hit", racer: target.idx, other: p.owner, kind: "blocked" });
            remove = true;
          }
          if (p.dist > target.dist + 14) remove = true;
        }
      } else if (p.kind === "bouncer") {
        p.dist += p.speed * dt;
        p.x += p.vx * dt;
        const lim = tr.maxLat - 0.35;
        if (p.x > lim) {
          p.x = lim;
          p.vx = -Math.abs(p.vx || 5) * 0.95;
          p.bounces++;
          if (Math.abs(p.vx) < 4.5) p.vx = p.vx < 0 ? -5 : 5;
          if (!this.fast) ev.push({ type: "bump", racer: p.owner, other: -1, anti: true, value: 0, x: p.x, dist: p.dist });
        } else if (p.x < -lim) {
          p.x = -lim;
          p.vx = Math.abs(p.vx || 5) * 0.95;
          p.bounces++;
          if (Math.abs(p.vx) < 4.5) p.vx = p.vx < 0 ? -5 : 5;
          if (!this.fast) ev.push({ type: "bump", racer: p.owner, other: -1, anti: true, value: 0, x: p.x, dist: p.dist });
        }
        p.speed *= 1 - 0.02 * dt;
        if (p.age > 0.32) {
          for (const r of this.racers) {
            if (r.idx === p.owner || r.finished) continue;
            if (Math.abs(r.dist - p.dist) < 2.2 && Math.abs(r.x - p.x) < 1.6) {
              this.applyHit(r, p.owner, "bouncer", SPIN_TIME, ev);
              remove = true;
              break;
            }
          }
        }
        if (p.bounces > 10) remove = true;
      } else if (p.kind === "meteor") {
        const target = this.racers[p.target];
        p.dist += p.speed * dt;
        if (target && !target.finished) {
          p.x += clamp(target.x - p.x, -1, 1) * Math.min(1, dt * 2.6);
        }
        const reached = !target || target.finished || p.dist >= target.dist - 0.4;
        if (reached || p.life <= 0) {
          // 爆炸
          let affected = 0;
          for (const r of this.racers) {
            if (r.idx === p.owner || r.finished) continue;
            if (Math.abs(r.dist - p.dist) < 6.5 && Math.abs(r.x - p.x) < 7.5) {
              if (this.applyHit(r, p.owner, "meteor", SPIN_TIME + 0.2, ev)) affected++;
            }
          }
          if (!this.fast) ev.push({ type: "meteorExplode", other: affected, dist: p.dist, x: p.x, racer: p.owner });
          remove = true;
        }
      }

      if (remove) this.projectiles.splice(i, 1);
      void L;
    }
  }

  private updateHazards(dt: number, ev: SimEvent[]): void {
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const hz = this.hazards[i];
      hz.life -= dt;
      hz.arm = Math.max(0, hz.arm - dt);
      let remove = hz.life <= 0;
      if (!remove && hz.arm <= 0) {
        for (const r of this.racers) {
          if (r.finished || r.airborne) continue;
          if (Math.abs(r.dist - hz.dist) < 1.8 && Math.abs(r.x - hz.x) < 1.85) {
            if (this.applyHit(r, hz.owner, "slick", 1.05, ev)) {
              remove = true;
              if (!this.fast) ev.push({ type: "meteorExplode", other: 1, dist: hz.dist, x: hz.x, value: 1 });
              break;
            }
          }
        }
      }
      if (remove) this.hazards.splice(i, 1);
    }
  }

  /* ------------------------------------------------------------------ */
  /* 名次与收尾                                                          */
  /* ------------------------------------------------------------------ */

  private recomputePlaces(): void {
    const sorted = [...this.racers].sort((a, b) => {
      if (a.finished && b.finished) return a.finishOrder - b.finishOrder;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.dist - a.dist;
    });
    for (let i = 0; i < sorted.length; i++) {
      if (!sorted[i].finished) sorted[i].place = i + 1;
    }
    this.order.length = 0;
    this.order.push(...sorted);
  }

  /** 玩家完赛后，快进模拟其余 AI 直到全部完赛（或超时按当前进度定名次） */
  finishRemaining(maxSeconds = 45): void {
    if (this.allFinished) return;
    this.fast = true;
    this.events.length = 0;
    const dummy = makeInput();
    let guard = 0;
    const h = 1 / 30;
    while (!this.racers.every((r) => r.finished) && guard * h < maxSeconds) {
      // 临时跳过玩家推进：若玩家未完赛也由 AI 继续，但正常只会在玩家完赛后调用
      this.tick(h, dummy);
      this.events.length = 0;
      guard++;
      if (this.racers.every((r) => r.finished)) break;
    }
    // 未完赛者按当前进度补名次
    for (const r of this.order) {
      if (!r.finished) {
        r.finished = true;
        r.finishOrder = ++this.finishCounter;
        r.place = r.finishOrder;
        r.finishTime = this.raceTime + Math.max(0, (this.laps * this.tr.length - r.dist) / Math.max(8, r.speed));
      }
    }
    this.allFinished = true;
    this.fast = false;
    this.events.length = 0;
  }

  /** 名次积分（大奖赛） */
  pointsFor(place: number): number {
    return PLACE_POINTS[place - 1] ?? 0;
  }

  /** 当前玩家道具轮盘的目标道具（仅用于 HUD 完成瞬间校验，不提前泄露） */
  playerRoll(): ItemId | null {
    return this.racers[0].rollItem;
  }

  getHud(): HudSnapshot {
    const p = this.racers[0];
    const tr = this.tr;
    const targeting = this.projectiles.some(
      (pr) => pr.target === 0 && (pr.kind === "homing" || pr.kind === "meteor") && pr.owner !== 0,
    );
    const racers: HudRacer[] = this.racers.map((r) => ({
      id: r.id,
      name: r.name,
      isPlayer: r.isPlayer,
      place: r.place,
      dist: r.dist,
      s: fracOf(tr, r.dist),
      x: r.x,
      lap: r.lap,
      finished: r.finished,
      color: r.color,
      anti: r.inAnti && !r.airborne,
    }));
    return {
      raceTime: this.raceTime,
      countdown: 0,
      lap: Math.min(this.laps, p.lap + 1),
      totalLaps: this.laps,
      place: p.place,
      totalRacers: this.racers.length,
      speedKmh: Math.round(p.speed * SPEED_DISPLAY),
      coins: p.coins,
      item: p.item,
      itemCount: p.itemCount,
      roulette: p.roulette > 0 ? 1 - p.roulette / 0.85 : 0,
      driftCharge: p.driftCharge,
      driftTier: p.driftTier,
      drifting: p.drifting,
      boostTime: p.boostTime,
      starTime: p.starTime,
      airborne: p.airborne,
      gliding: p.glider,
      anti: p.inAnti && !p.airborne,
      shockTime: p.shockTime,
      spinTime: p.spinTime,
      wrongWay: p.wrongWay,
      lastLapTime: p.lastLap > 0 ? p.lastLap : null,
      bestLap: p.bestLap > 0 ? p.bestLap : null,
      finalLap: p.lap >= this.laps - 1,
      targeting,
      racers,
      playerS: fracOf(tr, p.dist),
      playerX: p.x,
    };
  }
}

/** 根据引擎最终名次生成结果行（供 session 构建 RaceResultInfo） */
export interface EngineResultRow {
  id: string;
  name: string;
  isPlayer: boolean;
  place: number;
  finishTime: number;
  bestLap: number;
  topSpeed: number;
  drifts: number;
  tricks: number;
  hits: number;
  finished: boolean;
}

export function engineResultRows(engine: RaceEngine): EngineResultRow[] {
  return [...engine.racers]
    .sort((a, b) => a.place - b.place)
    .map((r) => ({
      id: r.id,
      name: r.name,
      isPlayer: r.isPlayer,
      place: r.place,
      finishTime: r.finishTime,
      bestLap: r.bestLap,
      topSpeed: r.topSpeed,
      drifts: r.drifts,
      tricks: r.tricks,
      hits: r.hits,
      finished: r.finished,
    }));
}

export { DRIFT_TIERS as DRIFT_TIER_THRESHOLDS, STAR_MUL };
