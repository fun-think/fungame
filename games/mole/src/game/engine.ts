/** 锤锤地鼠核心引擎：确定性 60 Hz 固定步进规则（不依赖 React / three / DOM）。 */
import {
  FIRST_SPAWN,
  FRENZY_MULT,
  FRENZY_TIME,
  GOLDEN_TIME,
  HEARTS,
  HELMET_RECOVER,
  HITSTOP,
  HIT_TIME,
  HOLES,
  JAM_TIME,
  PHASES,
  RETREAT_TIME,
  RISE_TIME,
  ROUND_TIME,
  SCORE,
  STAR_GAIN,
  STAR_MAX,
  SWING_CD,
  SWING_IMPACT,
  SWING_TOTAL,
  TICK,
  comboMult,
  holeX,
  holeZ,
  phaseAt,
  type MoleKind,
  type PhaseDef,
} from "./constants";

export type SfxName =
  | "pop"
  | "whack"
  | "miss"
  | "clang"
  | "golden"
  | "bomb"
  | "fizzle"
  | "escape"
  | "combo"
  | "star"
  | "tick"
  | "fuse"
  | "win"
  | "gameover"
  | "ui";

export type FxKind =
  | "pop"
  | "bonk"
  | "clang"
  | "golden"
  | "bomb"
  | "defuse"
  | "miss"
  | "escape"
  | "frenzy"
  | "frenzyEnd"
  | "combo"
  | "phase"
  | "over";

export type FxTone = "gold" | "red" | "cyan" | "green";

export interface FxEvent {
  kind: FxKind;
  /** 地洞编号 0..8；-1 表示全局事件 */
  slot: number;
  x: number;
  z: number;
  n?: number;
  text?: string;
  tone?: FxTone;
  big?: boolean;
  dir?: number;
}

/** 输入意图：每 tick 消费一次；swingSlot = -1 表示不挥锤，frenzy = true 表示发动星锤狂热。 */
export interface InputState {
  swingSlot: number;
  frenzy: boolean;
}

export type MoleState = "rising" | "up" | "retreat" | "hit";

export interface Mole {
  id: number;
  slot: number;
  kind: MoleKind;
  state: MoleState;
  /** 当前状态已持续时间（秒） */
  t: number;
  /** 露头停留时长（秒） */
  upDur: number;
  /** 铁盔是否还戴着（仅 kind === "helmet"） */
  helmet: boolean;
  /** 视觉摆动相位 */
  bob: number;
  /** 被敲飞的方向 -1 / 1 */
  hitDir: number;
}

export type SwingResult = "none" | "bonk" | "clang" | "golden" | "bomb" | "miss" | "defuse";

export interface Swing {
  slot: number;
  /** 从起手开始的秒数 */
  t: number;
  impact: boolean;
  result: SwingResult;
}

export type EngineStatus = "playing" | "over";
export type OverReason = "time" | "hearts" | null;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class MoleEngine {
  readonly seed: number;
  private rng: () => number;

  moles: Mole[] = [];
  bySlot: (Mole | null)[] = new Array<Mole | null>(HOLES).fill(null);
  private nextId = 1;

  swing: Swing | null = null;
  swingCd = 0;
  jam = 0;
  frenzyT = 0;
  star = 0;
  hearts: number = HEARTS;
  score = 0;
  combo = 0;
  maxCombo = 0;
  elapsed = 0;
  timeLeft: number = ROUND_TIME;
  phaseIndex = 0;
  status: EngineStatus = "playing";
  overReason: OverReason = null;
  /** 0..1，镜头震动强度（随时间衰减） */
  shake = 0;
  /** 命中定格：由会话层在 > 0 时暂停引擎步进 */
  hitstop = 0;
  /** 自动出洞（测试 / QA 可关闭，只用 debugSpawn 摆场景） */
  autoSpawn = true;

  // 统计
  swings = 0;
  hitSwings = 0;
  bonks = 0;
  autoBonks = 0;
  goldens = 0;
  helmetCracks = 0;
  bombsHit = 0;
  defused = 0;
  escaped = 0;
  frenzyUses = 0;
  bonusTime = 0;

  private spawnTimer = FIRST_SPAWN;
  private lastSlot = -1;
  private lastTickSec = Math.ceil(ROUND_TIME);
  private fx: FxEvent[] = [];
  private sfxQueue: SfxName[] = [];

  constructor(seed?: number) {
    this.seed = (seed ?? (Math.random() * 0x100000000)) >>> 0;
    this.rng = mulberry32(this.seed);
  }

  get mult(): number {
    return comboMult(this.combo);
  }

  get frenzyActive(): boolean {
    return this.frenzyT > 0;
  }

  get starReady(): boolean {
    return this.star >= STAR_MAX && this.frenzyT <= 0;
  }

  get phase(): PhaseDef {
    return PHASES[this.phaseIndex];
  }

  get accuracy(): number {
    return this.swings > 0 ? this.hitSwings / this.swings : 0;
  }

  drainFx(): FxEvent[] {
    const q = this.fx;
    this.fx = [];
    return q;
  }

  drainSfx(): SfxName[] {
    const q = this.sfxQueue;
    this.sfxQueue = [];
    return q;
  }

  private emitFx(e: FxEvent): void {
    this.fx.push(e);
  }

  private emitSfx(n: SfxName): void {
    this.sfxQueue.push(n);
  }

  // 主循环

  step(input: InputState): void {
    if (this.status !== "playing") {
      input.swingSlot = -1;
      input.frenzy = false;
      return;
    }
    this.elapsed += TICK;
    this.timeLeft = Math.max(0, this.timeLeft - TICK);
    if (this.swingCd > 0) this.swingCd = Math.max(0, this.swingCd - TICK);
    if (this.jam > 0) this.jam = Math.max(0, this.jam - TICK);
    if (this.shake > 0) this.shake = Math.max(0, this.shake - TICK * 2.4);
    if (this.frenzyT > 0) {
      this.frenzyT = Math.max(0, this.frenzyT - TICK);
      if (this.frenzyT === 0) this.emitFx({ kind: "frenzyEnd", slot: -1, x: 0, z: 0 });
    }

    // 冷却最后 10 秒的滴答提醒
    if (this.elapsed > 0.6) {
      const sec = Math.ceil(this.timeLeft);
      if (sec !== this.lastTickSec) {
        this.lastTickSec = sec;
        if (sec >= 1 && sec <= 10) this.emitSfx("tick");
      }
    }

    // 输入：先狂热再挥锤
    if (input.frenzy) {
      input.frenzy = false;
      this.tryFrenzy();
    }
    if (input.swingSlot >= 0) {
      const slot = input.swingSlot | 0;
      input.swingSlot = -1;
      this.trySwing(slot);
    }

    // 挥锤动画与命中判定
    if (this.swing) {
      const sw = this.swing;
      sw.t += TICK;
      if (!sw.impact && sw.t >= SWING_IMPACT - 1e-9) {
        sw.impact = true;
        this.resolveSwing(sw);
      }
      if (this.swing && sw.t >= SWING_TOTAL - 1e-9) this.swing = null;
    }

    // 地鼠状态机
    for (let i = this.moles.length - 1; i >= 0; i--) {
      const m = this.moles[i];
      m.t += TICK;
      if (m.state === "rising") {
        if (m.t >= RISE_TIME - 1e-9) {
          m.state = "up";
          m.t = 0;
          if (this.frenzyT > 0 && this.status === "playing") this.frenzyBonk(m);
        }
      } else if (m.state === "up") {
        m.bob += TICK;
        if (m.t >= m.upDur - 1e-9) {
          m.state = "retreat";
          m.t = 0;
        }
      } else if (m.state === "retreat") {
        if (m.t >= RETREAT_TIME - 1e-9) {
          if (m.kind !== "bomb" && this.status === "playing") {
            this.escaped++;
            this.combo = 0;
            this.emitFx({ kind: "escape", slot: m.slot, x: holeX(m.slot), z: holeZ(m.slot) });
            this.emitSfx("escape");
          }
          this.removeMole(i, m);
        }
      } else if (m.state === "hit") {
        if (m.t >= HIT_TIME - 1e-9) this.removeMole(i, m);
      }
    }

    if (this.status !== "playing") return;

    // 阶段推进
    const pi = phaseAt(this.elapsed);
    if (pi !== this.phaseIndex) {
      this.phaseIndex = pi;
      this.emitFx({ kind: "phase", slot: -1, x: 0, z: 0, n: pi, text: PHASES[pi].name });
    }

    // 出洞调度
    this.updateSpawn();

    // 时间耗尽
    if (this.timeLeft <= 0) this.finish("time");
  }

  // 出洞

  private updateSpawn(): void {
    if (!this.autoSpawn) return;
    this.spawnTimer -= TICK;
    if (this.spawnTimer > 0) return;
    const ph = this.phase;
    let active = 0;
    for (const m of this.moles) {
      if (m.state === "rising" || m.state === "up" || m.state === "retreat") active++;
    }
    if (active >= ph.maxUp) {
      this.spawnTimer = 0.1;
      return;
    }
    const free: number[] = [];
    for (let s = 0; s < HOLES; s++) if (!this.bySlot[s]) free.push(s);
    if (!free.length) {
      this.spawnTimer = 0.1;
      return;
    }
    const pool = free.length > 1 ? free.filter((s) => s !== this.lastSlot) : free;
    const slot = pool[Math.min(pool.length - 1, Math.floor(this.rng() * pool.length))];
    const kind = this.pickKind(ph);
    this.spawn(slot, kind, ph.up);
    this.lastSlot = slot;
    this.spawnTimer = ph.interval[0] + (ph.interval[1] - ph.interval[0]) * this.rng();
  }

  private countKind(kind: MoleKind): number {
    let n = 0;
    for (const m of this.moles) if (m.kind === kind && m.state !== "hit") n++;
    return n;
  }

  private pickKind(ph: PhaseDef): MoleKind {
    let total = 0;
    for (const [, w] of ph.weights) total += w;
    let r = this.rng() * total;
    let kind: MoleKind = "mole";
    for (const [k, w] of ph.weights) {
      r -= w;
      if (r <= 0) {
        kind = k;
        break;
      }
    }
    if (kind === "bomb" && this.countKind("bomb") > 0) kind = "mole";
    if (kind === "golden" && this.countKind("golden") > 0) kind = "mole";
    return kind;
  }

  private spawn(slot: number, kind: MoleKind, upDur: number): void {
    const m: Mole = {
      id: this.nextId++,
      slot,
      kind,
      state: "rising",
      t: 0,
      upDur,
      helmet: kind === "helmet",
      bob: this.rng() * Math.PI * 2,
      hitDir: 1,
    };
    this.moles.push(m);
    this.bySlot[slot] = m;
    this.emitFx({
      kind: "pop",
      slot,
      x: holeX(slot),
      z: holeZ(slot),
      tone: kind === "bomb" ? "red" : kind === "golden" ? "gold" : undefined,
    });
    this.emitSfx(kind === "bomb" ? "fuse" : "pop");
  }

  // 挥锤与判定

  private trySwing(slot: number): void {
    if (slot < 0 || slot >= HOLES) return;
    if (this.jam > 0 || this.swingCd > 0) return;
    this.swing = { slot, t: 0, impact: false, result: "none" };
    this.swingCd = SWING_CD;
    this.swings++;
  }

  private resolveSwing(sw: Swing): void {
    const m = this.bySlot[sw.slot];
    const x = holeX(sw.slot);
    const z = holeZ(sw.slot);
    if (!m || m.state === "hit") {
      sw.result = "miss";
      this.miss(sw.slot);
      return;
    }
    if (m.kind === "bomb") {
      if (this.frenzyT > 0) {
        sw.result = "defuse";
        this.defuse(m);
        return;
      }
      sw.result = "bomb";
      this.bombsHit++;
      this.hearts = Math.max(0, this.hearts - 1);
      this.combo = 0;
      this.jam = JAM_TIME;
      this.shake = Math.max(this.shake, 0.85);
      this.hitstop = Math.max(this.hitstop, HITSTOP.bomb);
      this.knock(m, this.rng() < 0.5 ? -1 : 1);
      this.emitFx({ kind: "bomb", slot: sw.slot, x, z, tone: "red", big: true });
      this.emitSfx("bomb");
      if (this.hearts <= 0) this.finish("hearts");
      return;
    }

    const prevTier = comboMult(this.combo);
    this.combo++;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    const mult = comboMult(this.combo);
    const frenzyK = this.frenzyT > 0 ? FRENZY_MULT : 1;
    const dir = this.rng() < 0.5 ? -1 : 1;

    if (m.kind === "helmet" && m.helmet) {
      // 第一锤：把铁盔敲飞，地鼠晕一下再缩回去
      m.helmet = false;
      this.helmetCracks++;
      this.hitSwings++;
      const gain = SCORE.helmetCrack * mult * frenzyK;
      this.score += gain;
      if (this.frenzyT <= 0) this.addStar(STAR_GAIN.helmetCrack);
      m.state = "up";
      m.t = 0;
      m.upDur = HELMET_RECOVER;
      m.bob = 0;
      m.hitDir = dir;
      sw.result = "clang";
      this.shake = Math.max(this.shake, 0.35);
      this.hitstop = Math.max(this.hitstop, HITSTOP.clang);
      this.emitFx({ kind: "clang", slot: sw.slot, x, z, n: gain, text: `+${gain}`, dir });
      this.emitSfx("clang");
      if (comboMult(this.combo) > prevTier) this.comboUp(mult);
      return;
    }

    const base = m.kind === "golden" ? SCORE.golden : m.kind === "helmet" ? SCORE.helmet : SCORE.mole;
    const gain = base * mult * frenzyK;
    this.score += gain;
    this.hitSwings++;
    this.bonks++;
    if (m.kind === "golden") {
      this.goldens++;
      this.timeLeft += GOLDEN_TIME;
      this.bonusTime += GOLDEN_TIME;
    }
    if (this.frenzyT <= 0) this.addStar(m.kind === "golden" || m.kind === "helmet" ? STAR_GAIN.golden : STAR_GAIN.mole);
    sw.result = m.kind === "golden" ? "golden" : "bonk";
    this.shake = Math.max(this.shake, m.kind === "golden" ? 0.42 : 0.24);
    this.hitstop = Math.max(this.hitstop, m.kind === "golden" ? HITSTOP.golden : HITSTOP.bonk);
    this.knock(m, dir);
    this.emitFx({
      kind: m.kind === "golden" ? "golden" : "bonk",
      slot: sw.slot,
      x,
      z,
      n: gain,
      text: `+${gain}`,
      big: m.kind === "golden",
      dir,
    });
    this.emitSfx(m.kind === "golden" ? "golden" : "whack");
    if (comboMult(this.combo) > prevTier) this.comboUp(mult);
  }

  private miss(slot: number): void {
    this.combo = 0;
    this.emitFx({ kind: "miss", slot, x: holeX(slot), z: holeZ(slot) });
    this.emitSfx("miss");
  }

  private knock(m: Mole, dir: number): void {
    m.state = "hit";
    m.t = 0;
    m.hitDir = dir;
  }

  private comboUp(mult: number): void {
    this.emitFx({ kind: "combo", slot: -1, x: 0, z: 0, n: mult, text: `连击 ×${mult}`, tone: "gold" });
    this.emitSfx("combo");
  }

  private addStar(n: number): void {
    this.star = Math.min(STAR_MAX, this.star + n);
  }

  // 星锤狂热

  private tryFrenzy(): void {
    if (this.status !== "playing" || this.frenzyT > 0 || this.star < STAR_MAX) return;
    this.star = 0;
    this.frenzyT = FRENZY_TIME;
    this.frenzyUses++;
    this.shake = Math.max(this.shake, 0.55);
    this.emitFx({ kind: "frenzy", slot: -1, x: 0, z: 0, big: true });
    this.emitSfx("star");
    for (const m of this.moles) {
      if (m.state === "rising" || m.state === "up" || m.state === "retreat") this.frenzyBonk(m);
    }
  }

  private frenzyBonk(m: Mole): void {
    const x = holeX(m.slot);
    const z = holeZ(m.slot);
    if (m.kind === "bomb") {
      this.defuse(m);
      return;
    }
    const prevTier = comboMult(this.combo);
    this.combo++;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    const mult = comboMult(this.combo);
    const helmetWasOn = m.kind === "helmet" && m.helmet;
    const base = m.kind === "golden" ? SCORE.golden : m.kind === "helmet" ? SCORE.helmet : SCORE.mole;
    const gain = base * mult * FRENZY_MULT;
    this.score += gain;
    this.bonks++;
    this.autoBonks++;
    if (m.kind === "golden") {
      this.goldens++;
      this.timeLeft += GOLDEN_TIME;
      this.bonusTime += GOLDEN_TIME;
    }
    this.shake = Math.max(this.shake, 0.3);
    this.hitstop = Math.max(this.hitstop, HITSTOP.bonk);
    const dir = this.rng() < 0.5 ? -1 : 1;
    this.knock(m, dir);
    this.emitFx({
      kind: helmetWasOn ? "clang" : m.kind === "golden" ? "golden" : "bonk",
      slot: m.slot,
      x,
      z,
      n: gain,
      text: `+${gain}`,
      big: m.kind === "golden",
      dir,
    });
    this.emitSfx(helmetWasOn ? "clang" : m.kind === "golden" ? "golden" : "whack");
    if (comboMult(this.combo) > prevTier) this.comboUp(mult);
  }

  private defuse(m: Mole): void {
    this.defused++;
    this.knock(m, this.rng() < 0.5 ? -1 : 1);
    this.emitFx({ kind: "defuse", slot: m.slot, x: holeX(m.slot), z: holeZ(m.slot), text: "拆弹", tone: "cyan" });
    this.emitSfx("fizzle");
  }

  // 结束 / 清理

  private removeMole(index: number, m: Mole): void {
    if (this.bySlot[m.slot] === m) this.bySlot[m.slot] = null;
    this.moles.splice(index, 1);
  }

  private finish(reason: Exclude<OverReason, null>): void {
    if (this.status !== "playing") return;
    this.status = "over";
    this.overReason = reason;
    this.swing = null;
    this.emitFx({ kind: "over", slot: -1, x: 0, z: 0, tone: reason === "hearts" ? "red" : "gold", big: true });
    this.emitSfx(reason === "hearts" ? "gameover" : "win");
  }

  // 调试 / QA 钩子（不参与正常玩法）

  debugSpawn(slot: number, kind: MoleKind, upDur = 3): boolean {
    if (this.status !== "playing" || slot < 0 || slot >= HOLES || this.bySlot[slot]) return false;
    this.spawn(slot, kind, upDur);
    return true;
  }

  debugClear(): void {
    this.moles = [];
    this.bySlot.fill(null);
  }

  debugSkipTo(t: number): void {
    const tt = Math.max(0, Math.min(ROUND_TIME - 0.5, t));
    this.elapsed = tt;
    this.timeLeft = ROUND_TIME - tt;
    this.phaseIndex = phaseAt(tt);
    this.spawnTimer = 0.35;
    this.lastTickSec = Math.ceil(this.timeLeft);
  }

  debugAddStar(n: number): void {
    this.addStar(n);
  }

  debugRemove(slot: number): void {
    const m = this.bySlot[slot];
    if (!m) return;
    const i = this.moles.indexOf(m);
    if (i >= 0) this.removeMole(i, m);
  }
}
