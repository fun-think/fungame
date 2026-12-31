/** CLOVER QUEST 核心引擎：确定性 60 Hz 固定步进的 2.5D 平台跳跃物理与规则（不依赖 React / three / DOM）。 */
import {
  AIR_ACCEL,
  AIR_DRAG,
  APEX_HANG,
  APEX_THRESHOLD,
  BIG_H,
  BIG_W,
  BUFFER_TICKS,
  COYOTE_TICKS,
  ENEMY,
  FRICTION,
  G_FALL,
  G_RISE,
  GROUND_ACCEL,
  INVULN_TIME,
  JUMP_CUT,
  JUMP_V,
  MAX_FALL,
  RUN_SPEED,
  SHELL_SPEED,
  SMALL_H,
  SMALL_W,
  SPRING_V,
  STAR_TIME,
  STOMP_BOUNCE,
  STOMP_BOUNCE_HELD,
  T_BRICK,
  T_QUESTION,
  T_USED,
  TICK,
  WALK_SPEED,
} from "./constants";
import type { EnemyKind, LevelDef } from "./levels";

export type SfxName =
  | "jump"
  | "coin"
  | "stomp"
  | "kick"
  | "bump"
  | "break"
  | "powerup"
  | "bell"
  | "hurt"
  | "oneup"
  | "flag"
  | "gameover"
  | "ui"
  | "spring"
  | "checkpoint";

export type FxKind =
  | "coin"
  | "stomp"
  | "bump"
  | "break"
  | "powerup"
  | "kick"
  | "hurt"
  | "die"
  | "spring"
  | "flag"
  | "checkpoint"
  | "oneup"
  | "pop"
  | "text";

export interface FxEvent {
  kind: FxKind;
  x: number;
  y: number;
  n?: number;
  text?: string;
  /** 需要按当前语言渲染的文案键（由渲染层翻译） */
  textKey?: string;
  dir?: number;
  big?: boolean;
  tone?: "gold" | "red" | "cyan";
}

export interface InputState {
  left: boolean;
  right: boolean;
  jump: boolean;
  run: boolean;
}

export type EngineStatus = "playing" | "dying" | "clear" | "gameover";

export interface PlayerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  big: boolean;
  onGround: boolean;
  facing: 1 | -1;
  invuln: number;
  star: number;
  lastGround: number;
  lastPress: number;
  jumping: boolean;
  cutDone: boolean;
  ride: number;
  anim: "idle" | "run" | "jump" | "fall" | "dead" | "clear";
  chain: number;
  landPulse: number;
  growPulse: number;
}

export interface EnemyState {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  dir: 1 | -1;
  state: "walk" | "shell" | "shellMove" | "dead" | "flip";
  timer: number;
  grounded: boolean;
  anchor?: { x: number; y: number; range: number; speed: number; phase: number };
  remove: boolean;
  squash: number;
}

export type ItemKind = "fruit" | "bell" | "coinPop";

export interface ItemState {
  id: number;
  kind: ItemKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  dir: 1 | -1;
  state: "rise" | "active" | "gone";
  riseTarget: number;
  remove: boolean;
  timer: number;
}

export interface PlatformState {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  w: number;
  dx: number;
  dy: number;
}

export interface CoinState {
  x: number;
  y: number;
  taken: boolean;
}

export interface SpringState {
  x: number;
  y: number;
  anim: number;
}

const approach = (v: number, target: number, maxDelta: number): number => {
  if (v < target) return Math.min(target, v + maxDelta);
  if (v > target) return Math.max(target, v - maxDelta);
  return v;
};

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

export interface EngineInit {
  lives?: number;
  score?: number;
  coins?: number;
  coinCount?: number;
  big?: boolean;
}

export class CloverEngine {
  level: LevelDef;
  levelIndex: number;
  status: EngineStatus = "playing";
  statusTimer = 0;
  timeLeft: number;
  tick = 0;
  score: number;
  coinCount: number; // 累计金币（100 枚加一条命）
  lives: number;
  player: PlayerState;
  enemies: EnemyState[] = [];
  items: ItemState[] = [];
  coins: CoinState[] = [];
  platforms: PlatformState[] = [];
  springs: SpringState[] = [];
  bumps = new Map<number, number>(); // tile index -> 剩余顶砖动画秒数
  checkpoint: { x: number; y: number };
  cpFlags: boolean[];
  flagBonus = 0;
  timeBonus = 0;
  flagAnim = 0;
  clearDone = false;

  sfxQueue: SfxName[] = [];
  fxQueue: FxEvent[] = [];
  private prevJump = false;
  private input: InputState = { left: false, right: false, jump: false, run: false };
  private nextId = 1;

  constructor(level: LevelDef, levelIndex = 0, init: EngineInit = {}) {
    this.level = level;
    this.levelIndex = levelIndex;
    this.timeLeft = level.time;
    this.score = init.score ?? 0;
    this.coinCount = init.coinCount ?? init.coins ?? 0;
    this.lives = init.lives ?? 3;
    this.checkpoint = { x: level.start.x, y: level.start.y };
    this.cpFlags = level.checkpoints.map(() => false);
    this.player = this.makePlayer(level.start.x, level.start.y, !!init.big);
    this.coins = level.coins.map((c) => ({ x: c.x, y: c.y, taken: false }));
    this.springs = level.springs.map((s) => ({ x: s.x, y: s.y, anim: 0 }));
    this.spawnEnemies();
    this.platforms = level.moves.map((m) => ({ x: m.x, y: m.y, prevX: m.x, prevY: m.y, w: m.width, dx: 0, dy: 0 }));
  }

  private makePlayer(x: number, y: number, big: boolean): PlayerState {
    return {
      x,
      y,
      vx: 0,
      vy: 0,
      w: big ? BIG_W : SMALL_W,
      h: big ? BIG_H : SMALL_H,
      big,
      onGround: false,
      facing: 1,
      invuln: 0,
      star: 0,
      lastGround: -999,
      lastPress: -999,
      jumping: false,
      cutDone: true,
      ride: -1,
      anim: "idle",
      chain: 0,
      landPulse: 0,
      growPulse: 0,
    };
  }

  private spawnEnemies(): void {
    this.enemies = this.level.spawns.map((s) => {
      const spec = ENEMY[s.kind];
      const e: EnemyState = {
        id: this.nextId++,
        kind: s.kind,
        x: s.x,
        y: s.y,
        vx: 0,
        vy: 0,
        w: spec.w,
        h: spec.h,
        dir: s.dir ?? -1,
        state: "walk",
        timer: 0,
        grounded: false,
        remove: false,
        squash: 0,
      };
      if (s.kind === "flutter") {
        const range = s.range ?? 2.6;
        const speed = s.speed ?? 1.0;
        const phase = s.phase ?? 0;
        const anchor = { x: s.x, y: s.y + 1.2, range, speed, phase };
        e.anchor = anchor;
        e.x = anchor.x + Math.sin(phase) * range;
        e.y = anchor.y + Math.sin(phase * 2.3) * 0.55;
        e.h = 0.95;
      } else {
        // 让地面敌人先落到平台上（按角色高度从 y 往下找最近的实心面）
        let gy = s.y;
        for (let j = Math.floor(s.y); j >= 0; j--) {
          if (this.solid(Math.floor(s.x), j)) {
            gy = j + 1;
            break;
          }
        }
        e.y = gy;
        if (s.speed) {
          // 自定义速度写进 dir 之外：存 timer 暂不用，统一用表内速度
        }
      }
      return e;
    });
  }

  // ------------------------------------------------------------------ tiles

  tileAt(tx: number, j: number): number {
    const { width, height, tiles } = this.level;
    if (tx < 0 || tx >= width || j < 0 || j >= height) return 0;
    return tiles[j * width + tx];
  }

  solid(tx: number, j: number): boolean {
    return this.tileAt(tx, j) !== 0;
  }

  setTile(tx: number, j: number, t: number): void {
    const { width, height, tiles } = this.level;
    if (tx < 0 || tx >= width || j < 0 || j >= height) return;
    tiles[j * width + tx] = t;
  }

  // ------------------------------------------------------------------ helpers

  private sfx(name: SfxName): void {
    this.sfxQueue.push(name);
  }

  private fx(e: FxEvent): void {
    this.fxQueue.push(e);
  }

  private addScore(points: number, x: number, y: number, tone: FxEvent["tone"] = "gold"): void {
    this.score += points;
    this.fx({ kind: "text", x, y, text: `${points}`, tone });
  }

  private addCoin(x: number, y: number): void {
    this.coinCount += 1;
    this.score += 200;
    this.sfx("coin");
    this.fx({ kind: "coin", x, y });
    if (this.coinCount % 100 === 0) {
      this.lives += 1;
      this.sfx("oneup");
      this.fx({ kind: "oneup", x, y });
      this.fx({ kind: "text", x, y: y + 0.8, text: "1UP", tone: "cyan" });
    }
  }

  // ------------------------------------------------------------------ main step

  step(input: InputState): void {
    if (this.status === "dying") {
      this.input = input;
      this.stepDying();
      return;
    }
    if (this.status === "clear") {
      this.stepClear();
      return;
    }
    if (this.status === "gameover") {
      this.input = input;
      return;
    }

    this.input = input;
    this.tick += 1;
    this.timeLeft = Math.max(0, this.timeLeft - TICK);
    if (this.timeLeft <= 0) {
      this.killPlayer();
      return;
    }

    // timers
    for (const [k, v] of this.bumps) {
      const n = v - TICK;
      if (n <= 0) this.bumps.delete(k);
      else this.bumps.set(k, n);
    }
    for (const s of this.springs) if (s.anim > 0) s.anim = Math.max(0, s.anim - TICK);

    this.updatePlatforms();
    this.updatePlayer(input);
    this.updateItems();
    this.updateEnemies();
    this.collidePlayerEnemies();
    this.collideHazards();
    this.updateCheckpoints();
    this.checkFlag();
  }

  private updatePlatforms(): void {
    const defs = this.level.moves;
    for (let i = 0; i < this.platforms.length; i++) {
      const d = defs[i];
      const p = this.platforms[i];
      const k = (1 - Math.cos((this.tick / 60 / d.period) * Math.PI * 2 + (d.phase ?? 0))) / 2;
      const nx = d.x + d.dx * k;
      const ny = d.y + d.dy * k;
      p.prevX = p.x;
      p.prevY = p.y;
      p.dx = nx - p.x;
      p.dy = ny - p.y;
      p.x = nx;
      p.y = ny;
    }
  }

  private updatePlayer(input: InputState): void {
    const p = this.player;
    if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - TICK);
    if (p.star > 0) p.star = Math.max(0, p.star - TICK);
    if (p.landPulse > 0) p.landPulse = Math.max(0, p.landPulse - TICK * 4);
    if (p.growPulse > 0) p.growPulse = Math.max(0, p.growPulse - TICK * 3);

    const jumpPressed = input.jump && !this.prevJump;
    this.prevJump = input.jump;

    // 平台携带
    if (p.ride >= 0 && p.onGround) {
      const plat = this.platforms[p.ride];
      if (plat) {
        p.x += plat.dx;
        p.y += plat.dy;
      }
    }
    p.ride = -1;

    // 水平输入
    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const maxSpeed = input.run ? RUN_SPEED : WALK_SPEED;
    const target = dir * maxSpeed;
    if (dir !== 0) {
      p.facing = dir as 1 | -1;
      const accel = p.onGround ? GROUND_ACCEL : AIR_ACCEL;
      const reversing = p.vx !== 0 && Math.sign(p.vx) !== Math.sign(target);
      const over = Math.abs(p.vx) > maxSpeed && Math.sign(p.vx) === Math.sign(target);
      const rate = reversing ? (p.onGround ? FRICTION : AIR_ACCEL) : over ? (p.onGround ? FRICTION : AIR_DRAG) : accel;
      p.vx = approach(p.vx, target, rate * TICK);
    } else {
      const decel = p.onGround ? FRICTION : AIR_DRAG;
      p.vx = approach(p.vx, 0, decel * TICK);
    }

    // 跳跃窗口（整 tick 时间戳，避免浮点计时丢 tick）
    if (jumpPressed) p.lastPress = this.tick;
    const withinBuffer = this.tick - p.lastPress <= BUFFER_TICKS;
    const withinCoyote = this.tick - p.lastGround <= COYOTE_TICKS + 1;
    if (withinBuffer && withinCoyote) {
      p.vy = JUMP_V;
      p.onGround = false;
      p.jumping = true;
      p.cutDone = false;
      p.lastPress = -999;
      p.lastGround = -999;
      this.sfx("jump");
      this.fx({ kind: "spring", x: p.x, y: p.y, big: false });
    }

    // 可变跳跃高度：上升途中松开跳键 → 切断一次
    if (p.jumping && !input.jump && !p.cutDone && p.vy > 0) {
      p.vy *= JUMP_CUT;
      p.cutDone = true;
    }

    // 重力（上升 / 下落不同，顶点滞空）
    let g = p.vy > 0 ? G_RISE : G_FALL;
    if (input.jump && Math.abs(p.vy) < APEX_THRESHOLD) g *= APEX_HANG;
    p.vy = Math.max(-MAX_FALL, p.vy - g * TICK);

    const wasGround = p.onGround;
    const fallSpeed = p.vy;

    this.movePlayerX(p);
    this.movePlayerY(p);
    if (p.onGround) p.lastGround = this.tick;

    if (!wasGround && p.onGround && fallSpeed < -10) {
      p.landPulse = 1;
      if (p.chain >= 3) {
        // 连续踩怪落地的额外奖励
      }
    }
    if (p.onGround) {
      p.chain = 0;
      p.jumping = false;
    }

    // 动画状态（渲染读取）
    if (p.onGround) {
      p.anim = Math.abs(p.vx) > 0.4 ? "run" : "idle";
    } else {
      p.anim = p.vy > 0.5 ? "jump" : "fall";
    }

    // 掉出屏幕
    if (p.y < -3) this.killPlayer();
  }

  private movePlayerX(p: PlayerState): void {
    p.x += p.vx * TICK;
    const half = p.w / 2;
    const j0 = Math.floor(p.y + 0.02);
    const j1 = Math.floor(p.y + p.h - 0.02);
    if (p.vx > 0) {
      const tx = Math.floor(p.x + half);
      for (let j = j0; j <= j1; j++) {
        if (this.solid(tx, j)) {
          p.x = tx - half - 0.0001;
          p.vx = 0;
          break;
        }
      }
    } else if (p.vx < 0) {
      const tx = Math.floor(p.x - half);
      for (let j = j0; j <= j1; j++) {
        if (this.solid(tx, j)) {
          p.x = tx + 1 + half + 0.0001;
          p.vx = 0;
          break;
        }
      }
    }
    // 关卡左右边界
    p.x = clamp(p.x, half, this.level.width - half);

    // 移动平台侧面
    for (const plat of this.platforms) {
      const x0 = plat.x - plat.w / 2;
      const x1 = plat.x + plat.w / 2;
      const top = plat.y;
      const bottom = plat.y - 0.34;
      if (p.y + p.h > bottom + 0.02 && p.y < top - 0.04 && p.x + half > x0 && p.x - half < x1) {
        if (p.vx > 0) {
          p.x = x0 - half - 0.0001;
          p.vx = 0;
        } else if (p.vx < 0) {
          p.x = x1 + half + 0.0001;
          p.vx = 0;
        } else {
          // 平台横移挤到玩家
          const mid = (Math.max(p.x - half, x0) + Math.min(p.x + half, x1)) / 2;
          p.x += p.x < plat.x ? x0 - (p.x + half) : x1 - (p.x - half);
          void mid;
        }
      }
    }
  }

  private movePlayerY(p: PlayerState): void {
    const prevY = p.y;
    p.y += p.vy * TICK;
    const half = p.w / 2;
    let landed = false;

    if (p.vy <= 0) {
      const j = Math.floor(p.y);
      const xa = Math.floor(p.x - half + 0.002);
      const xb = Math.floor(p.x + half - 0.002);
      for (let tx = xa; tx <= xb; tx++) {
        if (this.solid(tx, j)) {
          p.y = j + 1;
          p.vy = 0;
          landed = true;
          break;
        }
      }
      if (!landed) {
        for (let i = 0; i < this.platforms.length; i++) {
          const plat = this.platforms[i];
          const x0 = plat.x - plat.w / 2;
          const x1 = plat.x + plat.w / 2;
          if (p.x + half > x0 + 0.001 && p.x - half < x1 - 0.001 && prevY >= plat.y - 0.03 && p.y <= plat.y + 0.02) {
            p.y = plat.y;
            p.vy = 0;
            landed = true;
            p.ride = i;
            break;
          }
        }
      }
    } else {
      // 上升：顶砖块 / 碰平台底面
      const j = Math.floor(p.y + p.h);
      const xa = Math.floor(p.x - half + 0.002);
      const xb = Math.floor(p.x + half - 0.002);
      let bestTx = -1;
      let bestD = 1e9;
      for (let tx = xa; tx <= xb; tx++) {
        if (this.solid(tx, j)) {
          const d = Math.abs(tx + 0.5 - p.x);
          if (d < bestD) {
            bestD = d;
            bestTx = tx;
          }
        }
      }
      if (bestTx >= 0) {
        p.y = j - p.h - 0.0001;
        p.vy = 0;
        p.jumping = false;
        this.hitBlock(bestTx, j);
      } else {
        for (const plat of this.platforms) {
          const x0 = plat.x - plat.w / 2;
          const x1 = plat.x + plat.w / 2;
          const bottom = plat.y - 0.34;
          if (p.x + half > x0 && p.x - half < x1 && prevY + p.h <= bottom + 0.02 && p.y + p.h >= bottom) {
            p.y = bottom - p.h - 0.0001;
            p.vy = 0;
            break;
          }
        }
      }
    }

    p.onGround = landed && p.vy <= 0;
  }

  // ------------------------------------------------------------------ blocks

  private hitBlock(tx: number, j: number): void {
    const t = this.tileAt(tx, j);
    const idx = j * this.level.width + tx;
    const p = this.player;
    if (t === T_BRICK) {
      if (p.big) {
        this.setTile(tx, j, 0);
        this.bumps.delete(idx);
        this.addScore(50, tx + 0.5, j + 1.4, "gold");
        this.sfx("break");
        this.fx({ kind: "break", x: tx + 0.5, y: j + 0.5, n: 8 });
        this.bumpEnemiesOnTop(tx, j);
      } else {
        this.bumps.set(idx, 0.2);
        this.sfx("bump");
        this.fx({ kind: "bump", x: tx + 0.5, y: j });
        this.bumpEnemiesOnTop(tx, j);
      }
    } else if (t === T_QUESTION) {
      this.setTile(tx, j, T_USED);
      this.bumps.set(idx, 0.24);
      this.sfx("bump");
      this.fx({ kind: "bump", x: tx + 0.5, y: j });
      const content = this.level.qContent.get(idx) ?? "coin";
      if (content === "coin") {
        this.addCoin(tx + 0.5, j + 1.9);
        this.items.push({
          id: this.nextId++, kind: "coinPop", x: tx + 0.5, y: j + 1.05, vx: 0, vy: 11, dir: 1,
          state: "active", riseTarget: 0, remove: false, timer: 0.62,
        });
      } else if (content === "fruit") {
        this.items.push({
          id: this.nextId++, kind: "fruit", x: tx + 0.5, y: j + 1.0, vx: 0, vy: 0, dir: p.x <= tx + 0.5 ? 1 : -1,
          state: "rise", riseTarget: j + 1.92, remove: false, timer: 0,
        });
      } else {
        this.items.push({
          id: this.nextId++, kind: "bell", x: tx + 0.5, y: j + 1.0, vx: 0, vy: 0, dir: p.x <= tx + 0.5 ? 1 : -1,
          state: "rise", riseTarget: j + 1.92, remove: false, timer: 0,
        });
      }
      this.bumpEnemiesOnTop(tx, j);
    } else if (t === T_USED) {
      this.bumps.set(idx, 0.16);
      this.sfx("bump");
      this.fx({ kind: "bump", x: tx + 0.5, y: j });
    } else {
      this.sfx("bump");
    }
  }

  private bumpEnemiesOnTop(tx: number, j: number): void {
    const cx = tx + 0.5;
    const top = j + 1;
    for (const e of this.enemies) {
      if (e.remove || e.state === "dead" || e.state === "flip") continue;
      if (e.kind === "flutter") continue;
      if (Math.abs(e.x - cx) < 0.95 && Math.abs(e.y - top) < 0.35) {
        this.killEnemy(e, true);
      }
    }
  }

  // ------------------------------------------------------------------ items

  private updateItems(): void {
    const p = this.player;
    for (const it of this.items) {
      if (it.remove) continue;
      if (it.kind === "coinPop") {
        it.timer -= TICK;
        it.vy -= 46 * TICK;
        it.y += it.vy * TICK;
        if (it.timer <= 0) it.remove = true;
        continue;
      }
      if (it.state === "rise") {
        it.y += 3.4 * TICK;
        if (it.y >= it.riseTarget) {
          it.y = it.riseTarget;
          it.state = "active";
          it.vy = it.kind === "bell" ? 4.5 : 0;
          it.vx = it.kind === "bell" ? it.dir * 1.3 : 0;
        }
        continue;
      }
      // active: 星苹果会走，星铃会弹
      if (it.kind === "fruit") {
        it.vx = it.dir * 2.3;
        it.vy = Math.max(-18, it.vy - 42 * TICK);
        it.x += it.vx * TICK;
        const half = 0.28;
        const j0 = Math.floor(it.y + 0.05);
        const j1 = Math.floor(it.y + 0.55);
        const frontTx = Math.floor(it.x + it.dir * (half + 0.02));
        let blocked = false;
        for (let j = j0; j <= j1; j++) if (this.solid(frontTx, j)) blocked = true;
        if (blocked) {
          it.dir = (it.dir * -1) as 1 | -1;
          it.x = it.dir > 0 ? frontTx + half + 0.01 : frontTx + 1 - half - 0.01;
        }
        it.y += it.vy * TICK;
        const j = Math.floor(it.y);
        const xa = Math.floor(it.x - half + 0.02);
        const xb = Math.floor(it.x + half - 0.02);
        for (let tx = xa; tx <= xb; tx++) {
          if (this.solid(tx, j)) {
            it.y = j + 1;
            it.vy = 0;
            break;
          }
        }
        if (it.y < -3) it.remove = true;
      } else {
        it.vy = Math.max(-20, it.vy - 32 * TICK);
        it.x += it.vx * TICK;
        const half = 0.28;
        const j = Math.floor(it.y);
        const xa = Math.floor(it.x - half + 0.02);
        const xb = Math.floor(it.x + half - 0.02);
        let floor = false;
        for (let tx = xa; tx <= xb; tx++) if (this.solid(tx, j) && it.vy <= 0 && it.y <= j + 1 + 0.05) floor = true;
        it.y += it.vy * TICK;
        if (floor || (it.vy <= 0 && this.solid(Math.floor(it.x), Math.floor(it.y)))) {
          const groundRow = Math.floor(it.y);
          if (this.solid(Math.floor(it.x), groundRow) && it.vy <= 0) {
            it.y = groundRow + 1;
            it.vy = Math.abs(it.vy) * 0.55;
            if (it.vy < 1.5) it.vy = 5.5;
          }
        }
        if (it.x < 1) it.vx = Math.abs(it.vx);
        if (it.x > this.level.width - 1) it.vx = -Math.abs(it.vx);
        if (it.y < -3) it.remove = true;
      }

      // 拾取
      const ix = it.x;
      const iy = it.y + 0.3;
      if (
        p.x + p.w / 2 > ix - 0.32 &&
        p.x - p.w / 2 < ix + 0.32 &&
        p.y < iy + 0.36 &&
        p.y + p.h > iy - 0.36
      ) {
        it.remove = true;
        this.addScore(1000, it.x, it.y + 1.1, "gold");
        if (it.kind === "fruit") {
          if (!p.big) {
            p.big = true;
            p.w = BIG_W;
            p.h = BIG_H;
            p.growPulse = 1;
            p.y += 0.02;
          }
          this.sfx("powerup");
          this.fx({ kind: "powerup", x: it.x, y: iy, big: true });
        } else {
          p.star = STAR_TIME;
          this.sfx("bell");
          this.fx({ kind: "powerup", x: it.x, y: iy, tone: "gold" });
        }
      }
    }
    if (this.items.some((i) => i.remove)) this.items = this.items.filter((i) => !i.remove);
  }

  // ------------------------------------------------------------------ enemies

  private updateEnemies(): void {
    const t = this.tick / 60;
    for (const e of this.enemies) {
      if (e.remove) continue;
      if (e.state === "dead") {
        e.timer -= TICK;
        e.squash = Math.min(1, e.squash + TICK * 8);
        if (e.timer <= 0) e.remove = true;
        continue;
      }
      if (e.state === "flip") {
        e.vy -= 46 * TICK;
        e.x += e.vx * TICK;
        e.y += e.vy * TICK;
        if (e.y < -4) e.remove = true;
        continue;
      }
      if (e.kind === "flutter" && e.anchor) {
        const a = e.anchor;
        const ang = t * a.speed + a.phase;
        e.x = a.x + Math.sin(ang) * a.range;
        e.y = a.y + Math.sin(ang * 2.3) * 0.55;
        e.dir = Math.cos(ang) >= 0 ? 1 : -1;
        continue;
      }
      if (e.kind === "spiky" && !e.grounded && e.vy === 0) {
        // 落地前的初始重力在下文处理
      }

      // 地面敌人
      if (e.state === "shell") {
        e.timer -= TICK;
        if (e.timer <= 0) {
          e.state = "walk";
          e.dir = (e.dir * -1) as 1 | -1;
          e.h = ENEMY.shellbug.h;
        }
      }
      let speed = 0;
      if (e.state === "walk") speed = ENEMY[e.kind].speed * e.dir;
      else if (e.state === "shellMove") speed = SHELL_SPEED * e.dir;
      if (e.kind === "flutter") speed = 0;

      // 水平
      e.x += speed * TICK;
      const half = e.w / 2;
      const midJ = Math.floor(e.y + 0.35);
      if (e.state !== "shell") {
        const frontTx = Math.floor(e.x + Math.sign(speed || e.dir) * (half + 0.03));
        if (this.solid(frontTx, midJ)) {
          if (e.state === "shellMove") {
            e.dir = (e.dir * -1) as 1 | -1;
            this.sfx("bump");
          } else {
            e.dir = (e.dir * -1) as 1 | -1;
          }
          e.x = e.dir > 0 ? frontTx + half + 0.02 : frontTx + 1 - half - 0.02;
        }
      }

      // 重力 + 落地
      e.vy = Math.max(-22, e.vy - 46 * TICK);
      e.y += e.vy * TICK;
      const j = Math.floor(e.y);
      const xa = Math.floor(e.x - half + 0.04);
      const xb = Math.floor(e.x + half - 0.04);
      let floor = false;
      let floorRow = j;
      for (let tx = xa; tx <= xb; tx++) {
        if (this.solid(tx, j)) {
          floor = true;
          floorRow = j;
          break;
        }
      }
      if (floor && e.vy <= 0) {
        e.y = floorRow + 1;
        e.vy = 0;
        e.grounded = true;
      } else {
        e.grounded = false;
      }

      // 行走怪在平台边缘掉头（铁壳虫滑壳不回头，直接掉下去）
      if (e.state === "walk" && e.grounded) {
        const aheadTx = Math.floor(e.x + e.dir * (half + 0.08));
        if (!this.solid(aheadTx, Math.floor(e.y - 0.5))) {
          e.dir = (e.dir * -1) as 1 | -1;
        }
      }

      // 移动的铁壳：撞到其它敌人就击飞
      if (e.state === "shellMove") {
        for (const o of this.enemies) {
          if (o === e || o.remove || o.state === "dead" || o.state === "flip") continue;
          if (Math.abs(o.x - e.x) < (o.w + e.w) / 2 && Math.abs(o.y - e.y) < Math.max(o.h, e.h)) {
            this.killEnemy(o, true);
          }
        }
      }
      if (e.y < -4) e.remove = true;
    }
    if (this.enemies.some((e) => e.remove)) this.enemies = this.enemies.filter((e) => !e.remove);
  }

  private killEnemy(e: EnemyState, flip: boolean, points = 100): void {
    if (e.state === "dead" || e.state === "flip") return;
    if (e.kind === "spiky" && !flip) return;
    if (flip) {
      e.state = "flip";
      e.vy = 9.5;
      e.vx = e.dir * 1.6;
      this.fx({ kind: "pop", x: e.x, y: e.y + e.h * 0.5 });
    } else {
      e.state = "dead";
      e.timer = 0.45;
    }
    if (points > 0) this.addScore(points, e.x, e.y + e.h + 0.4, "gold");
  }

  private collidePlayerEnemies(): void {
    const p = this.player;
    const px0 = p.x - p.w / 2;
    const px1 = p.x + p.w / 2;
    const py0 = p.y;
    const py1 = p.y + p.h;
    for (const e of this.enemies) {
      if (e.remove || e.state === "dead" || e.state === "flip") continue;
      const ex0 = e.x - e.w / 2;
      const ex1 = e.x + e.w / 2;
      const ey0 = e.y;
      const ey1 = e.y + e.h;
      if (px1 <= ex0 || px0 >= ex1 || py1 <= ey0 || py0 >= ey1) continue;

      if (p.star > 0) {
        this.killEnemy(e, true, 200);
        this.sfx("kick");
        continue;
      }

      const prevBottom = p.y - p.vy * TICK;
      const stomped = p.vy < -0.5 && prevBottom >= ey1 - 0.38;

      if (e.kind === "spiky") {
        this.hurtPlayer();
        continue;
      }

      if (e.kind === "shellbug" && e.state === "shell") {
        // 踢壳：从哪边碰就往反方向踢
        const dir: 1 | -1 = p.x <= e.x ? 1 : -1;
        e.state = "shellMove";
        e.dir = dir;
        e.timer = 0;
        if (stomped) this.bouncePlayer();
        else {
          // 侧面碰壳不受伤：把玩家轻微推开
          p.x = dir > 0 ? ex0 - p.w / 2 - 0.02 : ex1 + p.w / 2 + 0.02;
        }
        this.addScore(100, e.x, e.y + 1.0, "gold");
        this.sfx("kick");
        this.fx({ kind: "kick", x: e.x, y: e.y + 0.4, dir });
        continue;
      }
      if (e.kind === "shellbug" && e.state === "shellMove") {
        if (stomped) {
          e.state = "shell";
          e.timer = 7;
          this.bouncePlayer();
          this.sfx("stomp");
          this.fx({ kind: "stomp", x: e.x, y: e.y + 0.7, n: 1 });
        } else {
          this.hurtPlayer();
        }
        continue;
      }

      if (stomped) {
        p.chain = Math.min(p.chain + 1, 8);
        const chainPoints = 100 * Math.pow(2, Math.min(p.chain - 1, 3));
        if (p.chain >= 8) {
          this.lives += 1;
          this.sfx("oneup");
          this.fx({ kind: "oneup", x: e.x, y: e.y + 1.2 });
        } else {
          this.addScore(chainPoints, e.x, e.y + 1.1, "gold");
        }
        if (e.kind === "shellbug") {
          e.state = "shell";
          e.timer = 7;
          e.squash = 0;
        } else {
          this.killEnemy(e, false, 0);
        }
        this.bouncePlayer();
        this.sfx("stomp");
        this.fx({ kind: "stomp", x: e.x, y: e.y + e.h, n: p.chain });
      } else {
        this.hurtPlayer();
      }
    }
  }

  private bouncePlayer(): void {
    const p = this.player;
    p.vy = this.input.jump ? STOMP_BOUNCE_HELD : STOMP_BOUNCE;
    p.onGround = false;
    p.jumping = true;
    p.cutDone = true;
  }

  private hurtPlayer(): void {
    const p = this.player;
    if (p.invuln > 0 || p.star > 0 || this.status !== "playing") return;
    if (p.big) {
      p.big = false;
      p.w = SMALL_W;
      p.h = SMALL_H;
      p.invuln = INVULN_TIME;
      p.growPulse = 1;
      this.sfx("hurt");
      this.fx({ kind: "hurt", x: p.x, y: p.y + p.h });
    } else {
      this.killPlayer();
    }
  }

  private killPlayer(): void {
    if (this.status !== "playing") return;
    const p = this.player;
    this.status = "dying";
    this.statusTimer = 1.5;
    this.lives = Math.max(0, this.lives - 1);
    p.anim = "dead";
    p.vy = 11.5;
    p.vx = 0;
    p.star = 0;
    p.ride = -1;
    this.sfx("hurt");
    this.fx({ kind: "die", x: p.x, y: p.y + p.h });
  }

  private stepDying(): void {
    const p = this.player;
    this.statusTimer -= TICK;
    p.vy -= 42 * TICK;
    p.y += p.vy * TICK;
    if (this.statusTimer <= 0) {
      if (this.lives <= 0) {
        this.status = "gameover";
        this.sfx("gameover");
      } else {
        this.respawn();
      }
    }
  }

  private respawn(): void {
    const big = false;
    const p = this.makePlayer(this.checkpoint.x, this.checkpoint.y, big);
    p.invuln = 1.6;
    p.facing = 1;
    this.player = p;
    this.prevJump = true; // 防止重生瞬间的按键残留触发跳跃
    this.status = "playing";
    this.timeLeft = Math.max(this.timeLeft, 60);
  }

  // ------------------------------------------------------------------ hazards / checkpoints / flag

  private collideHazards(): void {
    const p = this.player;
    const px0 = p.x - p.w / 2;
    const px1 = p.x + p.w / 2;
    const py0 = p.y;
    const py1 = p.y + p.h;

    for (const s of this.level.spikes) {
      if (px1 > s.x - 0.42 && px0 < s.x + 0.42 && py1 > s.y && py0 < s.y + 0.42) {
        this.hurtPlayer();
      }
    }
    for (const sp of this.springs) {
      if (p.vy <= 0 && px1 > sp.x - 0.48 && px0 < sp.x + 0.48 && p.y <= sp.y + 0.22 && p.y >= sp.y - 0.6) {
        p.y = sp.y + 0.05;
        p.vy = SPRING_V;
        p.onGround = false;
        p.jumping = true;
        p.cutDone = true;
        sp.anim = 0.3;
        this.sfx("spring");
        this.fx({ kind: "spring", x: sp.x, y: sp.y, big: true });
      }
    }
    // 静态金币
    for (const c of this.coins) {
      if (c.taken) continue;
      if (px1 > c.x - 0.45 && px0 < c.x + 0.45 && py1 > c.y - 0.45 && py0 < c.y + 0.45) {
        c.taken = true;
        this.addCoin(c.x, c.y);
      }
    }
  }

  private updateCheckpoints(): void {
    const p = this.player;
    const cps = this.level.checkpoints;
    for (let i = 0; i < cps.length; i++) {
      const c = cps[i];
      if (this.cpFlags[i]) continue;
      if (p.x >= c.x && Math.abs(p.y - c.y) < 3.5) {
        this.cpFlags[i] = true;
        this.checkpoint = { x: c.x, y: c.y };
        this.sfx("checkpoint");
        this.fx({ kind: "checkpoint", x: c.x, y: c.y });
        this.fx({ kind: "text", x: c.x, y: c.y + 2.6, textKey: "fx.checkpoint", tone: "cyan" });
      }
    }
  }

  private checkFlag(): void {
    if (this.status !== "playing") return;
    const p = this.player;
    const f = this.level.flag;
    const POLE_H = 5.6;
    if (Math.abs(p.x - f.x) < 0.5 && p.y < f.y + POLE_H && p.y + p.h > f.y) {
      this.status = "clear";
      this.statusTimer = 1.6;
      this.clearDone = false;
      this.flagAnim = 0;
      const frac = clamp((p.y - f.y) / (POLE_H - 1), 0, 1);
      this.flagBonus = 1000 + Math.round(frac * 4) * 1000;
      this.timeBonus = Math.round(this.timeLeft) * 10;
      this.score += this.flagBonus + this.timeBonus;
      p.vx = 0;
      p.vy = 0;
      p.x = f.x - 0.38 * p.facing;
      p.anim = "clear";
      p.star = 0;
      this.sfx("flag");
      this.fx({ kind: "flag", x: f.x, y: f.y + POLE_H });
    }
  }

  private stepClear(): void {
    const p = this.player;
    const f = this.level.flag;
    this.flagAnim = Math.min(1, this.flagAnim + TICK * 2.4);
    // 沿旗杆滑下
    const targetY = f.y;
    if (p.y > targetY) p.y = Math.max(targetY, p.y - 3.6 * TICK);
    p.anim = p.y > targetY ? "clear" : "idle";
    p.facing = -1;
    if (this.statusTimer > 0) this.statusTimer -= TICK;
    if (this.statusTimer <= 0) this.clearDone = true;
  }

  // ------------------------------------------------------------------ misc

  drainSfx(): SfxName[] {
    return this.sfxQueue.splice(0, this.sfxQueue.length);
  }

  drainFx(): FxEvent[] {
    return this.fxQueue.splice(0, this.fxQueue.length);
  }

  /** 调试 / QA：传送到 (x, y) 并恢复为可操作状态（仅 ?debug=1 的探针使用） */
  debugTeleport(x: number, y: number): void {
    this.status = "playing";
    this.statusTimer = 0;
    this.clearDone = false;
    this.lives = Math.max(this.lives, 3);
    const big = this.player.big;
    this.player = this.makePlayer(x, y, big);
    this.player.invuln = 0.8;
    this.prevJump = true;
  }

  /** 摄像机关注点（玩家中心略偏上） */
  get focusY(): number {
    return this.player.y + Math.max(1.6, this.player.h * 0.5 + 1.2);
  }
}
