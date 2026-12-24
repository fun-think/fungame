import { CFG } from "./constants";
import { mulberry32, type Rng } from "./rng";
import {
  clamp,
  crossed,
  effectiveRadius,
  hitsPipe,
  makePipe,
  medalFor,
  onGround,
  speedFor,
  stepBird,
  type Medal,
  type Phase,
  type PipeState,
} from "./logic";

export interface WorldEvents {
  /** 待机 → 游戏的转换（只触发一次，UI 据此切到计分状态） */
  onStart(): void;
  /** 拍翅（含开局的第一下） */
  onFlap(): void;
  /** 越过一根水管，total 为当前总分 */
  onScore(total: number): void;
  /** 撞击瞬间 */
  onHit(): void;
  /** 尸体落地、结算面板可显示 */
  onSettle(): void;
}

/**
 * 游戏世界的唯一真源（single source of truth）。
 *
 * 完全确定性：给定 seed + 相同的 dt 与输入序列，结果可复现，
 * 因此可以不依赖 three / DOM 直接单元测试。
 * 渲染层每帧调用 update(dt)，然后把这里的数值抄写进 mesh 的 transform。
 */
export class World {
  phase: Phase = "ready";
  /** 小鸟球心高度 */
  birdY: number = CFG.readyY;
  /** 竖直速度 */
  vy: number = 0;
  /** 机头俯仰角（弧度，抬头为正），由 vy 平滑驱动 */
  pitch: number = 0;
  score: number = 0;
  /** 当前世界滚动速度 */
  speed: number = CFG.speed0;
  /** 世界累计滚动距离，用于地面 / 云的视差贴图偏移 */
  scroll: number = 0;
  /** 运行时间（秒） */
  time: number = 0;
  /** 镜头震动强度 0..1 */
  shake: number = 0;
  /** 拍翅脉冲 0..1，驱动翅膀动画 */
  flapPulse: number = 0;
  /** 死亡后尸体是否已落地 */
  settled = false;
  /** 水管池，长度恒为 CFG.pipeCount，回收复用 */
  readonly pipes: PipeState[] = [];

  private readonly rng: Rng;
  private readonly events: WorldEvents;

  constructor(events: WorldEvents, seed = 0x9e3779b9) {
    this.events = events;
    this.rng = mulberry32(seed);
    this.reset();
  }

  /** 回到待机状态并重新铺开水管。 */
  reset(): void {
    this.phase = "ready";
    this.birdY = CFG.readyY;
    this.vy = 0;
    this.pitch = 0;
    this.score = 0;
    this.speed = CFG.speed0;
    this.scroll = 0;
    this.time = 0;
    this.shake = 0;
    this.flapPulse = 0;
    this.settled = false;

    this.pipes.length = 0;
    let prev: number | undefined;
    for (let i = 0; i < CFG.pipeCount; i++) {
      const p = makePipe(CFG.firstPipeX + i * CFG.spacing, 0, this.rng, prev);
      this.pipes.push(p);
      prev = p.gapY;
    }
  }

  /** 统一的「玩家点了一下」入口：待机=开局，游戏中=拍翅。 */
  input(): void {
    if (this.phase === "ready") {
      this.phase = "playing";
      this.vy = CFG.flapV;
      this.flapPulse = 1;
      this.events.onStart();
      this.events.onFlap();
      return;
    }
    if (this.phase === "playing") this.flap();
  }

  flap(): void {
    if (this.phase !== "playing") return;
    this.vy = CFG.flapV;
    this.flapPulse = 1;
    this.events.onFlap();
  }

  /** 当前生效的判定半径。 */
  get hitRadius(): number {
    return effectiveRadius();
  }

  medal(): Medal {
    return medalFor(this.score);
  }

  /** 推进一步；dt 被钳制到 1/30 以内，避免切后台回来后的「时间炸弹」。 */
  update(dtRaw: number): void {
    const dt = Math.min(dtRaw, 1 / 30);
    this.time += dt;
    this.shake = Math.max(0, this.shake - dt * 1.5);
    this.flapPulse = Math.max(0, this.flapPulse - dt * 4.2);

    switch (this.phase) {
      case "ready":
        // 待机：缓慢滚动背景，小鸟上下悬浮
        this.speed = CFG.speed0 * 0.35;
        this.scroll += this.speed * dt;
        this.birdY = CFG.readyY + Math.sin(this.time * 2.1) * 0.3;
        this.vy = 0;
        this.pitch = Math.sin(this.time * 2.1 + 1.2) * 0.05;
        this.movePipes(dt);
        break;

      case "playing":
        this.stepPlaying(dt);
        break;

      case "dead":
        this.stepDead(dt);
        break;
    }
  }

  private stepPlaying(dt: number): void {
    this.speed = speedFor(this.score);
    this.scroll += this.speed * dt;

    const [y, vy] = stepBird(this.birdY, this.vy, dt);
    this.birdY = y;
    this.vy = vy;
    if (this.birdY > CFG.ceilingY) {
      this.birdY = CFG.ceilingY;
      if (this.vy > 0) this.vy = 0;
    }

    // 俯仰：抬头快、低头慢，接近原版手感
    const target = clamp(this.vy * 0.075, -1.05, 0.5);
    const rate = target > this.pitch ? 16 : 6.5;
    this.pitch += (target - this.pitch) * Math.min(1, rate * dt);

    // 移动 + 回收统一在这里做：否则游戏阶段只移动不回收，
    // 初始铺的那几根水管跑完之后天空就再也没有障碍物了。
    this.movePipes(dt);

    const r = this.hitRadius;
    const dx = this.speed * dt;
    for (const p of this.pipes) {
      // 回收过的水管 x 会跳回右侧远处，crossed() 天然不会误判
      if (!p.scored && crossed(CFG.birdX, p.x + dx, p.x)) {
        p.scored = true;
        this.score += 1;
        this.events.onScore(this.score);
      }
      if (hitsPipe(CFG.birdX, this.birdY, r, p)) {
        this.die();
        break;
      }
    }

    if (this.phase === "playing" && onGround(this.birdY, r)) {
      this.birdY = CFG.groundY + r;
      this.vy = 0;
      this.die();
      this.settled = true;
      this.pitch = -1.35;
      this.events.onSettle();
    }
  }

  private stepDead(dt: number): void {
    this.speed = 0;
    if (this.settled) return;
    const [y, vy] = stepBird(this.birdY, this.vy, dt, CFG.gravity * 1.15);
    this.birdY = y;
    this.vy = vy;
    this.pitch -= dt * 5.2;
    const rest = CFG.groundY + CFG.birdR * 0.75;
    if (this.birdY <= rest) {
      this.birdY = rest;
      this.vy = 0;
      this.settled = true;
      this.pitch = -1.35;
      this.events.onSettle();
    }
  }

  /**
   * 移动全部水管，并把跑到视野左侧的水管重新投放到最右侧。
   * 池大小恒定，间距由「当前最右水管」推算，因此速度变化时不会堆叠。
   */
  private movePipes(dt: number): void {
    const dx = this.speed * dt;
    for (const p of this.pipes) p.x -= dx;

    for (const p of this.pipes) {
      if (p.x >= CFG.despawnX) continue;
      // 以「当前最右的水管」为基准续排：位置保持等距，间隙高度也按它做限幅，
      // 这样新水管理论上总能飞到。本帧内刚被复用的水管会被自动选为基准。
      let leader: PipeState | null = null;
      for (const q of this.pipes) {
        if (q !== p && (!leader || q.x > leader.x)) leader = q;
      }
      const fresh = makePipe(
        Math.max(CFG.spawnX, (leader ? leader.x : CFG.spawnX - CFG.spacing) + CFG.spacing),
        this.score,
        this.rng,
        leader ? leader.gapY : undefined,
      );
      p.x = fresh.x;
      p.gapY = fresh.gapY;
      p.gapH = fresh.gapH;
      p.scored = false;
    }
  }

  private die(): void {
    if (this.phase !== "playing") return;
    this.phase = "dead";
    this.shake = 1;
    this.events.onHit();
  }
}
