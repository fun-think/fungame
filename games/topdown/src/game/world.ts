/**
 * NEON HORDE — deterministic game simulation.
 *
 * The whole run lives in this class: no React, no three.js, no DOM. The render
 * layer reads entities every frame and writes matrices into InstancedMeshes;
 * the UI reads a small HUD snapshot a few times per second.
 */
import {
  ARENA_RADIUS,
  COMBO_WINDOW,
  COMBO_XP_CAP,
  DASH_CD,
  DASH_SPEED_MUL,
  DASH_TIME,
  ENEMIES,
  FRENZY_COMBO,
  FRENZY_FIRE_RATE,
  FRENZY_SPEED_MUL,
  OFFER_TIME,
  PLAYER_RADIUS,
  RUN_DURATION,
  WEAPONS,
  deriveStats,
  timeScale,
  xpForLevel,
  type DerivedStats,
  type EnemyKind,
  type PassiveKind,
  type WeaponKind,
} from "./config";
import { Rng } from "./rng";
import {
  rollOffers,
  type PassiveLevels,
  type UpgradeOffer,
  type WeaponLevels,
} from "./upgrades";

export interface Player {
  x: number;
  z: number;
  vx: number;
  vz: number;
  hp: number;
  maxHp: number;
  level: number;
  xp: number;
  xpNext: number;
  aim: number;
  dashCd: number;
  dashTime: number;
  invuln: number;
  hurt: number;
}

export interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  z: number;
  kx: number;
  kz: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  radius: number;
  xp: number;
  mass: number;
  bladeCd: number;
  alive: boolean;
  spawnT: number;
  wobble: number;
  elite: boolean;
  boss: boolean;
  /** Boss 血量低于阈值后进入狂暴 */
  enraged: boolean;
  abilityCd: number;
  telegraph: number;
  flash: number;
}

export interface Gem {
  x: number;
  z: number;
  vx: number;
  vz: number;
  value: number;
  life: number;
  phase: number;
  alive: boolean;
  kind: "xp" | "heal";
}

export interface Bolt {
  x: number;
  z: number;
  vx: number;
  vz: number;
  life: number;
  dmg: number;
  pierce: number;
  hit: number[];
  alive: boolean;
}

export interface NovaFx {
  x: number;
  z: number;
  radius: number;
  life: number;
  maxLife: number;
  hurt: boolean;
}

export interface ChainFx {
  pts: { x: number; z: number }[];
  life: number;
  maxLife: number;
}

export interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  r: number;
  g: number;
  b: number;
}

/** 飘字（伤害数字），由场景层转成 Sprite 渲染 */
export interface Floater {
  x: number;
  y: number;
  z: number;
  vy: number;
  life: number;
  maxLife: number;
  text: string;
  color: string;
  size: number;
  crit: boolean;
}

export type WorldEventType =
  | "shoot"
  | "hit"
  | "kill"
  | "hurt"
  | "gem"
  | "heal"
  | "level"
  | "nova"
  | "chain"
  | "dash"
  | "boss"
  | "death"
  | "victory"
  | "combo"
  | "frenzy"
  | "chest"
  | "enrage"
  | "evolve"
  | "vacuum";

export interface WorldEvent {
  type: WorldEventType;
  x?: number;
  z?: number;
  /** 部分事件携带的数值（如连杀数） */
  value?: number;
}

export interface LoadoutEntry {
  kind: string;
  level: number;
}

export interface HudSnapshot {
  hp: number;
  maxHp: number;
  level: number;
  xp: number;
  xpNext: number;
  time: number;
  kills: number;
  dash: number;
  bossHp: number | null;
  enemies: number;
  /** 当前连杀数 / 本局最高连杀 / 连杀窗口剩余比例 / 是否处于狂暴 */
  combo: number;
  maxCombo: number;
  comboTime: number;
  frenzy: boolean;
  weapons: LoadoutEntry[];
  passives: LoadoutEntry[];
  /** 当前升级装配的剩余倒计时（秒）与轮次（每轮卡片刷新时递增，用于重启进度动画） */
  offerLeft: number;
  offerRound: number;
}

/** 单局得分：击杀 + 等级 + 最高连杀 */
export function scoreOf(hud: { kills: number; level: number; maxCombo: number }): number {
  return Math.round(hud.kills * 2 + hud.level * 15 + hud.maxCombo * 4);
}

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

const GRID_CELL = 3;
const GRID_MIN = -64;

class SpatialGrid {
  private buckets = new Map<number, Enemy[]>();
  private out: Enemy[] = [];

  clear(): void {
    for (const bucket of this.buckets.values()) bucket.length = 0;
  }

  private key(cx: number, cz: number): number {
    return (cx - GRID_MIN) * 4096 + (cz - GRID_MIN);
  }

  insert(e: Enemy): void {
    const k = this.key(Math.floor(e.x / GRID_CELL), Math.floor(e.z / GRID_CELL));
    let bucket = this.buckets.get(k);
    if (!bucket) {
      bucket = [];
      this.buckets.set(k, bucket);
    }
    bucket.push(e);
  }

  query(x: number, z: number, radius: number): Enemy[] {
    this.out.length = 0;
    const x0 = Math.floor((x - radius) / GRID_CELL);
    const x1 = Math.floor((x + radius) / GRID_CELL);
    const z0 = Math.floor((z - radius) / GRID_CELL);
    const z1 = Math.floor((z + radius) / GRID_CELL);
    for (let cx = x0; cx <= x1; cx++) {
      for (let cz = z0; cz <= z1; cz++) {
        const bucket = this.buckets.get(this.key(cx, cz));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) this.out.push(bucket[i]);
      }
    }
    return this.out;
  }
}

export class World {
  rng: Rng;
  time = 0;
  player: Player;
  enemies: Enemy[] = [];
  gems: Gem[] = [];
  bolts: Bolt[] = [];
  novas: NovaFx[] = [];
  chains: ChainFx[] = [];
  particles: Particle[] = [];
  weapons: WeaponLevels = { blades: 2, bolts: 2 };
  passives: PassiveLevels = {};
  stats: DerivedStats;
  kills = 0;
  totalDamage = 0;
  shake = 0;
  /** 连杀与狂暴状态 */
  combo = 0;
  comboTimer = 0;
  maxCombo = 0;
  frenzy = false;
  /** 顿帧：大于 0 时暂停世界推进（打击感） */
  freeze = 0;
  floaters: Floater[] = [];
  bossRatio: number | null = null;
  boss: Enemy | null = null;
  events: WorldEvent[] = [];
  offers: UpgradeOffer[] = [];
  pendingLevels = 0;
  /** 当前装配倒计时剩余秒数；归零时自动选择默认项 */
  offerTimer = 0;
  /** 装配轮次：每次重掷 offers 递增 */
  offerRound = 0;
  over = false;
  victory = false;
  input = { x: 0, z: 0, dash: false };

  private nextId = 1;
  bladeAngle = 0;
  private timers: Record<WeaponKind, number> = { blades: 0, bolts: 0.4, nova: 1.6, chain: 1.2 };
  private spawnAcc = 0;
  private bossWaves = 0;
  private openingDone = false;
  private nextEliteAt = 20;
  private nextRingAt = 15;
  private grid = new SpatialGrid();

  constructor(seed?: number) {
    this.rng = new Rng(seed);
    this.stats = deriveStats(this.weapons, this.passives);
    this.player = {
      x: 0,
      z: 0,
      vx: 0,
      vz: 0,
      hp: this.stats.maxHp,
      maxHp: this.stats.maxHp,
      level: 1,
      xp: 0,
      xpNext: xpForLevel(1),
      aim: Math.PI,
      dashCd: 0,
      dashTime: 0,
      invuln: 0,
      hurt: 0,
    };
  }

  hud(): HudSnapshot {
    return {
      hp: Math.max(0, Math.round(this.player.hp)),
      maxHp: Math.round(this.player.maxHp),
      level: this.player.level,
      xp: this.player.xp,
      xpNext: this.player.xpNext,
      time: this.time,
      kills: this.kills,
      dash: Math.max(0, Math.min(1, 1 - this.player.dashCd / DASH_CD)),
      bossHp: this.bossRatio,
      enemies: this.enemies.length,
      combo: this.combo,
      maxCombo: this.maxCombo,
      comboTime: this.combo > 0 ? Math.max(0, this.comboTimer / COMBO_WINDOW) : 0,
      frenzy: this.frenzy,
      weapons: (Object.keys(this.weapons) as WeaponKind[]).map((kind) => ({
        kind,
        level: this.weapons[kind] ?? 0,
      })),
      passives: (Object.keys(this.passives) as PassiveKind[]).map((kind) => ({
        kind,
        level: this.passives[kind] ?? 0,
      })),
      offerLeft: this.offers.length > 0 ? this.offerTimer : 0,
      offerRound: this.offerRound,
    };
  }

  ownedWeaponCount(): number {
    return Object.keys(this.weapons).length;
  }

  chooseUpgrade(index: number): void {
    const offer = this.offers[index];
    if (!offer) return;
    const p = this.player;
    if (offer.kind === "weapon") {
      const kind = offer.id.split(":")[1] as WeaponKind;
      this.weapons[kind] = offer.level;
      // 超载进化：全屏冲击反馈
      if (offer.level >= 6) {
        this.events.push({ type: "evolve", x: p.x, z: p.z });
        this.emitBurst(p.x, p.z, 46, offer.color, 12, 0.22);
        this.shake = Math.max(this.shake, 0.5);
        this.freeze = Math.max(this.freeze, 0.07);
      }
    } else if (offer.kind === "passive") {
      const kind = offer.id.split(":")[1] as PassiveKind;
      this.passives[kind] = offer.level;
    } else {
      this.player.hp = Math.min(
        this.stats.maxHp,
        this.player.hp + this.stats.maxHp * 0.4,
      );
    }
    this.offers = [];
    this.offerTimer = 0;
    this.recompute();
    // 升级时吸附全场经验结晶（升级脉冲），手感更爽快
    this.vacuumGems();
    this.events.push({ type: "vacuum" });
    this.pendingLevels = Math.max(0, this.pendingLevels - 1);
    if (this.pendingLevels > 0 && !this.over) this.openOffers();
  }

  /** 让场上所有经验/修复结晶飞向玩家 */
  vacuumGems(): void {
    const p = this.player;
    for (let i = 0; i < this.gems.length; i++) {
      const g = this.gems[i];
      if (!g.alive) continue;
      const dx = p.x - g.x;
      const dz = p.z - g.z;
      const d = Math.hypot(dx, dz) || 1;
      const sp = 16 + Math.min(14, d * 0.8);
      g.vx = (dx / d) * sp;
      g.vz = (dz / d) * sp;
      g.life = Math.max(g.life, 6);
    }
  }

  private recompute(): void {
    this.stats = deriveStats(this.weapons, this.passives);
    const hpRatio = this.player.maxHp > 0 ? this.player.hp / this.player.maxHp : 1;
    this.player.maxHp = this.stats.maxHp;
    this.player.hp = Math.min(this.player.maxHp, Math.max(this.player.hp, hpRatio * this.player.maxHp));
  }

  private openOffers(): void {
    this.offers = rollOffers(
      this.weapons,
      this.passives,
      this.ownedWeaponCount(),
      this.rng,
    );
    this.offerTimer = OFFER_TIME;
    this.offerRound += 1;
    this.events.push({ type: "level" });
  }

  // ------------------------------------------------------------------ step
  step(dtRaw: number): void {
    if (this.over) return;
    const dt = Math.min(0.05, Math.max(0.0001, dtRaw));
    // 顿帧：命中/击杀时的短暂世界冻结，只倒数计时
    if (this.freeze > 0) {
      this.freeze = Math.max(0, this.freeze - dt);
      return;
    }
    this.time += dt;
    const p = this.player;

    // 装配升级不打断战斗：卡片挂在底部坞里倒计时，时间到自动装配第 1 项
    if (this.offers.length > 0) {
      this.offerTimer = Math.max(0, this.offerTimer - dt);
      if (this.offerTimer <= 0) {
        this.chooseUpgrade(0);
        if (this.offers.length > 0) this.offerTimer = Math.min(this.offerTimer, OFFER_TIME);
      }
    }

    p.invuln = Math.max(0, p.invuln - dt);
    p.hurt = Math.max(0, p.hurt - dt);
    p.dashCd = Math.max(0, p.dashCd - dt);
    p.dashTime = Math.max(0, p.dashTime - dt);
    this.shake = Math.max(0, this.shake - dt * 2.4);

    // 连杀断连
    if (this.combo > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 0;
        this.comboTimer = 0;
        if (this.frenzy) {
          this.frenzy = false;
          this.events.push({ type: "combo", value: 0, x: p.x, z: p.z });
        }
      }
    }

    if (this.stats.regen > 0) {
      p.hp = Math.min(p.maxHp, p.hp + this.stats.regen * dt);
    }

    this.updatePlayer(dt);
    this.updateWeapons(dt);
    this.updateSpawner(dt);
    this.updateEnemies(dt);
    this.updateBolts(dt);
    this.updateGems(dt);
    this.updateFx(dt);
    this.compact();

    if (!this.over && this.time >= RUN_DURATION) {
      this.over = true;
      this.victory = true;
      this.events.push({ type: "victory" });
    }
  }

  // ---------------------------------------------------------------- player
  private updatePlayer(dt: number): void {
    const p = this.player;
    const len = Math.hypot(this.input.x, this.input.z);
    let dx = 0;
    let dz = 0;
    if (len > 0.01) {
      dx = this.input.x / len;
      dz = this.input.z / len;
    }

    if (this.input.dash && p.dashCd <= 0 && (dx !== 0 || dz !== 0)) {
      p.dashCd = DASH_CD;
      p.dashTime = DASH_TIME;
      p.invuln = Math.max(p.invuln, 0.38);
      this.events.push({ type: "dash", x: p.x, z: p.z });
    }

    const dashing = p.dashTime > 0;
    const speed =
      this.stats.speed * (dashing ? DASH_SPEED_MUL : 1) * (this.frenzy ? FRENZY_SPEED_MUL : 1);
    const accel = dashing ? 34 : 20;
    const tvx = dx * speed;
    const tvz = dz * speed;
    const k = Math.min(1, accel * dt);
    p.vx += (tvx - p.vx) * k;
    p.vz += (tvz - p.vz) * k;
    if (dashing && len < 0.01) {
      p.vx = Math.cos(p.aim) * speed;
      p.vz = Math.sin(p.aim) * speed;
    }
    // 冲刺拖尾
    if (dashing) {
      this.emitTrail(p.x, p.z, "#6ff3ff", 2);
    }

    p.x += p.vx * dt;
    p.z += p.vz * dt;

    const dist = Math.hypot(p.x, p.z);
    const maxR = ARENA_RADIUS - PLAYER_RADIUS - 0.2;
    if (dist > maxR) {
      const s = maxR / dist;
      p.x *= s;
      p.z *= s;
      p.vx *= 0.4;
      p.vz *= 0.4;
    }

    const target = this.nearestEnemy(p.x, p.z, 26);
    if (target) {
      p.aim = Math.atan2(target.x - p.x, target.z - p.z);
    } else if (dx !== 0 || dz !== 0) {
      p.aim = Math.atan2(dx, dz);
    }
  }

  // --------------------------------------------------------------- weapons
  private updateWeapons(dt: number): void {
    const p = this.player;
    const levels = this.weapons;
    // 狂暴状态攻速加成
    const rate = this.stats.fireRate * (this.frenzy ? FRENZY_FIRE_RATE : 1);

    // 1. orbiting blades — continuous contact damage
    if (levels.blades) {
      const s = WEAPONS.blades.levels[levels.blades - 1];
      this.bladeAngle += dt * s.spin;
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        if (!e.alive) continue;
        if (e.bladeCd > 0) {
          e.bladeCd -= dt;
          continue;
        }
        for (let b = 0; b < s.count; b++) {
          const a = this.bladeAngle + (b / s.count) * Math.PI * 2;
          const bx = p.x + Math.cos(a) * s.radius;
          const bz = p.z + Math.sin(a) * s.radius;
          const dx = e.x - bx;
          const dz = e.z - bz;
          if (dx * dx + dz * dz < (e.radius + 0.62) ** 2) {
            this.hitEnemy(e, s.dmg * this.stats.damageMul, 0.9);
            e.bladeCd = s.hitCd;
            break;
          }
        }
      }
    }

    this.timers.bolts -= dt * rate;
    if (levels.bolts && this.timers.bolts <= 0) {
      const s = WEAPONS.bolts.levels[levels.bolts - 1];
      this.timers.bolts = s.cd;
      const target = this.nearestEnemy(p.x, p.z, 30);
      if (target) {
        const base = Math.atan2(target.x - p.x, target.z - p.z);
        for (let i = 0; i < s.count; i++) {
          const offset = (i - (s.count - 1) / 2) * s.spread;
          const a = base + offset;
          this.bolts.push({
            x: p.x + Math.cos(a) * 0.7,
            z: p.z + Math.sin(a) * 0.7,
            vx: Math.cos(a) * s.speed,
            vz: Math.sin(a) * s.speed,
            life: 1.5,
            dmg: s.dmg * this.stats.damageMul,
            pierce: s.pierce,
            hit: [],
            alive: true,
          });
        }
        this.events.push({ type: "shoot", x: p.x, z: p.z });
      }
    }

    this.timers.nova -= dt * rate;
    if (levels.nova && this.timers.nova <= 0) {
      const s = WEAPONS.nova.levels[levels.nova - 1];
      this.timers.nova = s.cd;
      const evolved = levels.nova >= 6;
      this.novas.push({ x: p.x, z: p.z, radius: 0, life: 0.45, maxLife: 0.45, hurt: false });
      this.emitBurst(p.x, p.z, evolved ? 30 : 18, evolved ? "#fff3a8" : "#ffd257", 7, 0.16);
      this.shake = Math.max(this.shake, evolved ? 0.44 : 0.25);
      this.events.push({ type: "nova", x: p.x, z: p.z });
      let hits = 0;
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        if (!e.alive) continue;
        const dx = e.x - p.x;
        const dz = e.z - p.z;
        if (dx * dx + dz * dz < (s.radius + e.radius) ** 2) {
          this.hitEnemy(e, s.dmg * this.stats.damageMul, s.knock);
          hits++;
        }
      }
      // 只有进化后的奇点爆裂在命中时才顿帧，避免普通新星每几秒卡一下
      if (evolved && hits > 0) this.freeze = Math.max(this.freeze, 0.04);
    }

    this.timers.chain -= dt * rate;
    if (levels.chain && this.timers.chain <= 0) {
      const s = WEAPONS.chain.levels[levels.chain - 1];
      const first = this.nearestEnemy(p.x, p.z, 18);
      if (first) {
        this.timers.chain = s.cd;
        const pts = [{ x: p.x, z: p.z }];
        let current = first;
        const hit = new Set<number>();
        let dmg = s.dmg * this.stats.damageMul;
        for (let j = 0; j < s.jumps && current; j++) {
          hit.add(current.id);
          pts.push({ x: current.x, z: current.z });
          this.hitEnemy(current, dmg, 0.35);
          dmg *= 0.86;
          let next: Enemy | null = null;
          let best = s.range * s.range;
          for (let i = 0; i < this.enemies.length; i++) {
            const e = this.enemies[i];
            if (!e.alive || hit.has(e.id)) continue;
            const dx = e.x - current.x;
            const dz = e.z - current.z;
            const d2 = dx * dx + dz * dz;
            if (d2 < best) {
              best = d2;
              next = e;
            }
          }
          if (!next) break;
          current = next;
        }
        this.chains.push({ pts, life: 0.16, maxLife: 0.16 });
        this.events.push({ type: "chain", x: p.x, z: p.z });
      } else {
        this.timers.chain = 0.15;
      }
    }
  }

  // --------------------------------------------------------------- spawner
  private updateSpawner(dt: number): void {
    const t = this.time;
    if (!this.openingDone) {
      this.openingDone = true;
      for (let i = 0; i < 12; i++) {
        const e = this.spawnEnemy("crawler", 0);
        const a = (i / 12) * Math.PI * 2 + this.rng.range(-0.2, 0.2);
        const r = this.rng.range(10, 14);
        e.x = Math.cos(a) * r;
        e.z = Math.sin(a) * r;
        e.spawnT = 0;
      }
    }
    const rate = Math.min(16, 2.4 + t * 0.05);
    const cap = Math.min(250, 42 + t * 0.66);
    this.spawnAcc += rate * dt;
    while (this.spawnAcc >= 1) {
      this.spawnAcc -= 1;
      if (this.enemies.length >= cap) break;
      const kind = this.pickKind(t);
      const first = this.spawnEnemy(kind, t);
      // packs make the horde read as a horde instead of a trickle
      if (this.rng.next() < 0.28) {
        const extra = this.rng.int(1, 3);
        for (let i = 0; i < extra && this.enemies.length < cap; i++) {
          const packed = this.spawnEnemy(kind, t);
          packed.x = first.x + this.rng.range(-3.5, 3.5);
          packed.z = first.z + this.rng.range(-3.5, 3.5);
        }
      }
    }

    // 环形包围：每 24 秒一圈敌人同时从四周收拢，制造「被围剿」的紧张感
    if (t >= this.nextRingAt && t < RUN_DURATION - 4) {
      this.nextRingAt = t + 24;
      const ringKind: EnemyKind = t > 45 && this.rng.next() < 0.5 ? "swarmer" : "crawler";
      const a0 = this.rng.range(0, Math.PI * 2);
      const count = t > 60 ? 10 : 8;
      for (let i = 0; i < count && this.enemies.length < cap; i++) {
        const a = a0 + (i / count) * Math.PI * 2;
        const r = this.rng.range(14, 17);
        const e = this.spawnEnemy(ringKind, t);
        e.x = Math.cos(a) * r;
        e.z = Math.sin(a) * r;
        e.spawnT = 0.25;
      }
    }

    // 定时精英：必掉一个升级宝箱（待处理等级 +1）
    if (t >= this.nextEliteAt && t < RUN_DURATION - 12) {
      this.nextEliteAt = t + 22;
      this.spawnEnemy(this.pickKind(t), t, true);
    }

    const wave = Math.floor(t / 100);
    if (wave > this.bossWaves && wave <= 2) {
      this.bossWaves = wave;
      this.spawnEnemy("boss", t);
      this.events.push({ type: "boss" });
      this.shake = Math.max(this.shake, 0.6);
    }
  }

  private pickKind(t: number): EnemyKind {
    const weights: [EnemyKind, number][] = [
      ["crawler", 100],
      ["swarmer", t > 12 ? Math.min(85, (t - 12) * 1.7) : 0],
      ["brute", t > 40 ? Math.min(58, (t - 40) * 0.85) : 0],
      ["warden", t > 110 ? Math.min(34, (t - 110) * 0.4) : 0],
    ];
    let total = 0;
    for (const [, w] of weights) total += w;
    let roll = this.rng.next() * total;
    for (const [kind, w] of weights) {
      roll -= w;
      if (roll <= 0) return kind;
    }
    return "crawler";
  }

  private spawnEnemy(kind: EnemyKind, t: number, forceElite = false): Enemy {
    const base = ENEMIES[kind];
    const boss = kind === "boss";
    const elite = !boss && (forceElite || this.rng.next() < Math.min(0.15, 0.015 + t / 2600));
    const angle = this.rng.range(0, Math.PI * 2);
    const dist = boss ? 16 : this.rng.range(16, 24);
    const scale = timeScale(t);
    const hp = base.hp * scale * (boss ? 1 : elite ? 3.2 : 1);
    const e: Enemy = {
      id: this.nextId++,
      kind,
      x: Math.cos(angle) * dist,
      z: Math.sin(angle) * dist,
      kx: 0,
      kz: 0,
      hp,
      maxHp: hp,
      speed: base.speed * (1 + t / 900) * (boss ? 1 : elite ? 0.9 : 1),
      damage: base.damage * (1 + t / 260) * (elite ? 1.3 : 1),
      radius: base.radius * (boss ? 1.15 : elite ? 1.28 : 1),
      xp: base.xp * (elite ? 2.5 : 1),
      mass: base.mass,
      bladeCd: 0,
      alive: true,
      spawnT: boss ? 0.9 : elite ? 0.45 : 0.32,
      wobble: this.rng.range(0, Math.PI * 2),
      elite,
      boss,
      enraged: false,
      abilityCd: 3,
      telegraph: 0,
      flash: 0,
    };
    this.enemies.push(e);
    if (boss) {
      this.boss = e;
      this.bossRatio = 1;
    }
    return e;
  }

  // --------------------------------------------------------------- enemies
  private updateEnemies(dt: number): void {
    const p = this.player;
    this.grid.clear();
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.alive) this.grid.insert(e);
    }

    const enemies = this.enemies;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.alive) continue;
      e.flash = Math.max(0, e.flash - dt * 5);

      if (e.spawnT > 0) {
        e.spawnT -= dt;
        continue;
      }

      let dx = p.x - e.x;
      let dz = p.z - e.z;
      const d = Math.hypot(dx, dz) || 1;
      dx /= d;
      dz /= d;

      let sx = 0;
      let sz = 0;
      const near = this.grid.query(e.x, e.z, e.radius + 1.6);
      for (let j = 0; j < near.length; j++) {
        const o = near[j];
        if (o === e || !o.alive) continue;
        const ox = e.x - o.x;
        const oz = e.z - o.z;
        const od2 = ox * ox + oz * oz;
        const minD = e.radius + o.radius * 0.85;
        if (od2 > 0.0001 && od2 < minD * minD) {
          const od = Math.sqrt(od2);
          const push = (minD - od) / minD;
          sx += (ox / od) * push;
          sz += (oz / od) * push;
        }
      }

      const sepStrength = e.boss ? 0.6 : 2.4;
      const vx = dx * e.speed + sx * sepStrength;
      const vz = dz * e.speed + sz * sepStrength;
      e.x += (vx + e.kx) * dt;
      e.z += (vz + e.kz) * dt;
      e.kx *= Math.exp(-dt * 7);
      e.kz *= Math.exp(-dt * 7);

      const arenaLimit = ARENA_RADIUS + 5;
      const r = Math.hypot(e.x, e.z);
      if (r > arenaLimit) {
        const s = arenaLimit / r;
        e.x *= s;
        e.z *= s;
      }

      // boss: telegraphed ground slam
      if (e.boss) {
        if (!e.enraged && e.hp / e.maxHp <= 0.35) {
          e.enraged = true;
          e.speed *= 1.35;
          e.abilityCd = Math.min(e.abilityCd, 0.9);
          this.events.push({ type: "enrage", x: e.x, z: e.z });
          this.shake = Math.max(this.shake, 0.6);
          this.emitBurst(e.x, e.z, 30, "#ff8a3c", 10, 0.24);
        }
        e.abilityCd -= dt;
        if (e.telegraph > 0) {
          e.telegraph -= dt;
          if (e.telegraph <= 0) {
            this.bossSlam(e);
          }
        } else if (e.abilityCd <= 0 && d < 11) {
          e.telegraph = e.enraged ? 0.9 : 1.05;
          e.abilityCd = e.enraged ? this.rng.range(2.4, 3.4) : this.rng.range(3.6, 5.2);
          this.events.push({ type: "nova", x: e.x, z: e.z });
        }
        this.bossRatio = Math.max(0, e.hp / e.maxHp);
      }

      // hard separation: the pack surrounds the player instead of burying it
      const touch = e.radius + PLAYER_RADIUS;
      if (d < touch) {
        const push = touch - d;
        e.x -= dx * push;
        e.z -= dz * push;
      }
      if (d < touch && p.invuln <= 0) {
        this.damagePlayer(e.damage);
        p.invuln = 0.7;
        e.kx += -dx * 6;
        e.kz += -dz * 6;
      }
    }
  }

  private bossSlam(boss: Enemy): void {
    const p = this.player;
    const dx = p.x - boss.x;
    const dz = p.z - boss.z;
    const dist = Math.hypot(dx, dz);
    this.novas.push({ x: boss.x, z: boss.z, radius: 0, life: 0.5, maxLife: 0.5, hurt: true });
    this.emitBurst(boss.x, boss.z, 34, "#ff3a1f", 10, 0.24);
    this.shake = Math.max(this.shake, 0.7);
    this.events.push({ type: "nova", x: boss.x, z: boss.z });
    if (dist < 5.2 && p.invuln <= 0) {
      this.damagePlayer(boss.damage * 1.25);
      p.invuln = 0.6;
      const s = dist > 0.01 ? 8 / dist : 0;
      p.vx += dx * s;
      p.vz += dz * s;
    }
  }

  private damagePlayer(amount: number): void {
    const p = this.player;
    p.hp -= amount * this.stats.armor;
    p.hurt = 1;
    this.shake = Math.max(this.shake, 0.5);
    this.freeze = Math.max(this.freeze, 0.05);
    // 受击断连：保护连杀带来的经验加成与狂暴状态
    if (this.combo > 0) {
      this.combo = 0;
      this.comboTimer = 0;
      if (this.frenzy) {
        this.frenzy = false;
        this.events.push({ type: "combo", value: 0, x: p.x, z: p.z });
      }
    }
    this.emitBurst(p.x, p.z, 10, "#ff5470", 5, 0.12);
    this.events.push({ type: "hurt", x: p.x, z: p.z });
    if (p.hp <= 0) {
      p.hp = 0;
      this.over = true;
      this.events.push({ type: "death", x: p.x, z: p.z });
      this.emitBurst(p.x, p.z, 60, "#3fe9ff", 9, 0.3);
    }
  }

  // -------------------------------------------------------------- combat
  private nearestEnemy(x: number, z: number, maxDist: number): Enemy | null {
    let best: Enemy | null = null;
    let bestD = maxDist * maxDist;
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (!e.alive || e.spawnT > 0) continue;
      const dx = e.x - x;
      const dz = e.z - z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD) {
        bestD = d2;
        best = e;
      }
    }
    return best;
  }

  private hitEnemy(e: Enemy, damage: number, knock: number): void {
    if (!e.alive) return;
    let dmg = damage;
    const crit = this.rng.next() < this.stats.crit;
    if (crit) dmg *= 2;
    e.hp -= dmg;
    e.flash = 1;
    this.totalDamage += dmg;
    // 伤害飘字：暴击 / 击杀 / 精英 / 首领 / 部分普通命中
    if (
      this.floaters.length < 56 &&
      (crit || e.hp <= 0 || e.elite || e.boss || this.rng.next() < 0.32)
    ) {
      const life = crit ? 0.8 : 0.58;
      this.floaters.push({
        x: e.x + this.rng.range(-0.3, 0.3),
        y: (e.boss ? 3.4 : e.elite ? 2.2 : 1.5) + this.rng.range(0, 0.4),
        z: e.z,
        vy: 2.8,
        life,
        maxLife: life,
        text: String(Math.round(dmg)),
        color: crit ? "#ffd257" : "#eafaff",
        size: crit ? 1.05 : 0.68,
        crit,
      });
    }
    if (crit) this.emitBurst(e.x, e.z, 4, "#ffd257", 4, 0.09);
    if (knock > 0) {
      const dx = e.x - this.player.x;
      const dz = e.z - this.player.z;
      const d = Math.hypot(dx, dz) || 1;
      const imp = (knock * 1.6) / Math.max(1, e.mass);
      e.kx += (dx / d) * imp;
      e.kz += (dz / d) * imp;
    }
    if (e.hp <= 0) {
      this.killEnemy(e);
    } else if (this.rng.next() < 0.22) {
      this.events.push({ type: "hit", x: e.x, z: e.z });
    }
  }

  private killEnemy(e: Enemy): void {
    if (!e.alive) return;
    e.alive = false;
    this.kills++;
    const accent = ENEMIES[e.kind].accent;
    this.emitBurst(e.x, e.z, e.boss ? 46 : e.elite ? 22 : 9, accent, e.boss ? 11 : 6, e.boss ? 0.28 : 0.14);
    this.shake = Math.max(this.shake, e.boss ? 1 : e.elite ? 0.3 : 0.05);
    this.events.push({ type: "kill", x: e.x, z: e.z });

    // 连杀（Combo）：每次击杀刷新窗口，满 30 连进入狂暴；每 10 连播报一次
    this.combo++;
    this.comboTimer = COMBO_WINDOW;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    if (this.combo % 10 === 0) {
      this.events.push({ type: "combo", value: this.combo, x: e.x, z: e.z });
    }
    if (!this.frenzy && this.combo >= FRENZY_COMBO) {
      this.frenzy = true;
      this.events.push({ type: "frenzy", x: e.x, z: e.z });
      this.shake = Math.max(this.shake, 0.35);
      this.emitBurst(this.player.x, this.player.z, 24, "#ffd257", 9, 0.2);
    }

    const gemCount = e.boss ? 26 : e.elite ? 4 : 1;
    for (let i = 0; i < gemCount; i++) {
      if (this.gems.length > 620) break;
      const a = this.rng.range(0, Math.PI * 2);
      const sp = e.boss ? this.rng.range(2, 7) : this.rng.range(0.4, 2.4);
      this.gems.push({
        x: e.x + Math.cos(a) * 0.3,
        z: e.z + Math.sin(a) * 0.3,
        vx: Math.cos(a) * sp,
        vz: Math.sin(a) * sp,
        value: e.boss ? e.xp / 26 : e.elite ? e.xp / 4 : e.xp,
        life: 60,
        phase: this.rng.range(0, Math.PI * 2),
        alive: true,
        kind: "xp",
      });
    }

    // repair cells: 普通敌人小概率掉落，精英必掉 1 个，Boss 掉 3 个
    const healDrops = e.boss ? 3 : e.elite ? 1 : this.rng.next() < 0.04 ? 1 : 0;
    for (let i = 0; i < healDrops; i++) {
      const a = this.rng.range(0, Math.PI * 2);
      this.gems.push({
        x: e.x + Math.cos(a) * 0.4,
        z: e.z + Math.sin(a) * 0.4,
        vx: Math.cos(a) * 1.6,
        vz: Math.sin(a) * 1.6,
        value: e.boss ? 0.18 : 0.1,
        life: 45,
        phase: this.rng.range(0, Math.PI * 2),
        alive: true,
        kind: "heal",
      });
    }

    if (e.elite) {
      // 精英必掉升级宝箱：立即获得一次升级选择
      this.pendingLevels += 1;
      this.freeze = Math.max(this.freeze, 0.07);
      this.emitBurst(e.x, e.z, 16, "#ffd257", 8, 0.15);
      this.events.push({ type: "chest", x: e.x, z: e.z });
    }
    if (e.boss) {
      this.boss = null;
      this.bossRatio = null;
      this.pendingLevels += 2;
      this.freeze = Math.max(this.freeze, 0.12);
      // Boss 倒下：场上全部结晶被吸附，奖励井喷
      this.vacuumGems();
      this.events.push({ type: "vacuum" });
    }
    if (this.pendingLevels > 0 && this.offers.length === 0) this.openOffers();
  }

  // --------------------------------------------------------------- projectiles
  private updateBolts(dt: number): void {
    for (let i = 0; i < this.bolts.length; i++) {
      const b = this.bolts[i];
      if (!b.alive) continue;
      b.x += b.vx * dt;
      b.z += b.vz * dt;
      b.life -= dt;
      if (b.life <= 0) {
        b.alive = false;
        continue;
      }
      const near = this.grid.query(b.x, b.z, 2);
      for (let j = 0; j < near.length; j++) {
        const e = near[j];
        if (!e.alive || e.spawnT > 0) continue;
        if (b.hit.includes(e.id)) continue;
        const dx = e.x - b.x;
        const dz = e.z - b.z;
        if (dx * dx + dz * dz < (e.radius + 0.4) ** 2) {
          this.hitEnemy(e, b.dmg, 1.2);
          b.hit.push(e.id);
          this.emitBurst(b.x, b.z, 4, "#7df9a0", 3, 0.1);
          b.pierce -= 1;
          if (b.pierce <= 0) {
            b.alive = false;
            break;
          }
        }
      }
    }
  }

  // ------------------------------------------------------------------ gems
  private updateGems(dt: number): void {
    const p = this.player;
    const magnet = this.stats.pickup;
    for (let i = 0; i < this.gems.length; i++) {
      const g = this.gems[i];
      if (!g.alive) continue;
      g.life -= dt;
      if (g.life <= 0) {
        g.alive = false;
        continue;
      }
      const dx = p.x - g.x;
      const dz = p.z - g.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.7) {
        g.alive = false;
        if (g.kind === "heal") {
          p.hp = Math.min(p.maxHp, p.hp + p.maxHp * g.value);
          this.events.push({ type: "heal" });
          this.emitBurst(g.x, g.z, 12, "#8affc1", 4, 0.13);
        } else {
          this.events.push({ type: "gem" });
          this.gainXp(g.value);
        }
        continue;
      }
      if (d < magnet) {
        const pull = 26 / Math.max(1.2, d);
        g.vx += (dx / d) * pull * dt * 8;
        g.vz += (dz / d) * pull * dt * 8;
      }
      g.vx *= Math.exp(-dt * 1.6);
      g.vz *= Math.exp(-dt * 1.6);
      g.x += g.vx * dt;
      g.z += g.vz * dt;
      const r = Math.hypot(g.x, g.z);
      if (r > ARENA_RADIUS - 0.6) {
        const s = (ARENA_RADIUS - 0.6) / r;
        g.x *= s;
        g.z *= s;
      }
    }
  }

  private gainXp(amount: number): void {
    const p = this.player;
    // 连杀提供额外经验加成（最高 +40%），鼓励贴身连斩
    const comboMul = 1 + Math.min(COMBO_XP_CAP, this.combo * 0.01);
    p.xp += amount * this.stats.xpMul * comboMul;
    while (p.xp >= p.xpNext) {
      p.xp -= p.xpNext;
      p.level++;
      p.xpNext = xpForLevel(p.level);
      this.pendingLevels++;
    }
    if (this.pendingLevels > 0 && this.offers.length === 0 && !this.over) {
      this.openOffers();
    }
  }

  // -------------------------------------------------------------------- fx
  private updateFx(dt: number): void {
    for (let i = 0; i < this.novas.length; i++) {
      const n = this.novas[i];
      n.life -= dt;
      n.radius += (n.hurt ? 12 : 9) * dt;
    }
    for (let i = 0; i < this.chains.length; i++) this.chains[i].life -= dt;

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      p.y += p.vy * dt;
      p.vy -= 16 * dt;
      p.vx *= Math.exp(-dt * 2.2);
      p.vz *= Math.exp(-dt * 2.2);
      if (p.y < 0.02) {
        p.y = 0.02;
        p.vy = Math.abs(p.vy) * 0.25;
      }
    }
    this.updateFloaters(dt);
  }

  emitBurst(x: number, z: number, count: number, color: string, speed: number, size: number): void {
    if (this.particles.length > 760) return;
    const [r, g, b] = hexToRgb(color);
    for (let i = 0; i < count; i++) {
      const a = this.rng.range(0, Math.PI * 2);
      const sp = this.rng.range(speed * 0.25, speed);
      const life = this.rng.range(0.25, 0.7);
      this.particles.push({
        x,
        y: this.rng.range(0.15, 1.0),
        z,
        vx: Math.cos(a) * sp,
        vy: this.rng.range(1.5, 6),
        vz: Math.sin(a) * sp,
        life,
        maxLife: life,
        size: size * this.rng.range(0.6, 1.4),
        r,
        g,
        b,
      });
    }
  }

  private compact(): void {
    compactInPlace(this.enemies);
    compactInPlace(this.gems);
    compactInPlace(this.bolts);
    for (let i = this.novas.length - 1; i >= 0; i--) {
      if (this.novas[i].life <= 0) this.novas.splice(i, 1);
    }
    for (let i = this.chains.length - 1; i >= 0; i--) {
      if (this.chains[i].life <= 0) this.chains.splice(i, 1);
    }
  }

  private updateFloaters(dt: number): void {
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i];
      f.life -= dt;
      if (f.life <= 0) {
        this.floaters.splice(i, 1);
        continue;
      }
      f.y += f.vy * dt;
      f.vy = Math.max(0.7, f.vy - 5 * dt);
    }
  }

  /** 单颗拖尾粒子（冲刺残影） */
  private emitTrail(x: number, z: number, color: string, count: number): void {
    if (this.particles.length > 760) return;
    const [r, g, b] = hexToRgb(color);
    for (let i = 0; i < count; i++) {
      const life = this.rng.range(0.18, 0.34);
      this.particles.push({
        x: x + this.rng.range(-0.25, 0.25),
        y: this.rng.range(0.25, 0.9),
        z: z + this.rng.range(-0.25, 0.25),
        vx: this.rng.range(-0.6, 0.6),
        vy: this.rng.range(0.3, 1.2),
        vz: this.rng.range(-0.6, 0.6),
        life,
        maxLife: life,
        size: this.rng.range(0.12, 0.24),
        r,
        g,
        b,
      });
    }
  }
}

/** In-place stable removal of dead entities without allocating. */
function compactInPlace<T extends { alive: boolean }>(arr: T[]): void {
  let write = 0;
  for (let read = 0; read < arr.length; read++) {
    const item = arr[read];
    if (item.alive) {
      arr[write++] = item;
    }
  }
  arr.length = write;
}
