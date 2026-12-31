/** MOWSTAR 3D 确定性 60 Hz 战斗引擎：走位 / 冲刺 / 四件自动武器 / 敌潮导演 / 双首领 / 升级三选一。 */
import {
  ARENA_RADIUS,
  BOLT_LEVELS,
  BOSS_FINAL_TIME,
  BOSS_FIRST_TIME,
  BOSS_WARN_LEAD,
  CHAPTERS,
  ENEMY_DEFS,
  GEM_CAP,
  METEOR_LEVELS,
  NOVA_LEVELS,
  ORBIT_LEVELS,
  PASSIVE_IDS,
  PASSIVE_MAX,
  PLAYER,
  PLAYER_BOUND,
  PROJ_CAP,
  RUN_DURATION,
  SWARM_CAP,
  WEAPON_IDS,
  WEAPON_MAX,
  chapterAt,
  comboMult,
  xpNeeded,
  type EnemyKind,
  type PassiveId,
  type SfxName,
  type UpgradeId,
  type WeaponId,
} from "./constants";
import { i18n } from "./i18n";
import { makeRng, pick, range, weighted, type Rng } from "./rng";

export type EngineMode = "playing" | "levelup" | "victory" | "dead";
export type VictoryReason = "boss" | "dawn";

export interface InputState {
  moveX: number;
  moveZ: number;
  dash: boolean;
  ult: boolean;
}

export interface PlayerState {
  x: number;
  z: number;
  vx: number;
  vz: number;
  hp: number;
  maxHp: number;
  radius: number;
  facing: number;
  invuln: number;
  hurtFlash: number;
  dashT: number;
  dashCd: number;
  dashDirX: number;
  dashDirZ: number;
  level: number;
  xp: number;
  xpNeed: number;
}

export interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  z: number;
  vx: number;
  vz: number;
  kvx: number;
  kvz: number;
  hp: number;
  maxHp: number;
  radius: number;
  dmg: number;
  speed: number;
  xp: number;
  score: number;
  elite: boolean;
  yaw: number;
  age: number;
  flash: number;
  orbitCd: number;
  contactCd: number;
  stun: number;
  burnT: number;
  burnDps: number;
  burnTick: number;
  cycle: number;
  fireT: number;
  ringT: number;
  meteorT: number;
  summonT: number;
  enraged: boolean;
  isFinalBoss: boolean;
  scale: number;
  dead: boolean;
  lastDash: number;
}

export interface Bolt {
  x: number;
  z: number;
  vx: number;
  vz: number;
  life: number;
  dmg: number;
  speed: number;
  splash: number;
  hitsLeft: number;
  hitIds: number[];
  dead: boolean;
}

export interface Orb {
  x: number;
  z: number;
  vx: number;
  vz: number;
  dmg: number;
  life: number;
  dead: boolean;
}

export interface Gem {
  x: number;
  z: number;
  value: number;
  age: number;
  magnet: boolean;
  phase: number;
  dead: boolean;
}

export interface Pickup {
  kind: "heal" | "magnet" | "star";
  x: number;
  z: number;
  age: number;
  dead: boolean;
}

export interface Strike {
  kind: "meteor" | "pulse" | "boss";
  x: number;
  z: number;
  t: number;
  delay: number;
  radius: number;
  dmg: number;
  burn: number;
  knock: number;
  stun: number;
}

export type FxKind =
  | "slash"
  | "hit"
  | "damage"
  | "kill"
  | "explode"
  | "nova"
  | "ult"
  | "dash"
  | "hurt"
  | "pickup"
  | "levelup"
  | "combo"
  | "bossSpawn"
  | "bossPhase"
  | "bossDie"
  | "bossLeave"
  | "spawn"
  | "orbBurst"
  | "enemyShoot"
  | "notice"
  | "ultReady"
  | "victory"
  | "dead";

export interface FxEvent {
  kind: FxKind;
  x?: number;
  z?: number;
  x2?: number;
  z2?: number;
  r?: number;
  n?: number;
  tone?: number;
  text?: string;
}

export interface Card {
  id: UpgradeId;
  level: number;
  isNew: boolean;
}

export interface EngineStats {
  kills: number;
  elitesKilled: number;
  bossesKilled: number;
  maxCombo: number;
  damageDealt: number;
  damageTaken: number;
  gemsCollected: number;
  ultUses: number;
  dashUses: number;
  cardsTaken: number;
  spawned: number;
}

export interface EngineSnapshot {
  mode: EngineMode;
  time: number;
  score: number;
  kills: number;
  combo: number;
  comboT: number;
  comboMult: number;
  level: number;
  xp: number;
  xpNeed: number;
  hp: number;
  maxHp: number;
  ult: number;
  ultReady: boolean;
  dashCd: number;
  dashCdMax: number;
  dashT: number;
  enemies: number;
  bossHp: number;
  bossMaxHp: number;
  bossName: string;
  bossFinal: boolean;
  chapter: number;
  victoryReason: VictoryReason | null;
  resultScore: number;
  cards: Card[];
  pendingLevelUps: number;
  weapons: Record<WeaponId, number>;
  passives: Record<PassiveId, number>;
  stats: EngineStats;
}

const KIND_ORDER: EnemyKind[] = ["gloop", "spikebug", "gloomstone", "spitter", "boss"];
export function kindIndex(kind: EnemyKind): number {
  return KIND_ORDER.indexOf(kind);
}

function len(x: number, z: number): number {
  return Math.hypot(x, z);
}

export class MowEngine {
  readonly seed: number;
  readonly rng: Rng;
  mode: EngineMode = "playing";
  victoryReason: VictoryReason | null = null;
  time = 0;
  score = 0;
  resultScore = 0;

  player: PlayerState;
  weaponLv: Record<WeaponId, number> = { orbit: 1, bolt: 1, nova: 0, meteor: 0 };
  passiveLv: Record<PassiveId, number> = { speed: 0, vitality: 0, magnet: 0, crit: 0, power: 0, haste: 0 };

  enemies: Enemy[] = [];
  bolts: Bolt[] = [];
  orbs: Orb[] = [];
  gems: Gem[] = [];
  pickups: Pickup[] = [];
  strikes: Strike[] = [];

  choices: Card[] = [];
  pendingLevelUps = 0;

  combo = 0;
  comboT = 0;
  maxCombo = 0;
  ultCharge = 0;
  ultReadyNotified = false;
  ultUses = 0;
  dashSeq = 0;
  dashUses = 0;

  // timing/visual helpers read by session & renderer
  hitstop = 0;
  slowmo = 0;
  trauma = 0;
  ultFlash = 0;

  stats: EngineStats = {
    kills: 0,
    elitesKilled: 0,
    bossesKilled: 0,
    maxCombo: 0,
    damageDealt: 0,
    damageTaken: 0,
    gemsCollected: 0,
    ultUses: 0,
    dashUses: 0,
    cardsTaken: 0,
    spawned: 0,
  };

  private nextId = 1;
  private fxQueue: FxEvent[] = [];
  private sfxQueue: SfxName[] = [];
  private sfxLast: Partial<Record<SfxName, number>> = {};
  private sfxRotate = 0;

  /** 调试 / 测试：关闭敌潮导演后不再自动刷怪与触发首领。 */
  directorEnabled = true;
  /** 调试 / 测试：在指定位置生成一只敌人（绕过导演）。 */
  debugSpawn(kind: EnemyKind, x: number, z: number, elite = false, hp?: number): Enemy {
    return this.spawnEnemy(kind, x, z, elite, 0, hp ? { hp } : undefined);
  }

  clearEnemies(): void {
    this.enemies = [];
  }

  /** 调试 / 测试：绕过无敌帧直接受伤（n >= 当前生命即判负）。 */
  debugHurt(n: number): void {
    this.player.invuln = 0;
    this.player.dashT = 0;
    this.hurtPlayer(n);
  }

  // weapon / director timers
  private orbitAngle = 0;
  private boltT = 0.35;
  private novaT = 1.2;
  private meteorT = 2.0;
  private spawnT = 0.5;
  private surgeT = 14;
  private tFirstWarn = false;
  private tFinalWarn = false;
  private firstBossSpawned = false;
  private finalBossSpawned = false;
  private chapterIdx = 0;

  constructor(seed: number = Math.floor(Math.random() * 0xffffffff)) {
    this.seed = seed >>> 0;
    this.rng = makeRng(this.seed);
    this.player = {
      x: 0,
      z: 0,
      vx: 0,
      vz: 0,
      hp: PLAYER.maxHp,
      maxHp: PLAYER.maxHp,
      radius: PLAYER.radius,
      facing: 0,
      invuln: 1.0,
      hurtFlash: 0,
      dashT: 0,
      dashCd: 0,
      dashDirX: 0,
      dashDirZ: 1,
      level: 1,
      xp: 0,
      xpNeed: xpNeeded(1),
    };
    // opening ring of gentle enemies
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.3;
      this.spawnEnemy("gloop", Math.cos(a) * 8.2, Math.sin(a) * 8.2, false, 0.45);
    }
    this.noticeChapter(0);
  }

  /** 章节开场 / 切换提示（文案随语言切换） */
  private noticeChapter(i: number): void {
    this.pushNotice(
      i18n.t("notice.chapter", {
        n: i18n.t(`chapter.num.${i + 1}`),
        name: i18n.t(`chapter.${i + 1}.name`),
      }),
      3,
    );
  }

  /* ------------------------------------------------------------ queues */

  drainFx(): FxEvent[] {
    const out = this.fxQueue;
    this.fxQueue = [];
    return out;
  }

  drainSfx(): SfxName[] {
    const out = this.sfxQueue;
    this.sfxQueue = [];
    return out;
  }

  clearQueues(): void {
    this.fxQueue.length = 0;
    this.sfxQueue.length = 0;
  }

  private fx(ev: FxEvent): void {
    if (this.fxQueue.length < 400) this.fxQueue.push(ev);
  }

  private sfx(name: SfxName, gap = 0): void {
    const last = this.sfxLast[name];
    if (gap > 0 && last !== undefined && this.time - last < gap) return;
    this.sfxLast[name] = this.time;
    if (this.sfxQueue.length < 80) this.sfxQueue.push(name);
  }

  private pushNotice(text: string, tone: number): void {
    this.fx({ kind: "notice", text, tone });
  }

  /* ------------------------------------------------------------ derived stats */

  get damageMult(): number {
    return 1 + 0.12 * this.passiveLv.power;
  }

  get hasteMult(): number {
    return 1 + 0.1 * this.passiveLv.haste;
  }

  get moveSpeed(): number {
    return PLAYER.speed * (1 + 0.09 * this.passiveLv.speed);
  }

  get magnetRadius(): number {
    return PLAYER.magnet * (1 + 0.35 * this.passiveLv.magnet);
  }

  get critChance(): number {
    return Math.min(0.85, PLAYER.critBase + 0.07 * this.passiveLv.crit);
  }

  get ultReady(): boolean {
    return this.ultCharge >= PLAYER.ultMax;
  }

  get dashCdMax(): number {
    return PLAYER.dashCd;
  }

  /** 渲染层读取回旋月刃的当前轨道参数（不自持角度，避免与引擎失步）。 */
  getOrbitInfo(): { count: number; radius: number; size: number; angle: number; level: number } {
    const lv = this.weaponLv.orbit;
    if (lv <= 0) return { count: 0, radius: 0, size: 1, angle: this.orbitAngle, level: 0 };
    const d = ORBIT_LEVELS[lv - 1];
    return { count: d.count ?? 2, radius: d.radius ?? 2.5, size: d.size ?? 1, angle: this.orbitAngle, level: lv };
  }

  get activeBoss(): Enemy | null {
    for (const e of this.enemies) if (!e.dead && e.kind === "boss") return e;
    return null;
  }

  get snapshot(): EngineSnapshot {
    const boss = this.activeBoss;
    return {
      mode: this.mode,
      time: this.time,
      score: this.score,
      kills: this.stats.kills,
      combo: this.combo,
      comboT: this.comboT,
      comboMult: comboMult(this.combo),
      level: this.player.level,
      xp: this.player.xp,
      xpNeed: this.player.xpNeed,
      hp: this.player.hp,
      maxHp: this.player.maxHp,
      ult: this.ultCharge,
      ultReady: this.ultReady,
      dashCd: this.player.dashCd,
      dashCdMax: PLAYER.dashCd,
      dashT: this.player.dashT,
      enemies: this.enemies.length,
      bossHp: boss ? Math.max(0, boss.hp) : 0,
      bossMaxHp: boss ? boss.maxHp : 0,
      bossName: boss ? i18n.t(boss.isFinalBoss ? "boss.finalName" : "boss.name") : "",
      bossFinal: boss ? boss.isFinalBoss : false,
      chapter: chapterAt(this.time).index,
      victoryReason: this.victoryReason,
      resultScore: this.resultScore,
      cards: this.choices,
      pendingLevelUps: this.pendingLevelUps,
      weapons: { ...this.weaponLv },
      passives: { ...this.passiveLv },
      stats: { ...this.stats },
    };
  }

  /* ------------------------------------------------------------ spawning */

  private spawnEnemy(kind: EnemyKind, x: number, z: number, elite = false, age = 0, opts?: { hp?: number; speed?: number; dmg?: number; isFinalBoss?: boolean; radius?: number; scale?: number; yaw?: number }): Enemy {
    const def = ENEMY_DEFS[kind];
    const t = this.time;
    const isBoss = kind === "boss";
    const hpScale = isBoss ? 1 : 1 + t * 0.0045;
    const dmgScale = isBoss ? 1 : 1 + t * 0.0018;
    const eliteMul = elite ? 3.2 : 1;
    const hp = opts?.hp ?? def.hp * hpScale * eliteMul;
    const e: Enemy = {
      id: this.nextId++,
      kind,
      x,
      z,
      vx: 0,
      vz: 0,
      kvx: 0,
      kvz: 0,
      hp,
      maxHp: hp,
      radius: opts?.radius ?? def.radius * (elite ? 1.28 : 1),
      dmg: opts?.dmg ?? def.dmg * dmgScale * (elite ? 1.3 : 1),
      speed: opts?.speed ?? def.speed * (elite ? 1.08 : 1) * (1 + Math.min(0.14, t * 0.0006)),
      xp: def.xp * (elite ? 4 : 1),
      score: def.score * (elite ? 3 : 1),
      elite,
      yaw: opts?.yaw ?? Math.atan2(-x, -z),
      age,
      flash: 0,
      orbitCd: 0,
      contactCd: 0,
      stun: 0,
      burnT: 0,
      burnDps: 0,
      burnTick: 0,
      cycle: this.rng() * 1.9,
      fireT: 0.8 + this.rng() * 1.6,
      ringT: 2.6,
      meteorT: 3.8,
      summonT: 6.5,
      enraged: false,
      isFinalBoss: !!opts?.isFinalBoss,
      scale: opts?.scale ?? (elite ? 1.34 : 1) * range(this.rng, 0.94, 1.07),
      dead: false,
      lastDash: 0,
    };
    this.enemies.push(e);
    this.stats.spawned++;
    return e;
  }

  private countKind(kind: EnemyKind): number {
    let n = 0;
    for (const e of this.enemies) if (!e.dead && e.kind === kind) n++;
    return n;
  }

  private pickSwarmKind(t: number): EnemyKind {
    const entries: [string, number][] = [
      ["gloop", Math.max(26, 60 - t * 0.12)],
      ["spikebug", 18 + Math.min(16, t / 16)],
      ["gloomstone", t < 22 ? 0 : 9 + Math.min(9, t / 46)],
      ["spitter", t < 38 ? 0 : 7 + Math.min(8, t / 50)],
    ];
    for (let tries = 0; tries < 4; tries++) {
      const k = weighted(this.rng, entries) as EnemyKind;
      if (k === "spitter" && this.countKind("spitter") >= 18) continue;
      if (k === "gloomstone" && this.countKind("gloomstone") >= 22) continue;
      return k;
    }
    return "gloop";
  }

  private spawnPointNearPlayer(minDist = 12.5, maxDist = 15.5): [number, number] {
    const p = this.player;
    const a = this.rng() * Math.PI * 2;
    const d = range(this.rng, minDist, maxDist);
    let x = p.x + Math.cos(a) * d;
    let z = p.z + Math.sin(a) * d;
    const r = len(x, z);
    if (r > ARENA_RADIUS - 0.7) {
      const s = (ARENA_RADIUS - 0.7) / r;
      x *= s;
      z *= s;
    }
    if (len(x - p.x, z - p.z) < 6.5) {
      // got clamped too close to the hero: spawn on the opposite side
      x = p.x - Math.cos(a) * d;
      z = p.z - Math.sin(a) * d;
      const r2 = len(x, z);
      if (r2 > ARENA_RADIUS - 0.7) {
        const s = (ARENA_RADIUS - 0.7) / r2;
        x *= s;
        z *= s;
      }
    }
    return [x, z];
  }

  private eliteChance(t: number): number {
    if (t < 40) return 0;
    return Math.min(0.1, 0.025 + (t - 40) * 0.00035);
  }

  private spawnSwarmGroup(count: number, t: number): void {
    for (let i = 0; i < count; i++) {
      if (this.enemies.length >= SWARM_CAP) return;
      const kind = this.pickSwarmKind(t);
      const [x, z] = this.spawnPointNearPlayer(12.5, 15.8);
      const elite = this.rng() < this.eliteChance(t) && kind !== "spitter";
      this.spawnEnemy(kind, x, z, elite);
    }
  }

  private spawnSurge(t: number): void {
    const n = Math.min(26, 7 + Math.floor(t / 16));
    const base = this.rng() * Math.PI * 2;
    const dir = this.rng() < 0.5 ? 1 : -1;
    for (let i = 0; i < n; i++) {
      if (this.enemies.length >= SWARM_CAP) break;
      const a = base + dir * (i / n) * Math.PI * 1.7;
      const px = this.player.x;
      const pz = this.player.z;
      let x = px + Math.cos(a) * 13.5;
      let z = pz + Math.sin(a) * 13.5;
      const r = len(x, z);
      if (r > ARENA_RADIUS - 0.8) {
        x *= (ARENA_RADIUS - 0.8) / r;
        z *= (ARENA_RADIUS - 0.8) / r;
      }
      const kind = this.pickSwarmKind(t);
      this.spawnEnemy(kind, x, z, this.rng() < this.eliteChance(t) * 1.6 && kind !== "spitter");
    }
    this.sfx("boss_warn", 6);
  }

  private spawnBoss(isFinal: boolean): void {
    // the previous boss leaves when the final boss arrives
    for (const e of this.enemies) {
      if (!e.dead && e.kind === "boss" && !isFinal) continue;
      if (!e.dead && e.kind === "boss") {
        e.dead = true;
        this.fx({ kind: "bossLeave", x: e.x, z: e.z });
      }
    }
    const angle = this.rng() * Math.PI * 2;
    let x = Math.cos(angle) * 8.5;
    let z = Math.sin(angle) * 8.5;
    if (len(x - this.player.x, z - this.player.z) < 6) {
      x = -x;
      z = -z;
    }
    const boss = this.spawnEnemy("boss", x, z, false, 0, {
      hp: isFinal ? 9600 : 2400,
      speed: isFinal ? 2.5 : 2.15,
      dmg: isFinal ? 28 : 22,
      radius: isFinal ? 1.55 : 1.35,
      scale: isFinal ? 1.32 : 1.0,
      isFinalBoss: isFinal,
      yaw: Math.atan2(-x, -z),
    });
    boss.ringT = 2.4;
    boss.meteorT = 3.8;
    boss.summonT = 6.5;
    this.fx({ kind: "bossSpawn", x, z, tone: isFinal ? 1 : 0 });
    this.sfx("bossroar");
    this.hitstop = Math.max(this.hitstop, 0.08);
    this.trauma = Math.max(this.trauma, 0.65);
    this.pushNotice(i18n.t(isFinal ? "notice.finalBossSpawn" : "notice.bossSpawn"), 1);
  }

  /* ------------------------------------------------------------ combat helpers */

  private rollDamage(base: number): { dmg: number; crit: boolean } {
    const crit = this.rng() < this.critChance;
    return { dmg: base * (crit ? PLAYER.critMult : 1), crit };
  }

  private addKnock(e: Enemy, dx: number, dz: number, power: number): void {
    const bossMul = e.kind === "boss" ? (e.isFinalBoss ? 0.12 : 0.22) : 1;
    const l = len(dx, dz) || 1;
    e.kvx += (dx / l) * power * bossMul;
    e.kvz += (dz / l) * power * bossMul;
  }

  private applyBurn(e: Enemy, dps: number, time = 1.8): void {
    if (dps <= 0 || e.dead) return;
    e.burnDps = Math.max(e.burnDps, dps * this.damageMult);
    e.burnT = Math.max(e.burnT, time);
  }

  /** `dmg` is the final pre-mitigated number (already crit-multiplied); `crit` only drives feedback. */
  private applyDamage(e: Enemy, dmg: number, crit: boolean, showNumber = true): number {
    if (e.dead) return 0;
    e.hp -= dmg;
    this.stats.damageDealt += dmg;
    e.flash = 0.09;
    if (showNumber && (crit || e.kind === "boss" || dmg >= 45)) {
      this.fx({ kind: "damage", x: e.x, z: e.z, n: Math.round(dmg), tone: crit ? 1 : 0 });
    }
    if (e.hp <= 0) this.killEnemy(e, crit);
    return dmg;
  }

  private damageArea(x: number, z: number, radius: number, baseDmg: number, opts?: { burn?: number; burnDps?: number; knock?: number; stun?: number }): number {
    let hits = 0;
    const n = this.enemies.length;
    for (let i = 0; i < n; i++) {
      const e = this.enemies[i];
      if (e.dead) continue;
      const dx = e.x - x;
      const dz = e.z - z;
      const rr = radius + e.radius * 0.65;
      if (dx * dx + dz * dz > rr * rr) continue;
      const { dmg, crit } = this.rollDamage(baseDmg);
      if (opts?.knock) this.addKnock(e, dx || 0.01, dz || 0.01, opts.knock);
      if (opts?.stun) e.stun = Math.max(e.stun, e.kind === "boss" ? opts.stun * 0.45 : opts.stun);
      if (opts?.burn && opts.burnDps) this.applyBurn(e, opts.burnDps, opts.burn);
      this.applyDamage(e, dmg, crit, e.kind === "boss");
      hits++;
    }
    return hits;
  }

  private dropGem(x: number, z: number, value: number): void {
    if (this.gems.length >= GEM_CAP) {
      // fold into the oldest gem so XP is never lost
      const g = this.gems[0];
      g.value += value;
      return;
    }
    const a = this.rng() * Math.PI * 2;
    const d = range(this.rng, 0.1, 0.7);
    this.gems.push({ x: x + Math.cos(a) * d, z: z + Math.sin(a) * d, value, age: 0, magnet: false, phase: this.rng() * 6.28, dead: false });
  }

  private maybeDropPickup(x: number, z: number, boost = 0): void {
    const r = this.rng();
    const healP = 0.022 + boost;
    const magP = 0.011 + boost * 0.4;
    const starP = 0.008 + boost * 0.3;
    let kind: Pickup["kind"] | null = null;
    if (r < healP) kind = "heal";
    else if (r < healP + magP) kind = "magnet";
    else if (r < healP + magP + starP) kind = "star";
    if (kind) this.pickups.push({ kind, x, z, age: 0, dead: false });
  }

  private addUltCharge(v: number): void {
    if (this.ultCharge >= PLAYER.ultMax) return;
    this.ultCharge = Math.min(PLAYER.ultMax, this.ultCharge + v);
    if (this.ultCharge >= PLAYER.ultMax && !this.ultReadyNotified) {
      this.ultReadyNotified = true;
      this.fx({ kind: "ultReady" });
      this.sfx("nova_ready");
      this.pushNotice(i18n.t("notice.ultReady"), 0);
    }
  }

  private killEnemy(e: Enemy, crit: boolean): void {
    if (e.dead) return;
    e.dead = true;
    const idx = kindIndex(e.kind);
    this.stats.kills++;
    if (e.elite) this.stats.elitesKilled++;
    this.combo++;
    this.comboT = 2.5;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    if (this.maxCombo > this.stats.maxCombo) this.stats.maxCombo = this.maxCombo;
    const mult = comboMult(this.combo);
    this.score += Math.round(e.score * mult);
    const prevMult = comboMult(this.combo - 1);
    if (mult > prevMult) {
      this.fx({ kind: "combo", n: mult });
      this.sfx("combo", 0.25);
    }

    // particles / sound
    this.fx({ kind: "kill", x: e.x, z: e.z, tone: idx, n: e.elite ? 1 : 0, r: e.radius });
    this.sfx(`kill${1 + (this.sfxRotate++ % 3)}` as SfxName, 0.035);

    if (e.kind === "boss") {
      this.stats.bossesKilled++;
      this.fx({ kind: "bossDie", x: e.x, z: e.z, tone: e.isFinalBoss ? 1 : 0, r: e.radius });
      this.sfx("bossdie");
      this.hitstop = Math.max(this.hitstop, 0.15);
      this.slowmo = Math.max(this.slowmo, e.isFinalBoss ? 0.7 : 0.5);
      this.trauma = Math.max(this.trauma, 0.95);
      this.ultFlash = Math.max(this.ultFlash, 0.6);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        this.dropGem(e.x + Math.cos(a) * 1.2, e.z + Math.sin(a) * 1.2, e.isFinalBoss ? 5 : 3);
      }
      this.pickups.push({ kind: "heal", x: e.x + 0.8, z: e.z, age: 0, dead: false });
      this.pickups.push({ kind: "magnet", x: e.x - 0.8, z: e.z, age: 0, dead: false });
      this.addUltCharge(14);
      if (e.isFinalBoss) {
        this.finishVictory("boss");
        return;
      }
      this.pushNotice(i18n.t("notice.bossDown"), 0);
      return;
    }

    // regular drops
    this.dropGem(e.x, e.z, e.xp);
    if (e.kind === "gloomstone") {
      // splits into two small gloops
      const baseHp = 14 * (1 + this.time * 0.0045);
      for (let i = 0; i < 2; i++) {
        if (this.enemies.length >= SWARM_CAP) break;
        const a = this.rng() * Math.PI * 2;
        this.spawnEnemy("gloop", e.x + Math.cos(a) * 0.6, e.z + Math.sin(a) * 0.6, false, 0.1, {
          hp: baseHp,
          speed: ENEMY_DEFS.gloop.speed * 1.12,
          radius: 0.34,
          scale: 0.72,
        });
      }
      this.fx({ kind: "explode", x: e.x, z: e.z, r: 1.6, tone: 3 });
    }
    if (e.elite) this.maybeDropPickup(e.x, e.z, 0.16);
    else this.maybeDropPickup(e.x, e.z, 0);
    this.addUltCharge(e.elite ? 3.2 : 0.95);

    // death blast for elite gloomstones (small, enemy-only)
    if (e.elite && e.kind === "gloomstone") {
      this.damageArea(e.x, e.z, 2.2, 24 * this.damageMult);
      this.fx({ kind: "explode", x: e.x, z: e.z, r: 2.2, tone: 3 });
      this.trauma = Math.max(this.trauma, 0.25);
    }
    if (crit) this.fx({ kind: "hit", x: e.x, z: e.z, tone: 1 });
  }

  private collectGem(g: Gem): void {
    if (g.dead) return;
    g.dead = true;
    this.stats.gemsCollected++;
    this.player.xp += g.value;
    this.sfx("gem", 0.055);
    this.fx({ kind: "pickup", x: g.x, z: g.z, tone: 0 });
    while (this.player.xp >= this.player.xpNeed) {
      this.player.xp -= this.player.xpNeed;
      this.player.level++;
      this.player.xpNeed = xpNeeded(this.player.level);
      this.pendingLevelUps++;
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + 4);
    }
  }

  private applyUpgrade(id: UpgradeId): void {
    if (id === "orbit" || id === "bolt" || id === "nova" || id === "meteor") {
      if (this.weaponLv[id] < WEAPON_MAX) this.weaponLv[id]++;
    } else {
      if (this.passiveLv[id] < PASSIVE_MAX[id]) this.passiveLv[id]++;
      if (id === "vitality") {
        this.player.maxHp += 25;
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 25);
      }
    }
    this.stats.cardsTaken++;
  }

  private rollCards(): Card[] {
    const cands: { id: UpgradeId; w: number }[] = [];
    let unowned: UpgradeId[] = [];
    for (const id of WEAPON_IDS) {
      const lv = this.weaponLv[id];
      if (lv >= WEAPON_MAX) continue;
      if (lv === 0) {
        cands.push({ id, w: 1.5 });
        unowned.push(id);
      } else {
        cands.push({ id, w: 1.1 });
      }
    }
    for (const id of PASSIVE_IDS) {
      if (this.passiveLv[id] >= PASSIVE_MAX[id]) continue;
      cands.push({ id, w: 0.95 });
    }
    const out: Card[] = [];
    // guarantee an early new weapon so the second/third level-up already opens new toys
    if (this.stats.cardsTaken < 2 && unowned.length > 0) {
      const id = pick(this.rng, unowned);
      out.push({ id, level: 1, isNew: true });
      unowned = unowned.filter((u) => u !== id);
      for (let i = cands.length - 1; i >= 0; i--) if (cands[i].id === id) cands.splice(i, 1);
    }
    let guard = 0;
    while (out.length < 3 && cands.length > 0 && guard++ < 30) {
      let total = 0;
      for (const c of cands) total += c.w;
      let r = this.rng() * total;
      let idx = 0;
      for (let i = 0; i < cands.length; i++) {
        r -= cands[i].w;
        if (r <= 0) {
          idx = i;
          break;
        }
        idx = i;
      }
      const chosen = cands.splice(idx, 1)[0];
      const cur = this.currentLevel(chosen.id);
      out.push({ id: chosen.id, level: cur + 1, isNew: cur === 0 });
    }
    return out.slice(0, 3);
  }

  currentLevel(id: UpgradeId): number {
    if (id === "orbit" || id === "bolt" || id === "nova" || id === "meteor") return this.weaponLv[id];
    return this.passiveLv[id];
  }

  private openLevelUp(): void {
    this.choices = this.rollCards();
    this.mode = "levelup";
    this.fx({ kind: "levelup", x: this.player.x, z: this.player.z, n: this.player.level });
    this.sfx("levelup");
  }

  chooseUpgrade(index: number): boolean {
    if (this.mode !== "levelup" || index < 0 || index >= this.choices.length) return false;
    const card = this.choices[index];
    this.applyUpgrade(card.id);
    this.pendingLevelUps = Math.max(0, this.pendingLevelUps - 1);
    this.sfx("choose");
    this.fx({ kind: "pickup", x: this.player.x, z: this.player.z, tone: 4 });
    if (this.pendingLevelUps > 0) {
      this.choices = this.rollCards();
    } else {
      this.choices = [];
      this.mode = "playing";
    }
    return true;
  }

  /** 自动挑选当前最需要的强化（供调试机器人 / 自动跳过使用）。 */
  autoPickCard(): number {
    if (this.mode !== "levelup") return -1;
    const scoreOf = (c: Card): number => {
      if (c.id === "orbit") return c.level >= 4 ? 9 : 8;
      if (c.id === "bolt") return c.level >= 4 ? 8.5 : 7.5;
      if (c.id === "nova") return c.isNew ? 10 : 7;
      if (c.id === "meteor") return c.isNew ? 10 : 7.4;
      if (c.id === "power") return 6.8;
      if (c.id === "haste") return 6.6;
      if (c.id === "crit") return 6.2;
      if (c.id === "vitality") return this.player.hp < this.player.maxHp * 0.6 ? 8 : 5;
      if (c.id === "magnet") return 4.5;
      return 4.8;
    };
    let best = 0;
    for (let i = 1; i < this.choices.length; i++) if (scoreOf(this.choices[i]) > scoreOf(this.choices[best])) best = i;
    return best;
  }

  /* ------------------------------------------------------------ player actions */

  private hurtPlayer(rawDmg: number): void {
    const p = this.player;
    if (p.invuln > 0 || p.dashT > 0 || this.mode !== "playing") return;
    p.hp -= rawDmg;
    this.stats.damageTaken += rawDmg;
    p.invuln = PLAYER.invuln;
    p.hurtFlash = 0.35;
    this.hitstop = Math.max(this.hitstop, 0.055);
    this.trauma = Math.max(this.trauma, 0.55);
    this.combo = 0;
    this.comboT = 0;
    this.fx({ kind: "hurt", x: p.x, z: p.z, n: Math.round(rawDmg) });
    this.sfx("hurt");
    if (p.hp <= 0) {
      p.hp = 0;
      this.mode = "dead";
      this.resultScore = this.score;
      this.fx({ kind: "dead", x: p.x, z: p.z });
      this.slowmo = Math.max(this.slowmo, 0.8);
      this.trauma = Math.max(this.trauma, 0.9);
    }
  }

  private finishVictory(reason: VictoryReason): void {
    if (this.mode === "victory" || this.mode === "dead") return;
    this.mode = "victory";
    this.victoryReason = reason;
    const timeBonus = reason === "boss" ? Math.round((RUN_DURATION - this.time) * 12) : 0;
    const clearBonus = 2000 + timeBonus + Math.round(this.player.hp) * 4;
    this.score += Math.max(0, clearBonus);
    this.resultScore = this.score;
    this.orbClear();
    this.fx({ kind: "victory", x: this.player.x, z: this.player.z, tone: reason === "boss" ? 1 : 0 });
    this.sfx("victory");
    this.slowmo = Math.max(this.slowmo, 0.6);
    this.trauma = Math.max(this.trauma, 0.6);
    this.ultFlash = Math.max(this.ultFlash, 0.5);
  }

  private orbClear(): void {
    for (const o of this.orbs) o.dead = true;
    this.orbs.length = 0;
  }

  private tryDash(input: InputState): boolean {
    const p = this.player;
    if (p.dashCd > 0 || p.dashT > 0 || this.mode !== "playing") return false;
    let dx = input.moveX;
    let dz = input.moveZ;
    const l = len(dx, dz);
    if (l > 0.12) {
      dx /= l;
      dz /= l;
    } else {
      dx = Math.sin(p.facing);
      dz = Math.cos(p.facing);
      if (len(dx, dz) < 0.01) dz = 1;
    }
    p.dashDirX = dx;
    p.dashDirZ = dz;
    p.dashT = PLAYER.dashTime;
    p.dashCd = PLAYER.dashCd;
    p.invuln = Math.max(p.invuln, PLAYER.dashInvuln);
    p.facing = Math.atan2(dx, dz);
    this.dashSeq++;
    this.dashUses++;
    this.stats.dashUses++;
    this.sfx("dash", 0.08);
    this.fx({ kind: "dash", x: p.x, z: p.z, x2: p.x + dx * 4.4, z2: p.z + dz * 4.4 });
    return true;
  }

  private tryUlt(): boolean {
    if (this.ultCharge < PLAYER.ultMax || this.mode !== "playing") return false;
    const p = this.player;
    this.ultCharge = 0;
    this.ultReadyNotified = false;
    this.ultUses++;
    this.stats.ultUses++;
    p.invuln = Math.max(p.invuln, 0.85);
    this.hitstop = Math.max(this.hitstop, 0.1);
    this.slowmo = Math.max(this.slowmo, 0.5);
    this.trauma = Math.max(this.trauma, 1);
    this.ultFlash = 0.7;
    this.sfx("ult");
    this.fx({ kind: "ult", x: p.x, z: p.z, r: PLAYER.ultRadius });
    this.damageArea(p.x, p.z, PLAYER.ultRadius, PLAYER.ultDamage * this.damageMult, {
      knock: 15,
      stun: PLAYER.ultStun,
    });
    this.orbClear();
    // vacuum all gems on the field
    for (const g of this.gems) g.magnet = true;
    this.trauma = Math.max(this.trauma, 0.7);
    return true;
  }

  /* ------------------------------------------------------------ step */

  step(dt: number, input: InputState): void {
    if (this.mode !== "playing") {
      input.dash = false;
      input.ult = false;
      return;
    }

    this.time = Math.min(RUN_DURATION, this.time + dt);
    const p = this.player;

    // timers
    p.invuln = Math.max(0, p.invuln - dt);
    p.hurtFlash = Math.max(0, p.hurtFlash - dt);
    p.dashCd = Math.max(0, p.dashCd - dt);
    if (this.comboT > 0) {
      this.comboT -= dt;
      if (this.comboT <= 0) this.combo = 0;
    }

    // input actions
    if (input.ult) this.tryUlt();
    if (input.dash) this.tryDash(input);
    input.dash = false;
    input.ult = false;

    // movement
    let mx = input.moveX;
    let mz = input.moveZ;
    const ml = len(mx, mz);
    if (ml > 0.08) {
      if (ml > 1) {
        mx /= ml;
        mz /= ml;
      }
    } else {
      mx = 0;
      mz = 0;
    }
    if (p.dashT > 0) {
      p.dashT = Math.max(0, p.dashT - dt);
      p.vx = p.dashDirX * PLAYER.dashSpeed;
      p.vz = p.dashDirZ * PLAYER.dashSpeed;
      p.facing = Math.atan2(p.dashDirX, p.dashDirZ);
    } else {
      p.vx = mx * this.moveSpeed;
      p.vz = mz * this.moveSpeed;
      if (ml > 0.08) p.facing = Math.atan2(mx, mz);
    }
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    const pr = len(p.x, p.z);
    if (pr > PLAYER_BOUND) {
      p.x *= PLAYER_BOUND / pr;
      p.z *= PLAYER_BOUND / pr;
    }

    // dash damage
    if (p.dashT > 0) {
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        if (e.dead || e.lastDash === this.dashSeq) continue;
        const dx = e.x - p.x;
        const dz = e.z - p.z;
        const rr = e.radius + 1.0;
        if (dx * dx + dz * dz > rr * rr) continue;
        e.lastDash = this.dashSeq;
        const { dmg, crit } = this.rollDamage(PLAYER.dashDamage * this.damageMult);
        this.addKnock(e, p.dashDirX * 0.7 + dx * 0.3, p.dashDirZ * 0.7 + dz * 0.3, 6.5);
        this.fx({ kind: "slash", x: e.x, z: e.z, r: 0.7, tone: 2 });
        this.sfx(`slice${1 + (this.sfxRotate++ % 3)}` as SfxName, 0.05);
        this.applyDamage(e, dmg, crit, true);
      }
    }

    // orbit blades
    const orbitLv = this.weaponLv.orbit;
    if (orbitLv > 0) {
      const def = ORBIT_LEVELS[orbitLv - 1];
      const count = def.count ?? 2;
      const orbitR = def.radius ?? 2.5;
      const spin = (def.spin ?? 2.6) * this.hasteMult;
      const size = def.size ?? 1;
      const burn = def.burn ?? 0;
      this.orbitAngle = (this.orbitAngle + spin * dt) % (Math.PI * 2);
      const bladeHitR = 0.52 * size;
      // snapshot so enemies spawned mid-sweep (gloomstone splits, ...) are not hit in the same tick
      const orbitEnemyCount = this.enemies.length;
      for (let b = 0; b < count; b++) {
        const a = this.orbitAngle + (b / count) * Math.PI * 2;
        const bx = p.x + Math.cos(a) * orbitR;
        const bz = p.z + Math.sin(a) * orbitR;
        for (let i = 0; i < orbitEnemyCount; i++) {
          const e = this.enemies[i];
          if (e.dead || e.orbitCd > 0) continue;
          const dx = e.x - bx;
          const dz = e.z - bz;
          const rr = bladeHitR + e.radius;
          if (dx * dx + dz * dz > rr * rr) continue;
          e.orbitCd = 0.3;
          const { dmg, crit } = this.rollDamage((def.dmg ?? 15) * this.damageMult);
          if (burn > 0) this.applyBurn(e, burn);
          this.addKnock(e, e.x - p.x, e.z - p.z, 3.0);
          this.applyDamage(e, dmg, crit, true);
          this.fx({ kind: "slash", x: e.x, z: e.z, r: bladeHitR + 0.25, tone: crit ? 1 : 0 });
          this.sfx(`slice${1 + (this.sfxRotate++ % 3)}` as SfxName, 0.06);
        }
      }
    }

    // star bolts
    const boltLv = this.weaponLv.bolt;
    if (boltLv > 0) {
      const def = BOLT_LEVELS[boltLv - 1];
      this.boltT -= dt * this.hasteMult;
      if (this.boltT <= 0) {
        const targets = this.nearestEnemies(p.x, p.z, def.count ?? 1);
        if (targets.length > 0) {
          const count = def.count ?? 1;
          const speed = def.speed ?? 24;
          for (let k = 0; k < count; k++) {
            const tgt = targets[Math.min(k, targets.length - 1)];
            let dx = tgt.x - p.x;
            let dz = tgt.z - p.z;
            let a = Math.atan2(dz, dx);
            if (k >= targets.length) a += (k - targets.length + 1) * (k % 2 === 0 ? 0.24 : -0.24);
            dx = Math.cos(a);
            dz = Math.sin(a);
            this.bolts.push({
              x: p.x + dx * 0.6,
              z: p.z + dz * 0.6,
              vx: dx * speed,
              vz: dz * speed,
              life: 1.45,
              dmg: (def.dmg ?? 15) * this.damageMult,
              speed,
              splash: def.splash ?? 0,
              hitsLeft: (def.pierce ?? 0) + 1,
              hitIds: [],
              dead: false,
            });
          }
          this.boltT = (def.cd ?? 0.6) / this.hasteMult;
          this.sfx("bolt", 0.09);
          this.fx({ kind: "slash", x: p.x, z: p.z, r: 0.6, tone: 3 });
        } else {
          this.boltT = 0;
        }
      }
    }

    // nova pulse
    const novaLv = this.weaponLv.nova;
    if (novaLv > 0) {
      const def = NOVA_LEVELS[novaLv - 1];
      const radius = def.radius ?? 3.7;
      this.novaT -= dt * this.hasteMult;
      if (this.novaT <= 0) {
        const near = this.hasEnemyWithin(p.x, p.z, radius + 0.8);
        if (near) {
          this.novaT = def.cd ?? 3.2;
          this.castPulse(radius, (def.dmg ?? 22) * this.damageMult, def.knock ?? 5.5, 0, 0, false);
          if ((def.pulses ?? 1) > 1) {
            this.strikes.push({
              kind: "pulse",
              x: p.x,
              z: p.z,
              t: 0,
              delay: 0.27,
              radius: radius * 1.08,
              dmg: (def.dmg ?? 22) * this.damageMult * 0.7,
              burn: 0,
              knock: (def.knock ?? 5.5) * 1.15,
              stun: 0,
            });
          }
        } else {
          this.novaT = 0;
        }
      }
    }

    // meteor rain
    const meteorLv = this.weaponLv.meteor;
    if (meteorLv > 0) {
      const def = METEOR_LEVELS[meteorLv - 1];
      this.meteorT -= dt * this.hasteMult;
      if (this.meteorT <= 0) {
        const cands = this.enemies.filter((e) => !e.dead && len(e.x - p.x, e.z - p.z) < 16);
        if (cands.length > 0) {
          this.meteorT = def.cd ?? 3.0;
          const count = def.count ?? 1;
          const boss = this.activeBoss;
          for (let k = 0; k < count; k++) {
            let tx: number;
            let tz: number;
            if (k === 0 && boss && this.rng() < 0.35) {
              tx = boss.x + range(this.rng, -1, 1);
              tz = boss.z + range(this.rng, -1, 1);
            } else {
              const tgt = pick(this.rng, cands);
              tx = tgt.x + range(this.rng, -1.2, 1.2);
              tz = tgt.z + range(this.rng, -1.2, 1.2);
            }
            const r0 = len(tx, tz);
            if (r0 > PLAYER_BOUND + 1.5) {
              tx *= (PLAYER_BOUND + 1.5) / r0;
              tz *= (PLAYER_BOUND + 1.5) / r0;
            }
            this.strikes.push({
              kind: "meteor",
              x: tx,
              z: tz,
              t: 0,
              delay: 0.72,
              radius: def.radius ?? 2.2,
              dmg: (def.dmg ?? 38) * this.damageMult,
              burn: def.burn ?? 0,
              knock: 4.5,
              stun: 0,
            });
          }
          this.sfx("meteor", 0.12);
        } else {
          this.meteorT = 0;
        }
      }
    }

    // bolts update & collisions
    for (let i = 0; i < this.bolts.length; i++) {
      const b = this.bolts[i];
      if (b.dead) continue;
      b.life -= dt;
      b.x += b.vx * dt;
      b.z += b.vz * dt;
      if (b.life <= 0 || len(b.x, b.z) > ARENA_RADIUS + 2) {
        b.dead = true;
        continue;
      }
      for (let j = 0; j < this.enemies.length; j++) {
        const e = this.enemies[j];
        if (e.dead || b.hitIds.includes(e.id)) continue;
        const dx = e.x - b.x;
        const dz = e.z - b.z;
        const rr = e.radius + 0.28;
        if (dx * dx + dz * dz > rr * rr) continue;
        b.hitIds.push(e.id);
        const { dmg, crit } = this.rollDamage(b.dmg);
        this.addKnock(e, b.vx, b.vz, 1.8);
        this.applyDamage(e, dmg, crit, true);
        this.fx({ kind: "hit", x: b.x, z: b.z, tone: crit ? 1 : 0, n: Math.round(dmg) });
        this.sfx("hit", 0.045);
        if (b.splash > 0) {
          this.damageArea(e.x, e.z, b.splash, b.dmg * 0.55, {});
          this.fx({ kind: "explode", x: e.x, z: e.z, r: b.splash, tone: 2 });
        }
        b.hitsLeft--;
        if (b.hitsLeft <= 0) {
          b.dead = true;
          break;
        }
      }
    }

    // strikes (meteors / second pulses / boss meteors)
    for (let i = this.strikes.length - 1; i >= 0; i--) {
      const s = this.strikes[i];
      s.t += dt;
      if (s.t < s.delay) continue;
      this.strikes.splice(i, 1);
      if (s.kind === "meteor") {
        this.damageArea(s.x, s.z, s.radius, s.dmg, { burn: s.burn, burnDps: s.burn, knock: s.knock });
        this.fx({ kind: "explode", x: s.x, z: s.z, r: s.radius, tone: 0 });
        this.sfx("explode", 0.06);
        this.trauma = Math.max(this.trauma, 0.24);
        this.hitstop = Math.max(this.hitstop, 0.022);
      } else if (s.kind === "pulse") {
        this.castPulse(s.radius, s.dmg, s.knock, 0, 0, true);
      } else {
        const dx = p.x - s.x;
        const dz = p.z - s.z;
        if (dx * dx + dz * dz <= (s.radius + p.radius * 0.5) * (s.radius + p.radius * 0.5)) this.hurtPlayer(s.dmg);
        this.fx({ kind: "explode", x: s.x, z: s.z, r: s.radius, tone: 1 });
        this.sfx("explode", 0.08);
        this.trauma = Math.max(this.trauma, 0.3);
      }
    }

    // enemy orbs
    for (let i = 0; i < this.orbs.length; i++) {
      const o = this.orbs[i];
      if (o.dead) continue;
      o.life -= dt;
      o.x += o.vx * dt;
      o.z += o.vz * dt;
      if (o.life <= 0 || len(o.x, o.z) > ARENA_RADIUS + 1.5) {
        o.dead = true;
        continue;
      }
      const dx = p.x - o.x;
      const dz = p.z - o.z;
      const rr = p.radius + 0.34;
      if (dx * dx + dz * dz <= rr * rr) {
        o.dead = true;
        this.fx({ kind: "hit", x: o.x, z: o.z, tone: 2 });
        this.hurtPlayer(o.dmg);
      }
    }

    // enemies update
    this.updateEnemies(dt);

    // gems & pickups
    this.updatePickupsAndGems(dt);

    // director: chapters, warnings, bosses, spawning (skip while dying/won)
    if (this.mode === "playing" && this.directorEnabled) this.updateDirector(dt);

    // compact dead arrays
    this.compact();

    // level up check / end conditions
    if (this.mode === "playing") {
      if (this.time >= RUN_DURATION) {
        this.finishVictory("dawn");
      } else if (this.pendingLevelUps > 0) {
        this.openLevelUp();
      }
    }
  }

  private castPulse(radius: number, dmg: number, knock: number, burn: number, burnDps: number, quiet: boolean): void {
    const p = this.player;
    this.damageArea(p.x, p.z, radius, dmg, { knock, burn, burnDps });
    this.fx({ kind: "nova", x: p.x, z: p.z, r: radius, tone: quiet ? 1 : 0 });
    this.sfx("nova", quiet ? 0.1 : 0.06);
    if (!quiet) {
      this.trauma = Math.max(this.trauma, 0.22);
    }
  }

  private hasEnemyWithin(x: number, z: number, radius: number): boolean {
    const r2 = radius * radius;
    for (const e of this.enemies) {
      if (e.dead) continue;
      const dx = e.x - x;
      const dz = e.z - z;
      if (dx * dx + dz * dz <= r2) return true;
    }
    return false;
  }

  private nearestEnemies(px: number, pz: number, count: number): Enemy[] {
    const list: Enemy[] = [];
    for (const e of this.enemies) if (!e.dead) list.push(e);
    list.sort((a, b) => {
      const da = (a.x - px) * (a.x - px) + (a.z - pz) * (a.z - pz) - (a.kind === "boss" ? 4 : 0);
      const db = (b.x - px) * (b.x - px) + (b.z - pz) * (b.z - pz) - (b.kind === "boss" ? 4 : 0);
      return da - db;
    });
    return list.slice(0, Math.max(1, count));
  }

  private updateEnemies(dt: number): void {
    const p = this.player;
    const n = this.enemies.length;
    for (let i = 0; i < n; i++) {
      const e = this.enemies[i];
      if (e.dead) continue;
      e.age += dt;
      e.flash = Math.max(0, e.flash - dt);
      e.orbitCd = Math.max(0, e.orbitCd - dt);
      e.contactCd = Math.max(0, e.contactCd - dt);
      e.stun = Math.max(0, e.stun - dt);

      // burn dot (ticks 4x per second so kills register cleanly)
      if (e.burnT > 0 && !e.dead) {
        e.burnT -= dt;
        e.burnTick += dt;
        if (e.burnTick >= 0.25) {
          e.burnTick -= 0.25;
          this.applyDamage(e, e.burnDps * 0.25, false, false);
          if (e.dead) continue;
        }
        if (e.burnT <= 0) {
          e.burnT = 0;
          e.burnDps = 0;
        }
      }

      const dx = p.x - e.x;
      const dz = p.z - e.z;
      const dist = Math.hypot(dx, dz) || 0.0001;
      const nx = dx / dist;
      const nz = dz / dist;
      let mx = 0;
      let mz = 0;
      let faceX = nx;
      let faceZ = nz;

      if (e.stun <= 0) {
        if (e.kind === "gloop" || e.kind === "gloomstone") {
          mx = nx * e.speed;
          mz = nz * e.speed;
        } else if (e.kind === "spikebug") {
          e.cycle = (e.cycle + dt) % 1.9;
          const burst = e.cycle < 0.4;
          const sp = burst ? e.speed * 2.45 : e.speed * 0.68;
          mx = nx * sp;
          mz = nz * sp;
        } else if (e.kind === "spitter") {
          if (dist < 5.0) {
            mx = -nx * e.speed;
            mz = -nz * e.speed;
          } else if (dist > 8.6) {
            mx = nx * e.speed;
            mz = nz * e.speed;
          } else {
            mx = -nz * e.speed * 0.65;
            mz = nx * e.speed * 0.65;
          }
          e.fireT -= dt;
          if (e.fireT <= 0 && dist < 16) {
            e.fireT = e.elite ? 2.0 : 2.75;
            this.fireOrb(e, nx, nz, 6.3 + Math.min(2.2, this.time * 0.006), 1, 0);
          }
        } else if (e.kind === "boss") {
          const speed = e.speed * (e.enraged ? 1.22 : 1);
          mx = nx * speed;
          mz = nz * speed;
          if (e.isFinalBoss && !e.enraged && e.hp <= e.maxHp * 0.5) {
            e.enraged = true;
            e.speed *= 1.12;
            e.ringT = Math.min(e.ringT, 1.0);
            e.meteorT = Math.min(e.meteorT, 1.6);
            e.summonT = Math.min(e.summonT, 1.4);
            this.trauma = Math.max(this.trauma, 0.7);
            this.fx({ kind: "bossPhase", x: e.x, z: e.z });
            this.sfx("bossroar");
            this.pushNotice(i18n.t("notice.enrage"), 1);
          }
          this.updateBoss(e, dt, nx, nz, dist);
        }
      }

      // knockback decay
      e.kvx *= Math.exp(-5.2 * dt);
      e.kvz *= Math.exp(-5.2 * dt);
      e.vx = mx + e.kvx;
      e.vz = mz + e.kvz;
      e.x += e.vx * dt;
      e.z += e.vz * dt;
      if (Math.abs(faceX) + Math.abs(faceZ) > 0.01) {
        if (e.kind === "spitter") e.yaw = Math.atan2(nx, nz);
        else if (Math.hypot(e.vx, e.vz) > 0.2 && e.kind !== "boss") e.yaw = Math.atan2(e.vx, e.vz);
        else if (e.kind === "boss") e.yaw = Math.atan2(nx, nz);
      }

      // arena bounds
      const er = len(e.x, e.z);
      const bound = ARENA_RADIUS - (e.kind === "boss" ? 1.1 : 0.4);
      if (er > bound) {
        const s = bound / er;
        e.x *= s;
        e.z *= s;
      }

      // soft body: enemies stop at the hero's edge instead of standing inside the model
      const holdD = e.radius + p.radius + 0.08;
      if (dist < holdD) {
        const push = holdD - dist;
        e.x -= nx * push;
        e.z -= nz * push;
      }

      // contact damage
      if (this.mode === "playing" && e.contactCd <= 0) {
        const px = p.x - e.x;
        const pz = p.z - e.z;
        const rr = e.radius + p.radius + 0.12;
        if (px * px + pz * pz <= rr * rr) {
          if (p.dashT <= 0 && p.invuln <= 0) {
            e.contactCd = 0.85;
            this.hurtPlayer(e.dmg);
            // push the enemy back a little and the hero away
            this.addKnock(e, -px, -pz, 4.0);
            p.x += (px / (Math.hypot(px, pz) || 1)) * 0.45;
            p.z += (pz / (Math.hypot(px, pz) || 1)) * 0.45;
          }
        }
      }
    }

    // separation pass (soft body push, O(n^2) on <= 160 alive enemies)
    const m = this.enemies.length;
    for (let i = 0; i < m; i++) {
      const a = this.enemies[i];
      if (a.dead) continue;
      for (let j = i + 1; j < m; j++) {
        const b = this.enemies[j];
        if (b.dead) continue;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const minD = (a.radius + b.radius) * 0.88;
        if (Math.abs(dx) > minD || Math.abs(dz) > minD) continue;
        const d2 = dx * dx + dz * dz;
        if (d2 >= minD * minD) continue;
        const d = Math.sqrt(d2) || 0.001;
        const push = ((minD - d) / d) * 0.5;
        const wa = a.kind === "boss" ? 0.04 : 1;
        const wb = b.kind === "boss" ? 0.04 : 1;
        a.x -= dx * push * wa;
        a.z -= dz * push * wa;
        b.x += dx * push * wb;
        b.z += dz * push * wb;
      }
    }
  }

  private fireOrb(e: Enemy, nx: number, nz: number, speed: number, count: number, spread: number): void {
    if (this.orbs.length > PROJ_CAP - count) return;
    const base = Math.atan2(nx, nz);
    for (let i = 0; i < count; i++) {
      const a = base + (i - (count - 1) / 2) * spread;
      this.orbs.push({
        x: e.x + Math.sin(a) * (e.radius + 0.25),
        z: e.z + Math.cos(a) * (e.radius + 0.25),
        vx: Math.sin(a) * speed,
        vz: Math.cos(a) * speed,
        dmg: e.kind === "boss" ? e.dmg * 0.55 : e.dmg,
        life: 6.5,
        dead: false,
      });
    }
    this.fx({ kind: "enemyShoot", x: e.x, z: e.z });
    this.sfx("enemy_shot", 0.1);
  }

  private updateBoss(e: Enemy, dt: number, nx: number, nz: number, dist: number): void {
    const enraged = e.enraged;
    // radial orb ring
    e.ringT -= dt;
    if (e.ringT <= 0 && dist < 22) {
      e.ringT = enraged ? 2.7 : 3.5;
      const count = enraged ? 14 : 9;
      const off = this.rng() * Math.PI * 2;
      const speed = enraged ? 6.0 : 5.2;
      if (this.orbs.length < PROJ_CAP - count) {
        for (let i = 0; i < count; i++) {
          const a = off + (i / count) * Math.PI * 2;
          this.orbs.push({
            x: e.x + Math.sin(a) * (e.radius + 0.3),
            z: e.z + Math.cos(a) * (e.radius + 0.3),
            vx: Math.sin(a) * speed,
            vz: Math.cos(a) * speed,
            dmg: e.dmg * 0.45,
            life: 6.5,
            dead: false,
          });
        }
        this.fx({ kind: "orbBurst", x: e.x, z: e.z, n: count });
        this.sfx("enemy_shot", 0.06);
      }
    }
    // telegraphed meteor rain around the player
    e.meteorT -= dt;
    if (e.meteorT <= 0) {
      e.meteorT = enraged ? 4.8 : 6.3;
      const p = this.player;
      const count = enraged ? 6 : 4;
      for (let i = 0; i < count; i++) {
        let tx = p.x;
        let tz = p.z;
        if (i > 0) {
          const a = this.rng() * Math.PI * 2;
          const d = range(this.rng, 1.5, 5.2);
          tx += Math.cos(a) * d;
          tz += Math.sin(a) * d;
        }
        const rr = len(tx, tz);
        if (rr > PLAYER_BOUND + 1.6) {
          tx *= (PLAYER_BOUND + 1.6) / rr;
          tz *= (PLAYER_BOUND + 1.6) / rr;
        }
        this.strikes.push({
          kind: "boss",
          x: tx,
          z: tz,
          t: 0,
          delay: 1.1,
          radius: 1.85,
          dmg: e.isFinalBoss ? 18 : 14,
          burn: 0,
          knock: 0,
          stun: 0,
        });
      }
      this.sfx("boss_warn", 0.5);
      this.fx({ kind: "orbBurst", x: e.x, z: e.z, n: 0 });
    }
    // summon minions
    e.summonT -= dt;
    if (e.summonT <= 0) {
      e.summonT = enraged ? 5.4 : 8.2;
      const count = enraged ? 7 : 4;
      let spawned = 0;
      for (let i = 0; i < count; i++) {
        if (this.enemies.length >= SWARM_CAP - 2) break;
        const a = this.rng() * Math.PI * 2;
        const d = range(this.rng, 2.4, 4.4);
        let x = e.x + Math.cos(a) * d;
        let z = e.z + Math.sin(a) * d;
        const rr = len(x, z);
        if (rr > ARENA_RADIUS - 0.8) {
          x *= (ARENA_RADIUS - 0.8) / rr;
          z *= (ARENA_RADIUS - 0.8) / rr;
        }
        this.spawnEnemy(this.rng() < 0.65 ? "gloop" : "spikebug", x, z, false, 0.05);
        spawned++;
      }
      if (spawned > 0) {
        this.fx({ kind: "spawn", x: e.x, z: e.z, n: spawned, r: 4.2 });
      }
    }
    void nx;
    void nz;
  }

  private updatePickupsAndGems(dt: number): void {
    const p = this.player;
    // gems
    const magnetR = this.magnetRadius;
    for (let i = 0; i < this.gems.length; i++) {
      const g = this.gems[i];
      if (g.dead) continue;
      g.age += dt;
      if (g.age > 40) {
        g.dead = true;
        continue;
      }
      const dx = p.x - g.x;
      const dz = p.z - g.z;
      const d2 = dx * dx + dz * dz;
      if (!g.magnet && d2 <= magnetR * magnetR) g.magnet = true;
      if (g.magnet) {
        const d = Math.sqrt(d2) || 0.0001;
        const speed = Math.min(26, 9 + g.age * 1.2 + (30 * dt) / d);
        const step = Math.min(d, speed * dt * (d < 3 ? 1.5 : 1));
        g.x += (dx / d) * step;
        g.z += (dz / d) * step;
      }
      if (d2 <= 0.62 * 0.62) this.collectGem(g);
    }
    // pickups
    for (let i = 0; i < this.pickups.length; i++) {
      const k = this.pickups[i];
      if (k.dead) continue;
      k.age += dt;
      if (k.age > 22) {
        k.dead = true;
        continue;
      }
      const dx = p.x - k.x;
      const dz = p.z - k.z;
      const rr = p.radius + 0.95;
      if (dx * dx + dz * dz > rr * rr) continue;
      k.dead = true;
      if (k.kind === "heal") {
        const before = p.hp;
        p.hp = Math.min(p.maxHp, p.hp + 24);
        this.fx({ kind: "pickup", x: k.x, z: k.z, tone: 1, n: Math.round(p.hp - before) });
        this.sfx("heal");
      } else if (k.kind === "magnet") {
        for (const g of this.gems) if (!g.dead) g.magnet = true;
        this.fx({ kind: "pickup", x: k.x, z: k.z, tone: 2 });
        this.sfx("pickup");
        this.pushNotice(i18n.t("notice.magnet"), 2);
      } else {
        this.addUltCharge(25);
        this.score += 150;
        this.fx({ kind: "pickup", x: k.x, z: k.z, tone: 3 });
        this.sfx("pickup");
      }
    }
  }

  private updateDirector(dt: number): void {
    const t = this.time;

    // chapter transitions
    for (let i = this.chapterIdx + 1; i < CHAPTERS.length; i++) {
      if (t >= CHAPTERS[i].at) {
        this.chapterIdx = i;
        this.noticeChapter(i);
        this.sfx("combo", 0.3);
      }
    }

    // boss warnings & spawns
    if (!this.tFirstWarn && t >= BOSS_FIRST_TIME - BOSS_WARN_LEAD) {
      this.tFirstWarn = true;
      this.pushNotice(i18n.t("notice.warn"), 1);
      this.sfx("boss_warn", 0.5);
    }
    if (!this.firstBossSpawned && t >= BOSS_FIRST_TIME) {
      this.firstBossSpawned = true;
      this.spawnBoss(false);
    }
    if (!this.tFinalWarn && t >= BOSS_FINAL_TIME - BOSS_WARN_LEAD) {
      this.tFinalWarn = true;
      this.pushNotice(i18n.t("notice.finalWarn"), 1);
      this.sfx("boss_warn", 0.5);
    }
    if (!this.finalBossSpawned && t >= BOSS_FINAL_TIME) {
      this.finalBossSpawned = true;
      this.spawnBoss(true);
    }

    // gentle early-skip guards: don't spawn before first boss countdown ends
    if (this.enemies.length < SWARM_CAP) {
      const rate = 2.1 + t / 7.6;
      this.spawnT -= dt;
      if (this.spawnT <= 0) {
        this.spawnT = 1 / rate;
        const group = 1 + (this.rng() < 0.48 ? 1 : 0) + (t > 55 && this.rng() < 0.38 ? 1 : 0);
        this.spawnSwarmGroup(group, t);
      }
    } else {
      this.spawnT = 0.12;
    }

    // periodic ring surges
    this.surgeT -= dt;
    if (this.surgeT <= 0) {
      this.surgeT = Math.max(15, 25 - t * 0.03);
      this.spawnSurge(t);
      this.fx({ kind: "spawn", x: this.player.x, z: this.player.z, r: 13.5, n: 0 });
      const n = 7 + Math.floor(t / 16);
      this.pushNotice(i18n.t("notice.surge", { n: Math.min(26, n) }), 2);
    }
  }

  private compact(): void {
    if (this.enemies.some((e) => e.dead)) this.enemies = this.enemies.filter((e) => !e.dead);
    if (this.bolts.some((b) => b.dead)) this.bolts = this.bolts.filter((b) => !b.dead);
    if (this.orbs.some((o) => o.dead)) this.orbs = this.orbs.filter((o) => !o.dead);
    if (this.gems.some((g) => g.dead)) this.gems = this.gems.filter((g) => !g.dead);
    if (this.pickups.some((k) => k.dead)) this.pickups = this.pickups.filter((k) => !k.dead);
  }

  /* ------------------------------------------------------------ debug helpers */

  /** game-flow total XP estimate used by tests / debug. */
  totalXp(): number {
    let xp = this.player.xp;
    for (let l = 1; l < this.player.level; l++) xp += xpNeeded(l);
    return xp;
  }

  info(): Record<string, unknown> {
    const s = this.snapshot;
    return {
      mode: s.mode,
      time: +s.time.toFixed(2),
      score: s.score,
      hp: +s.hp.toFixed(1),
      maxHp: s.maxHp,
      level: s.level,
      kills: s.kills,
      combo: s.combo,
      ult: +s.ult.toFixed(1),
      enemies: this.enemies.length,
      gems: this.gems.length,
      bolts: this.bolts.length,
      orbs: this.orbs.length,
      strikes: this.strikes.length,
      bossHp: +s.bossHp.toFixed(1),
      bossMaxHp: +s.bossMaxHp.toFixed(1),
      chapter: s.chapter,
      weapons: s.weapons,
      passives: s.passives,
      stats: s.stats,
      victoryReason: s.victoryReason,
      resultScore: s.resultScore,
    };
  }
}

export { PLAYER_BOUND, ARENA_RADIUS };
