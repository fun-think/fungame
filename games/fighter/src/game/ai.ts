/** 焰雷对决 · CPU 对手：基于反应延迟与战术计划的有限状态 AI（P2 / side 1） */
import { AI_PRESETS, MOVES, SPECIAL_COST, SUPER_COST } from "./constants";
import type { FightEngine } from "./engine";
import type { Difficulty, InputFrame } from "./types";
import { emptyInput } from "./constants";

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Plan = "neutral" | "approach" | "retreat" | "zone" | "attack" | "jumpIn" | "guard" | "dashIn";

export class FightAi {
  readonly difficulty: Difficulty;
  private rng: () => number;
  private nextDecision = 0;
  private nextAttack = 0;
  private plan: Plan = "neutral";
  private planUntil = 0;
  private moveDir = 0;
  private guardUntil = -1;
  private guardCrouch = false;
  private guardKey = "";
  private wantReversal = false;
  private prevOppState = "";
  private prevOppMove = "";
  private reacted = false;
  private jumpAttackAt = -1;
  private dashAt = -1;
  private dashDir = 0;
  private dashStage = 0;
  private lastAttackMove = "";
  private actionPress: { frame: number; key: "light" | "heavy" | "kick" | "special" | "uppercut" | "super" } | null = null;
  private superPressAt = -1;
  private punishReady = 0;
  private superReady = 0;

  constructor(difficulty: Difficulty, seed = 1) {
    this.difficulty = difficulty;
    this.rng = mulberry32(seed);
  }

  reset(seed = 1): void {
    this.rng = mulberry32(seed);
    this.nextDecision = 0; this.nextAttack = 0;
    this.plan = "neutral"; this.planUntil = 0;
    this.moveDir = 0;
    this.guardUntil = -1; this.guardCrouch = false;
    this.prevOppState = ""; this.prevOppMove = ""; this.reacted = false;
    this.jumpAttackAt = -1;
    this.dashAt = -1; this.dashDir = 0; this.dashStage = 0;
    this.lastAttackMove = "";
    this.actionPress = null; this.superPressAt = -1; this.punishReady = 0; this.superReady = 0;
  }

  /** 主入口：读取引擎状态，输出本帧 P2 的输入 */
  decide(engine: FightEngine): InputFrame {
    const inp = emptyInput();
    if (engine.phase !== "fight") return inp;
    const p2 = engine.fighters[1];
    const p1 = engine.fighters[0];
    const frame = engine.frameCount;
    const preset = AI_PRESETS[this.difficulty];

    // 被压制 / 倒地时不做任何操作；一旦进入防御硬直就持续举盾（高难度会一直挡到对手连段结束）
    if (p2.state === "hitstun" || p2.state === "knockdown" || p2.state === "getup" || p2.state === "ko" || p2.state === "blockstun") {
      if (p2.state === "blockstun") {
        inp.guard = true;
        inp.down = this.guardCrouch;
        this.guardUntil = Math.max(this.guardUntil, frame + 4);
      }
      return inp;
    }

    const dist = Math.abs(p1.x - p2.x);
    const dir = p1.x >= p2.x ? 1 : -1; // 朝向 P1 的方向
    const forwardKey: "left" | "right" = dir > 0 ? "right" : "left";
    const backKey: "left" | "right" = dir > 0 ? "left" : "right";
    const canActBase = p2.state === "idle" || p2.state === "walk" || p2.state === "crouch" || p2.state === "guard";

    // 飞来的气功波：按难度决定是否举盾（站防即可）
    const incoming = engine.projectiles.find((p) => p.alive && p.owner === 0 && (p.vx > 0 ? p.x < p2.x : p.x > p2.x));
    if (incoming) {
      const pd = Math.abs(incoming.x - p2.x);
      if (pd < 5.4 && canActBase) {
        if (frame >= this.guardUntil) {
          if (this.rng() < preset.react * preset.block * 1.12) {
            this.guardCrouch = false; this.guardKey = ""; this.wantReversal = false;
            this.guardUntil = frame + 26;
          }
        } else if (pd < 3) {
          // 延长举盾直到气功波命中或飞过
          this.guardUntil = Math.max(this.guardUntil, frame + 4);
        }
      }
    }

    /* ---------------- 1. 读取对手出招并决定防御 / 应对 ---------------- */
    const oppAttacking = p1.state === "attack" || p1.state === "super";
    const oppKey = p1.state + ":" + (p1.move?.id ?? "");
    if (oppAttacking && (!this.reacted || (oppKey !== this.prevOppState + ":" + this.prevOppMove))) {
      this.reacted = true;
      this.onOpponentAttack(engine, p1, p2, p1.move?.id ?? "jab", dist, preset);
    }
    if (!oppAttacking) {
      this.reacted = false;
    }
    this.prevOppState = p1.state;
    this.prevOppMove = p1.move?.id ?? "";
    if (this.wantReversal) {
      this.wantReversal = false;
      if (canActBase && p2.meter >= SPECIAL_COST && dist <= 1.35) {
        inp.uppercut = true;
        this.nextAttack = frame + preset.gapMin + 6;
        return inp;
      }
    }

    // 保持防御：只为已经决定防御的那一招持续举盾（不因对手连续出招而无限举盾），气功波逼近时顺延
    if (frame < this.guardUntil && p2.state !== "attack" && p2.state !== "super" && p2.state !== "jump" && p2.state !== "dash") {
      if (oppAttacking && oppKey === this.guardKey) this.guardUntil = Math.max(this.guardUntil, frame + 2);
      if (incoming) this.guardUntil = Math.max(this.guardUntil, frame + 3);
      inp.guard = true;
      inp.down = this.guardCrouch;
      return inp;
    }

    // 对手地面技已经出手：没来得及反应的兜底是继续举盾，而不是在对手招式命中前突然出招送头
    if ((p1.state === "attack" || p1.state === "super") && p1.move?.id !== "fireball" && dist <= 1.5 && canActBase) {
      const holdProb = this.difficulty === "master" ? 0.985 : this.difficulty === "fighter" ? 0.84 : 0.42;
      if (this.rng() < holdProb) {
        inp.guard = true;
        inp.down = p1.move?.level !== "overhead";
        return inp;
      }
    }

    /* ---------------- 2. 连段 / 空中攻击 / 冲刺 / 延迟动作 ---------------- */
    this.handleScheduledInputs(engine, inp);

    // 空中：安排跳踢
    if (p2.state === "jump") {
      if (this.jumpAttackAt >= 0 && frame >= this.jumpAttackAt) {
        if (dist < 1.55 && this.rng() < 0.85) {
          inp.kick = true;
          this.jumpAttackAt = -1;
        } else if (p2.vy < 0.5) {
          this.jumpAttackAt = -1;
        }
      }
      return inp;
    }

    // 攻击进行中：先兑现已排期的连段取消按键，再决定下一段取消
    if (p2.state === "attack") {
      if (this.actionPress && frame >= this.actionPress.frame) {
        inp[this.actionPress.key] = true;
        this.actionPress = null;
        return inp;
      }
      this.tryComboCancel(p2, p1, preset, frame);
      return inp;
    }
    if (p2.state === "super") return inp;
    if (p2.state === "dash") {
      if (frame < this.planUntil) inp[this.moveDir > 0 ? "right" : "left"] = true;
      return inp;
    }

    /* ---------------- 3. 计划移动 ---------------- */
    if (frame < this.planUntil && this.plan !== "neutral") {
      if (this.plan === "approach") inp[forwardKey] = true;
      else if (this.plan === "retreat") inp[backKey] = true;
      else if (this.plan === "guard") { inp.guard = true; inp.down = this.guardCrouch; return inp; }
      // 计划期间仍可能按间隔发动攻击
    }

    // 延迟按键（连段取消 / 超必杀）
    if (this.actionPress && frame >= this.actionPress.frame) {
      inp[this.actionPress.key] = true;
      this.actionPress = null;
      return inp;
    }
    if (this.superPressAt >= 0 && frame >= this.superPressAt) {
      this.superPressAt = -1;
      if (p2.meter >= SUPER_COST && dist < 3.4) {
        inp.super = true;
        return inp;
      }
    }

    // 对手收招硬直：立刻用最快招式惩罚（难度决定成功率与反应速度）
    const recovering = p1.state === "attack" && p1.move && p1.moveFrame >= p1.move.startup + p1.move.active && p1.moveFrame < p1.move.startup + p1.move.active + p1.move.recovery;
    if (canActBase && recovering && dist <= (p1.move && p1.move.id === "kick" ? 1.3 : 1.24) && frame >= this.punishReady) {
      this.punishReady = frame + (this.difficulty === "master" ? 8 : 14);
      if (this.rng() < preset.punish) {
        const r = this.rng();
        if (p2.meter >= SPECIAL_COST && r < 0.3) inp.uppercut = true;
        else if (r < 0.55) inp.light = true;
        else if (r < 0.8) inp.heavy = true;
        else inp.kick = true;
        this.nextAttack = frame + preset.gapMin + 4;
        return inp;
      }
    }

    // 对手正在举盾：不要无脑往盾上撞木桩——等待其松盾，或用下段 / 气功波变招
    if (canActBase && (p1.state === "guard" || p1.state === "blockstun") && dist <= 1.5) {
      if (this.rng() < preset.mixup) {
        const r = this.rng();
        if (r < 0.5) { inp.down = true; inp.kick = true; this.nextAttack = frame + preset.gapMin + 8; return inp; }
        if (r < 0.75) { inp.down = true; inp.light = true; this.nextAttack = frame + preset.gapMin + 4; return inp; }
        inp.down = true; inp.heavy = true; this.nextAttack = frame + preset.gapMin + 10; return inp;
      }
      // 假动作：小幅后撤 / 原地等待，等对手松盾
      if (this.rng() < 0.6) inp[backKey] = true;
      this.plan = "retreat";
      this.planUntil = frame + 8 + Math.floor(this.rng() * 8);
      this.guardUntil = frame + 10;
      this.guardCrouch = false;
      inp.guard = true;
      return inp;
    }

    /* ---------------- 4. 周期性决策 ---------------- */
    if (frame < this.nextDecision) {
      if (frame < this.planUntil && this.plan === "approach") inp[forwardKey] = true;
      else if (frame < this.planUntil && this.plan === "retreat") inp[backKey] = true;
      else if (dist <= 1.5 && canActBase) { inp.guard = true; inp.down = true; } // 待机时默认蹲防
      return inp;
    }
    this.nextDecision = frame + preset.think + Math.floor(this.rng() * preset.think);

    const p2c = engine.fighters[1];
    const hpRatio = p2c.hp / p2c.maxHp;
    const oppHpRatio = p1.hp / p1.maxHp;
    const canAct = p2c.state === "idle" || p2c.state === "walk" || p2c.state === "crouch" || p2c.state === "guard";

    // 超必杀：满气且在突进命中距离内，立刻释放（高难度几乎不浪费满气）
    if (canAct && p2c.meter >= SUPER_COST && dist < 3.4 && frame >= this.superReady) {
      if (this.rng() < preset.superUse) {
        inp.super = true;
        this.superReady = frame + 90;
        this.nextAttack = frame + 40;
        return inp;
      }
    }

    // 对空：对手在空中且正在逼近
    if (p1.state === "jump" && dist < 1.5 && p2c.meter >= SPECIAL_COST && canAct) {
      if (this.rng() < preset.antiAir) {
        inp.uppercut = true;
        this.nextAttack = frame + preset.gapMin;
        return inp;
      }
      if (this.rng() < preset.block) {
        this.guardUntil = frame + 24;
        this.guardCrouch = false;
        inp.guard = true;
        return inp;
      }
    }

    const canAttackNow = frame >= this.nextAttack;
    const range = 1.02;

    // ---- 近身 ----
    if (dist <= range) {
      if (canAttackNow && canAct) {
        this.chooseCloseAttack(engine, inp, p2c, p1, preset);
        return inp;
      }
      // 等待攻击间隔：默认蹲防，偶尔小步走位
      if (this.rng() < (this.difficulty === "rookie" ? 0.45 : 0.78)) {
        inp.guard = true; inp.down = true;
      } else if (this.rng() < 0.6) {
        inp[backKey] = true;
      } else {
        inp[forwardKey] = true;
      }
      return inp;
    }

    // ---- 中距离 ----
    if (dist <= 1.75) {
      if (canAttackNow && canAct) {
        const r = this.rng();
        if (r < 0.48) {
          // 踢击 / 重拳试探
          if (dist <= MOVES.kick.range + 0.03 && this.rng() < 0.72) inp.kick = true;
          else if (dist <= range) inp.heavy = true;
          else { inp[forwardKey] = true; this.nextDecision = frame + 6; return inp; }
          this.nextAttack = frame + preset.gapMin + Math.floor(this.rng() * (preset.gapMax - preset.gapMin));
          this.markAttack("poke");
          return inp;
        }
        if (r < 0.48 + preset.special * 0.35 && p2c.meter >= SPECIAL_COST && (p2c.meter < (this.difficulty === "master" ? 36 : this.difficulty === "fighter" ? 60 : 72) || dist > 3.2)) {
          inp.special = true;
          this.nextAttack = frame + preset.gapMin + 8;
          return inp;
        }
        if (r < 0.48 + preset.special * 0.35 + 0.18) {
          inp[forwardKey] = true; // walk in
          this.nextDecision = frame + Math.max(4, preset.think - 4);
          return inp;
        }
      }
      // 防守待机 or 突进
      if (hpRatio < 0.25 && this.rng() < 0.4) {
        inp[backKey] = true;
      } else if (this.rng() < preset.aggression + 0.2) {
        inp[forwardKey] = true;
      } else {
        inp.guard = true; inp.down = true;
      }
      return inp;
    }

    // ---- 远距离 ----
    if (p2c.meter >= SPECIAL_COST && p2c.meter < (this.difficulty === "master" ? 38 : this.difficulty === "fighter" ? 62 : 74) && this.rng() < preset.special * (0.55 + (oppHpRatio < 0.4 ? 0.25 : 0))) {
      if (!engine.projectiles.some((p) => p.alive && p.owner === 1)) {
        inp.special = true;
        this.nextAttack = frame + 10;
        return inp;
      }
    }
    // 跳入
    if (dist > 1.9 && dist < 4.1 && this.rng() < (0.1 + preset.aggression * 0.14)) {
      inp.up = true;
      inp[forwardKey] = true;
      this.jumpAttackAt = frame + 11 + Math.floor(this.rng() * 5);
      this.nextAttack = frame + 18;
      return inp;
    }
    // 冲刺接近（双击方向）
    if (dist > 2.2 && dist < 4.6 && this.rng() < (0.12 + preset.aggression * 0.2)) {
      this.dashAt = frame + 1;
      this.dashDir = dir;
      this.dashStage = 0;
      return inp;
    }
    // 逼近 / 后撤
    if (this.rng() < preset.aggression + (oppHpRatio < 0.35 ? 0.18 : 0)) {
      this.plan = "approach";
      this.planUntil = frame + 10 + Math.floor(this.rng() * 14);
      inp[forwardKey] = true;
    } else if (this.rng() < 0.35) {
      inp[backKey] = true;
      this.plan = "retreat";
      this.planUntil = frame + 12;
      this.nextDecision = frame + 8;
    } else {
      inp.guard = true; inp.down = true;
    }
    return inp;
  }

  private markAttack(tag: string): void { this.lastAttackMove = tag; }

  /** 对手开始出招时的反应（概率由难度决定） */
  private onOpponentAttack(engine: FightEngine, p1: FightEngine["fighters"][0], p2: FightEngine["fighters"][1], moveId: string, dist: number, preset: (typeof AI_PRESETS)[Difficulty]): void {
    const frame = engine.frameCount;
    const closeEnough = dist <= 1.85 || (moveId === "super" && dist <= 4.6) || (moveId === "fireball" && dist <= 6);
    if (!closeEnough) return;
    if (frame < this.guardUntil) return;

    // 对手已被打倒 / 距离足够远时不需要反应
    let wantRoll = this.rng();
    if (moveId === "super") wantRoll *= 0.72; // 超必杀更难反应
    if (wantRoll > preset.react) return;

    const level = MOVES[moveId as keyof typeof MOVES]?.level ?? "mid";
    let crouch = level === "low";
    if (moveId === "fireball") {
      crouch = false;
    } else if (level === "overhead") {
      crouch = false;
    }

    // 升龙反击：读准对手地面普通技的起手，用无敌升龙直接破招（大师 AI 的招牌）
    const reversalChance = this.difficulty === "master" ? 0.42 : this.difficulty === "fighter" ? 0.12 : 0.0;
    const canReverse = p2.meter >= SPECIAL_COST && p2.meter < (this.difficulty === "master" ? 46 : 74) && dist <= 1.25 && (p2.state === "idle" || p2.state === "walk" || p2.state === "crouch" || p2.state === "guard")
      && moveId !== "fireball" && moveId !== "super" && moveId !== "airKick";
    if (canReverse && wantRoll <= preset.react && this.rng() < reversalChance) {
      this.wantReversal = true;
      this.guardUntil = -1;
      return;
    }

    // 是否选择防御（而非硬吃）
    const blockRoll = this.rng();
    if (blockRoll > 0.12 + preset.block * 0.88) return;

    this.guardCrouch = crouch;
    this.guardKey = p1.state + ":" + (p1.move?.id ?? "");
    const dur = moveId === "super" ? 54 : moveId === "fireball" ? 24 : preset.guardHold + Math.floor(this.rng() * 8);
    this.guardUntil = frame + dur;
  }

  private chooseCloseAttack(
    engine: FightEngine, inp: InputFrame, p2: FighterStateLike, p1: FighterStateLike,
    preset: (typeof AI_PRESETS)[Difficulty],
  ): void {
    const frame = engine.frameCount;
    const r = this.rng();
    const meter = p2.meter;
    const gap = preset.gapMin + Math.floor(this.rng() * (preset.gapMax - preset.gapMin));
    this.nextAttack = frame + gap + (this.difficulty === "master" ? 2 : this.difficulty === "fighter" ? 5 : 10);
    this.markAttack("close");

    // 对手在蹲防/防御姿态时，更倾向用下段或投技（扫堂腿 / 下段刺拳）与升龙
    const oppGuarding = p1.state === "guard" || p1.state === "blockstun" || p1.state === "crouch";
    const reserve = this.difficulty === "master" ? 36 : this.difficulty === "fighter" ? 60 : 72;
    const canSpend = meter >= SPECIAL_COST && (meter < reserve || p1.hp <= 14);
    if (canSpend && r < preset.combo * 0.14) {
      inp.uppercut = true;
      return;
    }
    if (oppGuarding && this.rng() < 0.4) {
      if (this.rng() < 0.55) { inp.down = true; inp.kick = true; }
      else { inp.down = true; inp.light = true; }
      return;
    }
    const oppNeutral = p1.state === "idle" || p1.state === "walk" || p1.state === "crouch";
    const patient = this.difficulty === "master" && oppNeutral;
    const lightCut = patient ? 0.44 : this.difficulty === "master" ? 0.4 : 0.33;
    const kickCut = lightCut + (patient ? 0.23 : 0.22);
    const heavyCut = kickCut + (patient ? 0.08 : 0.2);
    const sweepCut = heavyCut + (patient ? 0.08 : 0.1);
    const lowJabCut = sweepCut + (patient ? 0.09 : 0.07);
    const launcherCut = lowJabCut + (patient ? 0.03 : 0.04);
    if (r < lightCut) {
      inp.light = true; // 4 帧刺拳，抢招与连段起手
    } else if (r < kickCut) {
      inp.kick = true;
    } else if (r < sweepCut) {
      inp.down = true; inp.kick = true; // sweep
    } else if (r < lowJabCut) {
      inp.down = true; inp.light = true; // low jab
    } else if (r < heavyCut) {
      inp.heavy = true;
    } else if (r < launcherCut) {
      inp.down = true; inp.heavy = true; // launcher
    } else if (canSpend) {
      inp.uppercut = true;
    } else {
      inp.light = true;
    }
  }

  private tryComboCancel(p2: FighterStateLike, p1: FighterStateLike, preset: (typeof AI_PRESETS)[Difficulty], frame: number): void {
    const move = p2.move;
    if (!move || p2.moveConnected === "none" || !move.cancelable) return;
    const key = move.id + ":" + move.id + ":" + p2.moveConnected + ":" + p2.comboHits;
    if (this.lastAttackMove === key || this.actionPress) return;
    if (frame < move.startup) return;
    if (p2.moveConnected === "block") {
      // 被防住的招式用气功波取消，安全拉开距离并削血
      if (p2.meter >= SPECIAL_COST && (p2.meter < (this.difficulty === "master" ? 38 : this.difficulty === "fighter" ? 62 : 74) || p1.hp <= 14) && this.rng() < preset.combo * 0.55) {
        this.lastAttackMove = key;
        this.actionPress = { frame: frame + 1, key: "special" };
      }
      return;
    }
    if (this.rng() > preset.combo) return;

    const meter = p2.meter;
    const dist = Math.abs(p1.x - p2.x);
    // 有足够气时，连段末端接超必杀
    if (p2.comboHits >= 2 && meter >= SUPER_COST && dist < 2.0 && this.rng() < preset.combo) {
      this.lastAttackMove = key;
      this.actionPress = { frame: frame + 1, key: "super" };
      return;
    }
    if (move.light) {
      this.lastAttackMove = key;
      this.actionPress = { frame: frame + 1, key: this.rng() < 0.5 ? "heavy" : "kick" };
    } else if (meter >= SPECIAL_COST && (meter < (this.difficulty === "master" ? 38 : this.difficulty === "fighter" ? 62 : 74) || p1.hp <= 16)) {
      this.lastAttackMove = key;
      this.actionPress = { frame: frame + 1, key: p1.airborne || p1.y > 0.3 || this.rng() < 0.4 ? "uppercut" : "special" };
    }
  }

  private handleScheduledInputs(engine: FightEngine, inp: InputFrame): void {
    const frame = engine.frameCount;
    // 双击冲刺：按下 → 松开 → 再按
    if (this.dashAt >= 0 && frame >= this.dashAt && this.dashStage < 4) {
      const key = this.dashDir > 0 ? "right" : "left";
      if (this.dashStage === 0) { inp[key] = true; this.dashStage = 1; this.dashAt = frame + 1; }
      else if (this.dashStage === 1) { this.dashStage = 2; this.dashAt = frame + 2; }
      else if (this.dashStage === 2) { inp[key] = true; this.dashStage = 3; this.dashAt = frame + 1; }
      else { this.dashStage = 4; this.dashAt = -1; }
    }
  }
}

type FighterStateLike = FightEngine["fighters"][0];
