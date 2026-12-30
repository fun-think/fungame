/** 焰雷对决 · 纯逻辑格斗引擎（固定 60Hz，确定性，可无头测试） */
import {
  AI_PRESETS,
  DIFFICULTY_LABEL,
  DT,
  FIGHTERS,
  GRAVITY,
  MAX_HP,
  METER_START,
  MOVES,
  PUSHBOX,
  ROUNDS_TO_WIN,
  ROUND_TIME,
  STAGE_LIMIT,
  SUPER_CHIP,
  SUPER_COST,
  SUPER_FINISHER_DMG,
  SUPER_FREEZE_FRAMES,
  SUPER_INTERMEDIATE_DMG,
  SPECIAL_COST,
  comboScale,
} from "./constants";
import type {
  BufferAction,
  FighterId,
  FighterState,
  GameEvent,
  InputFrame,
  MatchConfig,
  MatchPhase,
  MatchResult,
  MoveDef,
  MoveId,
  Projectile,
  Side,
} from "./types";

export type AiController = (engine: FightEngine) => InputFrame;

function makeFighter(side: Side, id: FighterId): FighterState {
  return {
    side, id,
    x: side === 0 ? -1.4 : 1.4,
    y: 0, vx: 0, vy: 0,
    facing: side === 0 ? 1 : -1,
    hp: MAX_HP, maxHp: MAX_HP, meter: METER_START,
    state: "idle", stateFrame: 0,
    move: null, moveFrame: 0, moveHitDone: false, moveConnected: "none",
    crouching: false, blocking: false, crouchGuard: false,
    hitstun: 0, blockstun: 0, invuln: 0, airborne: false, airAttackUsed: false,
    hitstop: 0, hitFlash: 0,
    comboHits: 0, comboDamage: 0, comboTimer: 0, maxCombo: 0, damageDealt: 0,
    roundsWon: 0,
    dashDir: 1, dashFrame: 0, lastTapDir: 0, lastTapFrame: -999,
    prevLeft: false, prevRight: false, prevUp: false,
    bufferAction: null, bufferFrame: 0,
    superFrame: 0, superStep: "done", superHitIndex: 0, superLocked: false, superBlocked: false, superConnected: false,
    landLag: 0, koLanded: false, winPose: false,
  };
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export class FightEngine {
  cfg: MatchConfig;
  fighters: [FighterState, FighterState];
  projectiles: Projectile[] = [];
  events: GameEvent[] = [];
  phase: MatchPhase = "idle";
  round = 1;
  timeLeft = ROUND_TIME;
  phaseTimer = 0;
  hitstop = 0;
  superFreeze = 0;
  superSide: Side = 0;
  frameCount = 0;
  roundWinner: Side | null = null;
  roundReason: "ko" | "time" = "ko";
  matchWinner: Side | null = null;
  result: MatchResult | null = null;
  roundsPlayed = 0;
  totalTimeUsed = 0;
  perfectAny = false;
  superRecoverFrames = 0;
  private projectileSeq = 1;
  private inputs: [InputFrame, InputFrame] | null = null;

  constructor(cfg: MatchConfig) {
    this.cfg = { ...cfg };
    this.fighters = [makeFighter(0, cfg.playerId), makeFighter(1, cfg.opponentId)];
  }

  /* ------------------------------------------------------------ lifecycle */

  startMatch(): void {
    this.round = 1;
    this.roundsPlayed = 0;
    this.totalTimeUsed = 0;
    this.perfectAny = false;
    this.matchWinner = null;
    this.result = null;
    this.projectiles = [];
    this.events = [];
    for (const f of this.fighters) {
      f.roundsWon = 0;
      f.meter = METER_START;
      f.maxCombo = 0;
      f.damageDealt = 0;
    }
    this.setupRound(false);
  }

  private setupRound(emitAnnounce = true): void {
    const [a, b] = this.fighters;
    for (const f of this.fighters) {
      f.x = f.side === 0 ? -1.4 : 1.4;
      f.y = 0; f.vx = 0; f.vy = 0;
      f.facing = f.side === 0 ? 1 : -1;
      f.hp = f.maxHp;
      f.state = "idle"; f.stateFrame = 0;
      f.move = null; f.moveFrame = 0; f.moveHitDone = false; f.moveConnected = "none";
      f.crouching = false; f.blocking = false; f.crouchGuard = false;
      f.hitstun = 0; f.blockstun = 0; f.invuln = 0; f.airborne = false; f.airAttackUsed = false;
      f.hitstop = 0; f.hitFlash = 0;
      f.comboHits = 0; f.comboDamage = 0; f.comboTimer = 0;
      f.dashFrame = 0; f.lastTapDir = 0; f.lastTapFrame = -999;
      f.prevLeft = false; f.prevRight = false; f.prevUp = false;
      f.bufferAction = null; f.bufferFrame = 0;
      f.superFrame = 0; f.superStep = "done"; f.superHitIndex = 0;
      f.superLocked = false; f.superBlocked = false; f.superConnected = false;
      f.landLag = 0; f.koLanded = false; f.winPose = false;
    }
    a.facing = 1; b.facing = -1;
    this.timeLeft = ROUND_TIME;
    this.phase = "intro";
    this.phaseTimer = 70;
    this.hitstop = 0; this.superFreeze = 0;
    this.roundWinner = null;
    this.roundReason = "ko";
    this.projectiles = [];
    if (emitAnnounce) this.events.push({ type: "round-announce", round: this.round });
  }

  drainEvents(): GameEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  /* ---------------------------------------------------------------- step */

  step(in0: InputFrame, in1: InputFrame): void {
    const inputs: [InputFrame, InputFrame] = [in0, in1];
    this.inputs = inputs;
    if (this.phase === "idle" || this.phase === "matchOver") return;

    // buffer pressed actions before hitstop / super freeze so inputs are never lost
    if (this.phase === "fight") {
      this.captureBuffer(this.fighters[0], in0);
      this.captureBuffer(this.fighters[1], in1);
    }

    if (this.superFreeze > 0) {
      this.tickSuperFreeze();
      return;
    }
    if (this.hitstop > 0) {
      this.hitstop--;
      for (const f of this.fighters) if (f.hitstop > 0) f.hitstop--;
      for (const f of this.fighters) if (f.hitFlash > 0) f.hitFlash--;
      return;
    }

    this.frameCount++;

    if (this.phase === "intro") {
      this.phaseTimer--;
      for (const f of this.fighters) {
        f.stateFrame++;
        f.x += (f.side === 0 ? 1 : -1) * 0; // stay planted
      }
      if (this.phaseTimer <= 0) {
        this.phase = "fight";
        this.events.push({ type: "fight", round: this.round });
      }
      return;
    }

    if (this.phase === "ko") {
      this.stepPassive(this.fighters[0]);
      this.stepPassive(this.fighters[1]);
      this.separate();
      this.phaseTimer--;
      if (this.phaseTimer <= 0) this.finishRoundAward();
      return;
    }

    // ---------------- fight ----------------
    this.timeLeft = Math.max(0, this.timeLeft - DT);
    const [a, b] = this.fighters;
    for (const f of this.fighters) {
      f.hitFlash = Math.max(0, f.hitFlash - 1);
      f.stateFrame++;
      if (f.comboTimer > 0) {
        f.comboTimer--;
        if (f.comboTimer === 0) { f.comboHits = 0; f.comboDamage = 0; }
      }
    }
    this.stepFighter(a, b, inputs[0]);
    if (this.hitstop === 0 && this.superFreeze === 0) {
      this.stepFighter(b, a, inputs[1]);
    }
    if (this.phase === "fight") {
      this.updateProjectiles(inputs);
    }
    if (this.phase === "fight") {
      this.separate();
      // 连段在对手恢复自由身时自然中断
      for (const f of this.fighters) {
        const opp = this.fighters[(1 - f.side) as Side];
        if (f.comboHits > 0 && opp.state !== "hitstun" && opp.state !== "knockdown" && opp.state !== "ko") {
          f.comboHits = 0;
          f.comboDamage = 0;
        }
        f.crouching = this.computeCrouching(f);
      }
      if (this.timeLeft <= 0) this.timeUp();
    } else {
      for (const f of this.fighters) f.crouching = this.computeCrouching(f);
    }
  }

  private computeCrouching(f: FighterState): boolean {
    if (f.airborne || f.y > 0.02) return false;
    if (f.state === "crouch") return true;
    if (f.state === "guard" || f.state === "blockstun") return f.crouchGuard;
    if (f.state === "attack" && f.move && (f.move.id === "lowJab" || f.move.id === "sweep")) return true;
    if (f.state === "knockdown" || f.state === "ko" || f.state === "getup") return true;
    return false;
  }

  private captureBuffer(f: FighterState, inp: InputFrame): void {
    let act: BufferAction | null = null;
    if (inp.super) act = "super";
    else if (inp.uppercut) act = "uppercut";
    else if (inp.special) act = "special";
    else if (inp.light) act = "light";
    else if (inp.heavy) act = "heavy";
    else if (inp.kick) act = "kick";
    if (act) {
      f.bufferAction = act;
      f.bufferFrame = 10;
    }
  }

  /* ------------------------------------------------------------- fighter */

  private stepFighter(f: FighterState, opp: FighterState, inp: InputFrame): void {
    if (f.invuln > 0) f.invuln--;
    if (f.landLag > 0) f.landLag--;
    if (f.bufferFrame > 0) {
      f.bufferFrame--;
      if (f.bufferFrame === 0) f.bufferAction = null;
    }
    const leftPress = inp.left && !f.prevLeft;
    const rightPress = inp.right && !f.prevRight;
    const upPress = inp.up && !f.prevUp;
    f.prevLeft = inp.left; f.prevRight = inp.right; f.prevUp = inp.up;

    switch (f.state) {
      case "attack":
        this.progressAttack(f, opp, inp);
        this.physics(f);
        return;
      case "super":
        this.progressSuper(f, opp);
        this.physics(f);
        return;
      case "hitstun":
      case "blockstun":
      case "knockdown":
      case "getup":
      case "ko":
      case "win":
      case "lose":
        this.progressStun(f, opp);
        this.physics(f);
        return;
      case "jump":
        this.progressJump(f, inp);
        return;
      case "dash":
        this.progressDash(f, opp, inp);
        return;
      default:
        break;
    }

    // grounded neutral: idle / walk / crouch / guard
    if (f.landLag > 0) {
      f.state = "idle";
      f.vx = 0;
      f.blocking = false;
      return;
    }
    // always face opponent while neutral
    const toward: 1 | -1 = opp.x >= f.x ? 1 : -1;
    f.facing = toward;
    const forwardHeld = toward > 0 ? inp.right : inp.left;
    const backHeld = toward > 0 ? inp.left : inp.right;

    // 1) buffered attacks / specials take priority over guarding
    if (f.bufferAction && this.tryStartFromBuffer(f, opp, inp)) return;

    // 2) double-tap dash
    let tapDir: 1 | -1 | 0 = 0;
    if (leftPress) tapDir = -1;
    else if (rightPress) tapDir = 1;
    if (tapDir !== 0) {
      if (f.lastTapDir === tapDir && this.frameCount - f.lastTapFrame <= 15) {
        this.startDash(f, opp, tapDir);
        f.lastTapDir = 0;
        return;
      }
      f.lastTapDir = tapDir;
      f.lastTapFrame = this.frameCount;
    }

    // 3) guard key
    if (inp.guard) {
      f.state = "guard";
      f.crouchGuard = inp.down;
      f.blocking = true;
      f.crouching = inp.down;
      f.vx = 0;
      return;
    }

    // 4) jump
    if (upPress) {
      this.startJump(f, opp, forwardHeld, backHeld);
      return;
    }

    // 5) crouch / walk / idle
    f.blocking = false;
    if (inp.down) {
      f.state = "crouch";
      f.crouchGuard = false;
      f.vx = 0;
      f.crouching = true;
      return;
    }
    f.crouchGuard = false;
    if (forwardHeld) {
      f.state = "walk";
      f.vx = f.facing * FIGHTERS[f.id].walkF;
    } else if (backHeld) {
      f.state = "walk";
      f.vx = -f.facing * FIGHTERS[f.id].walkB;
    } else {
      f.state = "idle";
      f.vx = 0;
    }
    if (f.state === "walk") f.x += f.vx * DT;
    f.x = clamp(f.x, -STAGE_LIMIT, STAGE_LIMIT);
  }

  private isHoldingGuard(f: FighterState, inp: InputFrame): boolean {
    if (inp.guard) return true;
    const back = f.facing > 0 ? inp.left : inp.right;
    return back;
  }

  private tryStartFromBuffer(f: FighterState, opp: FighterState, inp: InputFrame): boolean {
    const b = f.bufferAction;
    if (!b) return false;
    const crouch = inp.down;
    if (b === "super") {
      if (f.meter >= SUPER_COST) { this.startSuper(f, opp); return true; }
      return false;
    }
    if (b === "special") {
      if (f.meter >= SPECIAL_COST) { this.startMove(f, MOVES.fireball, inp); return true; }
      return false;
    }
    if (b === "uppercut") {
      if (f.meter >= SPECIAL_COST) { this.startMove(f, MOVES.uppercut, inp); return true; }
      return false;
    }
    if (b === "light") { this.startMove(f, crouch ? MOVES.lowJab : MOVES.jab, inp); return true; }
    if (b === "heavy") { this.startMove(f, crouch ? MOVES.launcher : MOVES.heavy, inp); return true; }
    if (b === "kick") { this.startMove(f, crouch ? MOVES.sweep : MOVES.kick, inp); return true; }
    return false;
  }

  private startDash(f: FighterState, opp: FighterState, dir: 1 | -1): void {
    const forward = (opp.x >= f.x ? 1 : -1) === dir;
    f.facing = opp.x >= f.x ? 1 : -1;
    f.state = "dash";
    f.dashDir = dir;
    f.dashFrame = 0;
    f.vx = dir * FIGHTERS[f.id].dashDist * (forward ? 1 : 0.85) / (12 * DT);
    f.crouching = false;
    f.blocking = false;
    this.events.push({ type: "dash", side: f.side, dir });
  }

  private progressDash(f: FighterState, opp: FighterState, inp: InputFrame): void {
    f.dashFrame++;
    f.x = clamp(f.x + f.vx * DT, -STAGE_LIMIT, STAGE_LIMIT);
    // attacks may cancel a dash after 5 frames
    if (f.dashFrame >= 5 && f.bufferAction && this.tryStartFromBuffer(f, opp, inp)) return;
    if (f.dashFrame >= 12) {
      f.state = inp.down ? "crouch" : "idle";
      f.vx = 0;
      f.crouching = inp.down;
      f.landLag = 0;
    }
  }

  private startJump(f: FighterState, opp: FighterState, forward: boolean, back: boolean): void {
    f.state = "jump";
    f.stateFrame = 0;
    f.facing = opp.x >= f.x ? 1 : -1;
    f.vy = FIGHTERS[f.id].jumpV;
    f.vx = f.facing * (forward ? FIGHTERS[f.id].jumpVX : back ? -FIGHTERS[f.id].jumpVX * 0.9 : 0);
    f.airborne = true;
    f.airAttackUsed = false;
    f.y = Math.max(f.y, 0.001);
    f.blocking = false;
    f.crouching = false;
    this.events.push({ type: "jump", side: f.side });
  }

  private progressJump(f: FighterState, inp: InputFrame): void {
    // air attack from buffer
    if (!f.airAttackUsed && f.bufferAction && (f.bufferAction === "light" || f.bufferAction === "heavy" || f.bufferAction === "kick")) {
      f.airAttackUsed = true;
      this.startMove(f, MOVES.airKick, inp);
      return;
    }
    this.physics(f);
  }

  private startMove(f: FighterState, move: MoveDef, _inp: InputFrame): void {
    if (move.meterCost > 0) f.meter = Math.max(0, f.meter - move.meterCost);
    f.move = move;
    f.state = "attack";
    f.stateFrame = 0;
    f.moveFrame = 0;
    f.moveHitDone = false;
    f.moveConnected = "none";
    f.bufferAction = null;
    f.bufferFrame = 0;
    f.blocking = false;
    f.crouchGuard = false;
    f.landLag = 0;
    if (move.id === "uppercut") {
      f.vy = 8.5;
      f.vx = f.facing * 3.1;
      f.airborne = true;
      f.y = Math.max(f.y, 0.002);
      f.invuln = Math.max(f.invuln, 8);
    } else if (move.id === "airKick") {
      // slight forward nudge while airborne
      f.vx = f.vx * 0.75 + f.facing * 0.6;
    } else if (!move.air) {
      f.vx = 0;
    }
    if (move.id !== "airKick") this.events.push({ type: "whoosh", side: f.side, move: move.id });
  }

  private progressAttack(f: FighterState, opp: FighterState, inp: InputFrame): void {
    const move = f.move;
    if (!move) { f.state = "idle"; return; }

    // cancel window: normals -> special / super; lights -> chain on hit
    if (f.bufferAction && f.moveConnected !== "none" && move.cancelable && f.moveFrame >= Math.min(move.startup, 2)) {
      const b = f.bufferAction;
      const isSpecial = b === "special" || b === "uppercut" || b === "super";
      const isChain = !!move.light && f.moveConnected === "hit" && (b === "light" || b === "heavy" || b === "kick");
      if (isSpecial || isChain) {
        const prevConnected = f.moveConnected;
        if (this.tryStartFromBuffer(f, opp, inp)) {
          // combo scaling follows attacker comboHits already; nothing else needed
          f.moveConnected = "none";
          void prevConnected;
          return;
        }
      }
    }

    // active events
    if (move.id === "fireball") {
      if (f.moveFrame === move.startup) this.spawnFireball(f);
    } else if (f.moveFrame >= move.startup && f.moveFrame < move.startup + move.active && !f.moveHitDone) {
      if (this.inHitRange(f, opp, move)) {
        f.moveHitDone = true;
        f.moveConnected = "none";
        const res = this.resolveHit(f, opp, move);
        if (res !== "none") f.moveConnected = res;
      }
    }

    f.moveFrame++;
    const total = move.startup + move.active + move.recovery;
    if (f.moveFrame >= total) {
      this.endMove(f, inp);
    }
  }

  private endMove(f: FighterState, inp?: InputFrame): void {
    const wasAirKick = f.move?.id === "airKick";
    f.move = null;
    f.moveFrame = 0;
    f.moveHitDone = false;
    f.moveConnected = "none";
    if (f.airborne || f.y > 0.02) {
      f.state = "jump";
      if (wasAirKick) f.airAttackUsed = true;
    } else if (inp?.down) {
      f.state = "crouch";
      f.crouching = true;
    } else {
      f.state = "idle";
    }
  }

  /* ---------------------------------------------------------- projectiles */

  private spawnFireball(f: FighterState): void {
    const def = FIGHTERS[f.id];
    const dmg = this.effectiveDamage(f, MOVES.fireball);
    const p: Projectile = {
      id: this.projectileSeq++,
      owner: f.side,
      kind: f.id === "yan" ? "fire" : "thunder",
      x: f.x + f.facing * 0.52,
      y: f.y + 0.95,
      vx: f.facing * def.fireballSpeed,
      radius: 0.34,
      damage: dmg,
      hitstun: MOVES.fireball.hitstun,
      blockstun: MOVES.fireball.blockstun,
      chip: Math.max(1, Math.round(dmg * 0.16)),
      hitstop: MOVES.fireball.hitstop,
      age: 0,
      alive: true,
    };
    this.projectiles.push(p);
    this.events.push({ type: "projectile-spawn", side: f.side, x: p.x, y: p.y, kind: p.kind, facing: f.facing });
  }

  private updateProjectiles(inputs: [InputFrame, InputFrame]): void {
    const live = this.projectiles.filter((p) => p.alive);
    for (const p of live) {
      p.age++;
      p.x += p.vx * DT;
      if (Math.abs(p.x) > STAGE_LIMIT + 3.2) {
        p.alive = false;
        this.events.push({ type: "projectile-end", x: p.x, y: p.y, kind: p.kind });
      }
    }
    // clash
    for (let i = 0; i < live.length; i++) {
      for (let j = i + 1; j < live.length; j++) {
        const a = live[i], b = live[j];
        if (!a.alive || !b.alive || a.owner === b.owner) continue;
        if (Math.abs(a.x - b.x) <= 0.55) {
          a.alive = false; b.alive = false;
          this.events.push({ type: "projectile-clash", x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
        }
      }
    }
    // hit fighters
    for (const p of live) {
      if (!p.alive) continue;
      const vic = this.fighters[(1 - p.owner) as Side];
      if (vic.state === "ko" || vic.invuln > 0) continue;
      if (Math.abs(p.x - vic.x) <= p.radius + 0.3) {
        const hurtTop = vic.y + (vic.crouching ? 1.08 : 1.78);
        if (p.y + 0.28 >= vic.y && p.y - 0.28 <= hurtTop) {
          p.alive = false;
          this.events.push({ type: "projectile-end", x: p.x, y: p.y, kind: p.kind });
          const att = this.fighters[p.owner];
          const m: MoveDef = {
            ...MOVES.fireball,
            damage: p.damage,
            hitstun: p.hitstun,
            blockstun: p.blockstun,
            pushX: 3.6,
            hitstop: p.hitstop,
            level: "mid",
          };
          this.resolveHit(att, vic, m, { rawDamage: p.damage, isProjectile: true, chip: p.chip, victimInput: inputs[1 - p.owner] });
        }
      }
    }
    this.projectiles = this.projectiles.filter((p) => p.alive || p.age < 2);
  }

  /* ------------------------------------------------------------ super art */

  private startSuper(f: FighterState, opp: FighterState): void {
    f.meter = Math.max(0, f.meter - SUPER_COST);
    f.state = "super";
    f.stateFrame = 0;
    f.superFrame = 0;
    f.superStep = "freeze";
    f.superHitIndex = 0;
    f.superLocked = false;
    f.superBlocked = false;
    f.superConnected = false;
    f.move = MOVES.super;
    f.moveFrame = 0;
    f.moveHitDone = false;
    f.moveConnected = "none";
    f.invuln = SUPER_FREEZE_FRAMES + 60;
    f.vx = 0; f.vy = 0; f.airborne = false; f.y = 0;
    f.bufferAction = null; f.bufferFrame = 0;
    f.blocking = false; f.crouching = false;
    f.facing = opp.x >= f.x ? 1 : -1;
    this.superFreeze = SUPER_FREEZE_FRAMES;
    this.superSide = f.side;
    this.hitstop = 0;
    this.events.push({ type: "super-start", side: f.side, facing: f.facing });
  }

  private tickSuperFreeze(): void {
    const s = this.fighters[this.superSide];
    s.superFrame++;
    this.superFreeze--;
    if (this.superFreeze <= 0) {
      const opp = this.fighters[(1 - this.superSide) as Side];
      s.superStep = "rush";
      s.superFrame = 0;
      s.facing = opp.x >= s.x ? 1 : -1;
      // the opponent can hold guard through the flash — nothing extra needed
    }
  }

  private progressSuper(f: FighterState, opp: FighterState): void {
    switch (f.superStep) {
      case "rush": {
        f.superFrame++;
        const target = clamp(opp.x - f.facing * 0.82, -STAGE_LIMIT, STAGE_LIMIT);
        const dx = target - f.x;
        const step = clamp(dx, -13 * DT, 13 * DT);
        f.x = clamp(f.x + step, -STAGE_LIMIT, STAGE_LIMIT);
        if (f.superFrame >= 12) {
          const dist = (opp.x - f.x) * f.facing;
          const canConnect = dist > 0.25 && dist <= 1.45 && opp.y <= 0.25 && opp.state !== "ko";
          if (canConnect) this.superFirstHit(f, opp);
          else {
            f.superStep = "recover";
            f.superFrame = 0;
            this.superRecoverFrames = 24;
          }
        }
        return;
      }
      case "flurry": {
        f.superFrame++;
        f.x = opp.x - f.facing * 0.82;
        if (f.superFrame % 6 === 0 && f.superHitIndex < 7) {
          this.performSuperHit(f, opp, f.superHitIndex);
          f.superHitIndex++;
        }
        return;
      }
      case "finish": {
        f.superFrame++;
        f.vx *= Math.exp(-8 * DT);
        f.x = clamp(f.x + f.vx * DT, -STAGE_LIMIT, STAGE_LIMIT);
        if (f.superFrame >= 26) {
          f.superStep = "done";
          f.move = null;
          f.state = "idle";
          f.vx = 0;
          this.events.push({ type: "super-end", side: f.side, connected: true });
        }
        return;
      }
      case "recover": {
        f.superFrame++;
        if (f.superFrame >= this.superRecoverFrames) {
          f.superStep = "done";
          f.move = null;
          f.state = "idle";
          this.events.push({ type: "super-end", side: f.side, connected: false });
        }
        return;
      }
      default:
        f.state = "idle";
        f.move = null;
    }
  }

  private superFirstHit(f: FighterState, opp: FighterState): void {
    const inp = this.inputs ? this.inputs[opp.side] : undefined;
    const canBlock = this.canBlock(opp, "mid", inp);
    if (canBlock) {
      this.applyBlock(f, opp, MOVES.super, SUPER_CHIP, inp!);
      opp.blockstun = 22;
      opp.vx = f.facing * 4.2;
      f.superBlocked = true;
      f.superStep = "recover";
      this.superRecoverFrames = 26;
      f.superFrame = 0;
      f.moveConnected = "block";
      return;
    }
    // first connecting hit
    const dmg = Math.max(1, Math.round(6 * FIGHTERS[f.id].power));
    this.applySuperDamage(f, opp, dmg, 0, false, false);
    f.superLocked = true;
    f.superConnected = true;
    f.superStep = "flurry";
    f.superFrame = 0;
    f.superHitIndex = 1;
    if (this.phase === "fight") {
      // trap victim
      opp.vx = 0; opp.vy = 0; opp.y = 0; opp.airborne = false;
      f.x = opp.x - f.facing * 0.82;
    }
  }

  private performSuperHit(f: FighterState, opp: FighterState, index: number): void {
    const last = index >= 6;
    const dmg = Math.max(1, Math.round((last ? SUPER_FINISHER_DMG : SUPER_INTERMEDIATE_DMG) * FIGHTERS[f.id].power));
    this.applySuperDamage(f, opp, dmg, index, last, true);
    if (last && this.phase === "fight") {
      f.superStep = "finish";
      f.superFrame = 0;
      f.vx = 0;
    }
  }

  private applySuperDamage(att: FighterState, vic: FighterState, dmg: number, index: number, finisher: boolean, countHit: boolean): void {
    const scale = comboScale(countHit ? att.comboHits : 0);
    const final = Math.max(1, Math.round(dmg * (countHit ? scale : 1)));
    // meter from super hits is intentionally small
    if (countHit) {
      att.comboHits++;
      att.comboDamage += final;
      att.maxCombo = Math.max(att.maxCombo, att.comboHits);
      att.comboTimer = 80;
    }
    const dealt = Math.min(vic.hp, final);
    vic.hp -= dealt;
    att.damageDealt += dealt;
    vic.hitFlash = 10;
    const hs = finisher ? 12 : 3;
    this.hitstop = hs; att.hitstop = hs; vic.hitstop = hs;
    const dir = att.facing;
    const isKo = vic.hp <= 0;
    if (isKo) {
      vic.hp = 0;
      this.events.push({ type: "super-hit", side: att.side, index, x: vic.x, y: vic.y + 1.05, heavy: finisher });
      this.beginKo(att, vic, { ...MOVES.super, pushX: 6.5, launchY: finisher ? 9.4 : undefined }, true);
      return;
    }
    if (finisher) {
      vic.state = "hitstun";
      vic.stateFrame = 0;
      vic.hitstun = 34;
      vic.move = null;
      vic.blocking = false;
      vic.crouching = false;
      vic.crouchGuard = false;
      vic.vy = 9.4;
      vic.vx = dir * 6.6;
      vic.airborne = true;
      vic.y = Math.max(vic.y, 0.002);
      vic.invuln = 0;
    } else {
      // keep the victim staggered in place
      vic.state = "hitstun";
      vic.stateFrame = 0;
      vic.hitstun = 14;
      vic.move = null;
      vic.vx = 0; vic.vy = 0; vic.y = 0; vic.airborne = false;
      vic.blocking = false; vic.crouching = false; vic.crouchGuard = false;
      vic.invuln = 0;
      vic.facing = dir > 0 ? -1 : 1;
    }
    this.events.push({ type: "super-hit", side: att.side, index, x: vic.x, y: vic.y + 1.05, heavy: finisher });
  }

  /* ---------------------------------------------------------- stun states */

  private progressStun(f: FighterState, opp: FighterState): void {
    switch (f.state) {
      case "blockstun":
        f.blockstun--;
        if (f.blockstun <= 0) {
          f.state = f.crouchGuard ? "crouch" : "idle";
          f.blocking = false;
          f.stateFrame = 0;
        }
        return;
      case "hitstun":
        f.hitstun--;
        if (f.hitstun <= 0 && !f.airborne) {
          f.state = "idle";
          f.stateFrame = 0;
          f.vx = 0;
          f.facing = opp.x >= f.x ? 1 : -1;
        }
        return;
      case "knockdown":
        if (f.invuln > 0) f.invuln--;
        if (!f.airborne && f.stateFrame >= 34) {
          f.state = "getup";
          f.stateFrame = 0;
          f.invuln = Math.max(f.invuln, 12);
        }
        return;
      case "getup":
        f.stateFrame++;
        if (f.stateFrame >= 10) {
          f.state = "idle";
          f.stateFrame = 0;
          f.vx = 0;
          f.facing = opp.x >= f.x ? 1 : -1;
        }
        return;
      case "ko":
      case "win":
      case "lose":
      default:
        return;
    }
  }

  private stepPassive(f: FighterState): void {
    // physics / landing only; used during the KO cinematic
    if (f.hitstop > 0) { f.hitstop--; return; }
    if (f.state === "ko" || f.state === "hitstun" || f.state === "knockdown") {
      this.physics(f);
    } else if (f.y > 0.001 || f.vy > 0) {
      this.physics(f);
    } else {
      f.vx *= Math.exp(-8 * DT);
      f.x = clamp(f.x + f.vx * DT, -STAGE_LIMIT, STAGE_LIMIT);
      if (Math.abs(f.vx) < 0.05) f.vx = 0;
    }
    if (f.hitFlash > 0) f.hitFlash--;
  }

  private physics(f: FighterState): void {
    const wasAir = f.airborne || f.y > 0.02;
    if (wasAir) {
      f.vy -= GRAVITY * DT;
      f.x = clamp(f.x + f.vx * DT, -STAGE_LIMIT, STAGE_LIMIT);
      f.y += f.vy * DT;
      if (f.y <= 0) {
        // landing
        f.y = 0;
        f.vy = 0;
        f.airborne = false;
        const hard = f.state === "ko" || f.state === "knockdown" || (f.state === "hitstun" && Math.abs(f.vx) > 2.2);
        if (f.state === "ko") {
          f.stateFrame = 0;
          f.koLanded = true;
          f.vx *= 0.35;
          f.invuln = 0;
          this.events.push({ type: "land", side: f.side, hard: true });
          if (this.phase === "fight") this.beginKo(this.fighters[(1 - f.side) as Side], f, { ...MOVES.uppercut, launchY: 0, pushX: 0 }, false);
        } else if (f.state === "hitstun") {
          f.state = "knockdown";
          f.stateFrame = 0;
          f.hitstun = 0;
          f.vx *= 0.4;
          f.invuln = Math.max(f.invuln, 40);
          this.events.push({ type: "land", side: f.side, hard: true });
        } else if (f.state === "knockdown") {
          f.stateFrame = 0;
          f.vx *= 0.4;
          this.events.push({ type: "land", side: f.side, hard: true });
        } else if (f.state === "attack") {
          // uppercut landed (normal recovery) or air kick landing
          f.vx *= 0.3;
          f.move = null;
          f.moveFrame = 0;
          f.state = "idle";
          f.landLag = 8;
          f.airAttackUsed = false;
          this.events.push({ type: "land", side: f.side, hard: false });
        } else if (f.state === "jump") {
          f.vx = 0;
          f.state = "idle";
          f.landLag = 2;
          f.airAttackUsed = false;
          this.events.push({ type: "land", side: f.side, hard: false });
        } else if (f.state === "super") {
          f.vx = 0;
        } else {
          f.state = "idle";
          f.vx = 0;
          this.events.push({ type: "land", side: f.side, hard });
        }
      }
    } else {
      if (f.state === "walk" || f.state === "idle" || f.state === "crouch" || f.state === "guard" || f.state === "dash" || f.state === "blockstun") {
        // these set their own x movement; apply knockback slide only
        if (f.state === "blockstun") {
          f.x = clamp(f.x + f.vx * DT, -STAGE_LIMIT, STAGE_LIMIT);
          f.vx *= Math.exp(-8 * DT);
        }
        return;
      }
      if (f.state === "attack" && !f.move?.air && f.move?.id !== "uppercut") {
        return;
      }
      f.x = clamp(f.x + f.vx * DT, -STAGE_LIMIT, STAGE_LIMIT);
      f.vx *= Math.exp(-8 * DT);
      if (Math.abs(f.vx) < 0.04) f.vx = 0;
    }
  }

  /* -------------------------------------------------------- hit checking */

  private hurtHeight(f: FighterState): number {
    if (f.state === "knockdown" || f.state === "ko" || f.state === "getup") return 0.62;
    return f.crouching ? 1.08 : 1.78;
  }

  private inHitRange(att: FighterState, def: FighterState, move: MoveDef): boolean {
    if (def.state === "ko" || def.invuln > 0) return false;
    if (def.state === "knockdown" || def.state === "getup") return false;
    const dx = (def.x - att.x) * att.facing;
    if (dx < -0.28 || dx > move.range + 0.05) return false;
    const aLow = att.y + move.hitLow;
    const aHigh = att.y + move.hitHigh;
    const dLow = def.y;
    const dHigh = def.y + this.hurtHeight(def);
    return aHigh >= dLow + 0.02 && aLow <= dHigh - 0.02;
  }

  private canBlock(vic: FighterState, level: MoveDef["level"], inp: InputFrame | undefined): boolean {
    if (!inp) return false;
    if (vic.airborne || vic.y > 0.03) return false;
    const okState = vic.state === "idle" || vic.state === "walk" || vic.state === "crouch" || vic.state === "guard" || vic.state === "blockstun";
    if (!okState) return false;
    if (!this.isHoldingGuard(vic, inp)) return false;
    const crouchGuard = inp.down;
    if (level === "low") return crouchGuard;
    if (level === "overhead") return !crouchGuard;
    return true;
  }

  private effectiveDamage(att: FighterState, move: MoveDef): number {
    const def = FIGHTERS[att.id];
    const bonus = move.bonus?.[att.id] ?? 0;
    return (move.damage + bonus) * def.power;
  }

  private resolveHit(att: FighterState, vic: FighterState, move: MoveDef, opts?: { rawDamage?: number; isProjectile?: boolean; chip?: number; victimInput?: InputFrame }): "hit" | "block" | "none" {
    const inp = opts?.victimInput ?? this.inputs?.[vic.side];
    if (this.canBlock(vic, move.level, inp)) {
      let chip = opts?.chip ?? 0;
      if (opts?.isProjectile && opts.chip === undefined) {
        chip = Math.max(1, Math.round((opts.rawDamage ?? move.damage) * 0.16));
      }
      if (!opts?.isProjectile && opts?.chip === undefined) {
        chip = move.id === "uppercut" || move.id === "fireball" ? Math.max(1, Math.round(this.effectiveDamage(att, move) * 0.14)) : 0;
      }
      this.applyBlock(att, vic, move, chip, inp!);
      return "block";
    }

    // damage with combo scaling
    if (move.id === "super") return "none";
    const hitsBefore = att.comboHits;
    const scale = comboScale(hitsBefore);
    const base = opts?.rawDamage ?? this.effectiveDamage(att, move);
    let dmg = Math.max(1, Math.round(base * scale));
    if (opts?.isProjectile) dmg = Math.max(1, Math.round(base * (hitsBefore > 0 ? Math.max(0.6, 1 - 0.1 * hitsBefore) : 1)));
    if (vic.hp - dmg <= 0) dmg = vic.hp;

    att.comboHits = hitsBefore + 1;
    att.comboDamage += dmg;
    att.comboTimer = 85;
    att.maxCombo = Math.max(att.maxCombo, att.comboHits);
    att.meter = Math.min(100, att.meter + move.meterGain);
    if (!opts?.isProjectile) vic.meter = Math.min(100, vic.meter + Math.ceil(move.damage * 0.35));

    vic.hp -= dmg;
    att.damageDealt += dmg;
    vic.hitFlash = 10;
    vic.move = null;
    vic.moveFrame = 0;
    vic.blocking = false;
    vic.crouchGuard = false;
    vic.invuln = 0;
    vic.bufferAction = null;
    vic.superStep = "done";
    // victim's own combo ends when they get hit
    vic.comboHits = 0; vic.comboDamage = 0; vic.comboTimer = 0;

    const dir = att.facing;
    const heavy = move.damage >= 9 || move.id === "uppercut" || move.id === "launcher";
    const isKo = vic.hp <= 0;

    if (isKo) {
      vic.hp = 0;
      const hs = Math.max(move.hitstop, 10);
      this.hitstop = hs; att.hitstop = hs; vic.hitstop = hs;
      this.events.push({
        type: "hit", attacker: att.side, victim: vic.side, move: move.id, damage: dmg, blocked: false,
        x: (att.x + vic.x) / 2, y: Math.max(0.75, vic.y + 1.0), heavy: true, launch: true, ko: true, facing: dir,
      });
      this.beginKo(att, vic, move, true);
      return "hit";
    }

    const hs = move.hitstop;
    this.hitstop = hs; att.hitstop = hs; vic.hitstop = hs;

    if (move.launchY) {
      vic.state = "hitstun";
      vic.stateFrame = 0;
      vic.hitstun = move.hitstun;
      vic.vy = move.launchY;
      vic.vx = dir * Math.max(1.4, move.pushX);
      vic.airborne = true;
      vic.y = Math.max(vic.y, 0.002);
    } else if (move.knockdown) {
      vic.state = "knockdown";
      vic.stateFrame = 0;
      vic.hitstun = 0;
      vic.vy = 4.6;
      vic.vx = dir * move.pushX;
      vic.airborne = true;
      vic.y = Math.max(vic.y, 0.002);
      vic.invuln = 46;
    } else if (vic.airborne || vic.y > 0.02) {
      vic.state = "hitstun";
      vic.stateFrame = 0;
      vic.hitstun = move.hitstun;
      vic.vx = dir * move.pushX * 0.8;
      vic.vy = Math.max(vic.vy, 3.0);
      vic.airborne = true;
    } else {
      vic.state = "hitstun";
      vic.stateFrame = 0;
      vic.hitstun = move.hitstun;
      vic.vx = dir * move.pushX;
      vic.vy = 0;
      vic.airborne = false;
      vic.y = 0;
    }

    this.events.push({
      type: "hit", attacker: att.side, victim: vic.side, move: move.id, damage: dmg, blocked: false,
      x: (att.x + vic.x) / 2 + dir * 0.08, y: vizHitY(vic), heavy, launch: !!move.launchY || !!move.knockdown, ko: false, facing: dir,
    });
    return "hit";
  }

  private applyBlock(att: FighterState, vic: FighterState, move: MoveDef, chipAmount: number, inp: InputFrame): void {
    const crouchGuard = inp.down;
    const chip = Math.min(Math.max(0, chipAmount), Math.max(0, vic.hp - 1));
    vic.hp -= chip;
    att.meter = Math.min(100, att.meter + Math.max(1, Math.round(move.meterGain * 0.4)));
    vic.meter = Math.min(100, vic.meter + 3);
    att.comboHits = 0; att.comboDamage = 0; att.comboTimer = 0;
    vic.state = "blockstun";
    vic.stateFrame = 0;
    vic.blockstun = move.blockstun;
    vic.crouchGuard = crouchGuard;
    vic.crouching = crouchGuard;
    vic.blocking = true;
    vic.move = null;
    vic.moveFrame = 0;
    vic.airborne = false;
    vic.y = 0;
    vic.vx = att.facing * move.pushX * 0.55;
    const hs = Math.max(3, Math.floor(move.hitstop * 0.6));
    this.hitstop = hs; att.hitstop = hs; vic.hitstop = hs;
    this.events.push({
      type: "hit", attacker: att.side, victim: vic.side, move: move.id, damage: chip, blocked: true,
      x: (att.x + vic.x) / 2 + att.facing * 0.05, y: 1.05 + vic.y, heavy: move.damage >= 9, launch: false, ko: false, facing: att.facing,
    });
  }

  /* ------------------------------------------------------- round / match */

  private beginKo(att: FighterState, vic: FighterState, move: MoveDef, fromHit: boolean): void {
    if (this.phase === "ko" || this.phase === "matchOver") return;
    vic.hp = 0;
    vic.state = "ko";
    vic.stateFrame = 0;
    vic.move = null;
    vic.hitstun = 0;
    vic.blockstun = 0;
    vic.vx = att.facing * Math.max(4.6, move.pushX);
    vic.vy = fromHit ? (move.launchY ?? 5.4) : 0;
    if (fromHit) {
      vic.airborne = true;
      vic.y = Math.max(vic.y, 0.02);
    } else {
      vic.airborne = false;
      vic.y = 0;
    }
    vic.koLanded = false;
    // winner returns to an idle state for the KO cinematic
    if (att.state === "attack" || att.state === "super") {
      att.move = null;
      att.superStep = "done";
      att.state = att.airborne || att.y > 0.02 ? "jump" : "idle";
      att.vx = 0;
      att.moveFrame = 0;
      att.bufferAction = null;
    }
    this.phase = "ko";
    this.phaseTimer = fromHit ? 168 : 132;
    this.roundWinner = att.side;
    this.roundReason = "ko";
    this.roundPerfect = att.hp >= att.maxHp;
    this.hitstop = Math.max(this.hitstop, fromHit ? 14 : 4);
    const srcX = vic.x;
    this.events.push({ type: "ko", winner: att.side, x: srcX, y: Math.max(0.9, vic.y + 1.0), reason: "ko" });
  }

  roundPerfect = false;

  private timeUp(): void {
    if (this.phase !== "fight") return;
    const [a, b] = this.fighters;
    const ra = a.hp / a.maxHp, rb = b.hp / b.maxHp;
    let winner: Side | null = null;
    if (ra > rb + 1e-6) winner = 0;
    else if (rb > ra + 1e-6) winner = 1;
    this.phase = "ko";
    this.phaseTimer = 132;
    this.roundReason = "time";
    this.roundWinner = winner;
    this.roundPerfect = false;
    for (const f of this.fighters) {
      f.move = null; f.superStep = "done"; f.vx = 0; f.hitstop = 0;
    }
    this.hitstop = 0;
    this.events.push({ type: "ko", winner, x: winner === null ? 0 : this.fighters[winner].x, y: 1.2, reason: "time" });
  }

  private finishRoundAward(): void {
    const w = this.roundWinner;
    const reason = this.roundReason;
    this.totalTimeUsed += ROUND_TIME - this.timeLeft;
    if (w !== null) {
      const win = this.fighters[w];
      const lose = this.fighters[1 - w];
      win.roundsWon++;
      this.roundsPlayed++;
      win.state = "win"; win.stateFrame = 0; win.winPose = true; win.move = null; win.vx = 0; win.blocking = false; win.crouching = false;
      if (win.airborne || win.y > 0.02) { win.y = 0; win.vy = 0; win.airborne = false; }
      if (lose.state !== "ko") {
        lose.state = "lose"; lose.stateFrame = 0; lose.move = null; lose.vx = 0; lose.crouching = false; lose.blocking = false;
        if (lose.airborne || lose.y > 0.02) { lose.y = 0; lose.vy = 0; lose.airborne = false; }
      }
      const perfect = this.roundPerfect || win.hp >= win.maxHp;
      if (perfect) this.perfectAny = true;
      this.events.push({ type: "round-end", winner: w, round: this.round, reason, perfect });
      if (win.roundsWon >= ROUNDS_TO_WIN) {
        this.finishMatch(w);
        return;
      }
      this.round++;
      this.setupRound(true);
    } else {
      this.events.push({ type: "round-end", winner: null, round: this.round, reason, perfect: false });
      this.setupRound(true); // replay on a draw without changing the round number
    }
  }

  private finishMatch(winner: Side): void {
    this.phase = "matchOver";
    this.matchWinner = winner;
    const win = this.fighters[winner];
    const playerWon = winner === 0;
    const diffBonus = DIFFICULTY_LABEL[this.cfg.difficulty].bonus;
    const maxCombo = Math.max(this.fighters[0].maxCombo, this.fighters[1].maxCombo);
    let score = 0;
    if (playerWon) {
      score = 2000 + Math.round(this.timeLeft * 25) + Math.round(win.hp * 20) + maxCombo * 120 + win.roundsWon * 300 + diffBonus + (this.perfectAny ? 800 : 0);
    } else {
      score = 150 + win.roundsWon * 300 + maxCombo * 60 + Math.round(this.fighters[0].damageDealt * 8) + Math.round(this.timeLeft * 5);
    }
    score = Math.max(0, Math.round(score));
    this.result = {
      winner,
      playerWon,
      score,
      roundsWon: [this.fighters[0].roundsWon, this.fighters[1].roundsWon],
      roundsPlayed: this.roundsPlayed,
      timeUsed: Math.round(this.totalTimeUsed),
      maxCombo,
      damageDealt: Math.round(this.fighters[0].damageDealt),
      hpLeft: Math.round(this.fighters[0].hp),
      perfect: this.perfectAny,
      difficulty: this.cfg.difficulty,
      mode: this.cfg.mode,
      playerId: this.cfg.playerId,
      opponentId: this.cfg.opponentId,
    };
    this.events.push({ type: "match-end", result: this.result });
  }

  private separate(): void {
    const [a, b] = this.fighters;
    if (a.airborne && a.y > 0.35) return;
    if (b.airborne && b.y > 0.35) return;
    if (a.state === "super" || b.state === "super") return;
    if (a.state === "ko" && b.state === "ko") return;
    const dx = b.x - a.x;
    const dist = Math.abs(dx);
    if (dist >= PUSHBOX) return;
    const dir = dx >= 0 ? 1 : -1;
    const overlap = PUSHBOX - dist;
    a.x = clamp(a.x - dir * overlap * 0.5, -STAGE_LIMIT, STAGE_LIMIT);
    b.x = clamp(b.x + dir * overlap * 0.5, -STAGE_LIMIT, STAGE_LIMIT);
    // corner correction
    const dx2 = b.x - a.x;
    if (Math.abs(dx2) < PUSHBOX - 0.001) {
      const rem = PUSHBOX - Math.abs(dx2);
      if (a.x <= -STAGE_LIMIT + 0.001) b.x = clamp(b.x + dir * rem, -STAGE_LIMIT, STAGE_LIMIT);
      else if (b.x >= STAGE_LIMIT - 0.001) a.x = clamp(a.x - dir * rem, -STAGE_LIMIT, STAGE_LIMIT);
    }
  }

  /* -------------------------------------------------- debug / QA helpers */

  setPositions(x0: number, x1: number): void {
    this.fighters[0].x = clamp(x0, -STAGE_LIMIT, STAGE_LIMIT);
    this.fighters[1].x = clamp(x1, -STAGE_LIMIT, STAGE_LIMIT);
    this.fighters[0].facing = x1 >= x0 ? 1 : -1;
    this.fighters[1].facing = x1 >= x0 ? -1 : 1;
  }

  debugMove(side: Side, id: MoveId): void {
    const f = this.fighters[side];
    const opp = this.fighters[(1 - side) as Side];
    const airOk = id === "airKick" && f.state === "jump";
    if (!airOk && f.state !== "idle" && f.state !== "walk" && f.state !== "crouch" && f.state !== "guard") return;
    if (!airOk) f.facing = opp.x >= f.x ? 1 : -1;
    if (id === "super") { f.meter = 100; this.startSuper(f, opp); return; }
    this.startMove(f, MOVES[id], { ...this.empty() });
  }

  debugJump(side: Side): void {
    const f = this.fighters[side];
    const opp = this.fighters[(1 - side) as Side];
    if (f.state === "idle" || f.state === "walk" || f.state === "crouch" || f.state === "guard") {
      f.facing = opp.x >= f.x ? 1 : -1;
      this.startJump(f, opp, false, false);
    }
  }

  debugSetHp(side: Side, hp: number): void { this.fighters[side].hp = clamp(hp, 1, this.fighters[side].maxHp); }
  debugSetMeter(side: Side, meter: number): void { this.fighters[side].meter = clamp(meter, 0, 100); }
  debugSkipIntro(): void { if (this.phase === "intro") { this.phaseTimer = 0; } }
  debugStartFight(): void {
    if (this.phase === "intro") { this.phase = "fight"; this.phaseTimer = 0; this.events.push({ type: "fight", round: this.round }); }
  }

  private empty(): InputFrame {
    return { left: false, right: false, up: false, down: false, guard: false, light: false, heavy: false, kick: false, special: false, uppercut: false, super: false };
  }
}

function vizHitY(vic: FighterState): number {
  return Math.min(1.75, vic.y + (vic.crouching ? 0.72 : 1.12));
}

export { AI_PRESETS };
