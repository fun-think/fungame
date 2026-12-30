/** 浪花滑道 · SPLASH RUSH 3D 玩法引擎（纯 TypeScript，不依赖 React / three / DOM）。 */
import {
  COLLIDE_CLEARANCE,
  COMBO_MILESTONES,
  COMBO_WINDOW,
  DEATH_SLOWMO,
  DEATH_SLOWMO_SCALE,
  DESPAWN_Z,
  DUCK_POINTS,
  GRAVITY,
  HITSTOP_SCALE,
  HITSTOP_TIME,
  INITIAL_SPEED,
  INVULN_TIME,
  JUMP_BUFFER,
  JUMP_V,
  LANE_XS,
  LANES,
  MAX_HEARTS,
  MAX_SPEED,
  MIN_SPEED,
  OBSTACLE_SPECS,
  PLAYER_HALF_D,
  PLAYER_HALF_W,
  SLIDE_DRAG,
  SLIDE_GRAVITY,
  SPEED_TIERS,
  SPAWN_Z,
  STAR_POINTS,
  START_DISTANCE,
  comboMult,
  cruiseSpeedAt,
  tierForSpeed,
} from "./constants";
import { generateRow, mulberry32 } from "./spawner";
import { slopeSinAt } from "./track";
import type { Action, EngineSnapshot, GameEvent, GameStatus, HudSnapshot, ObstacleEntity, PickupEntity, PlayerState } from "./types";

/** 玩家收集判定用的身体中心高度（脚底 + 0.85 m） */
const BODY_CENTER_Y = 0.85;
const COLLECT_HALF_Z = 0.85;
const COLLECT_HALF_X = 0.85;
const COLLECT_HALF_Y = 1.08;
const LAND_HEAVY_IMPACT = 7.5;

function freshPlayer(): PlayerState {
  return { lane: 1, x: 0, y: 0, vy: 0, grounded: true, invuln: 0, lean: 0 };
}

function randomSeed(): number {
  return (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
}

export class SplashEngine {
  status: GameStatus = "menu";
  time = 0;
  travel = 0;
  speed = INITIAL_SPEED;
  distance = 0;
  score = 0;
  pickupScore = 0;
  starfish = 0;
  ducks = 0;
  combo = 0;
  comboTimer = 0;
  maxCombo = 0;
  hearts = MAX_HEARTS;
  speedTier = 0;
  /** 本局到达过的最高速度档（只增不减，结算称号用） */
  maxSpeedTier = 0;
  deathTime = 0;
  player: PlayerState = freshPlayer();
  obstacles: ObstacleEntity[] = [];
  pickups: PickupEntity[] = [];

  onHud?: (hud: HudSnapshot) => void;
  onGameOver?: (snap: EngineSnapshot) => void;

  private rng: () => number = mulberry32(1);
  private seed = 1;
  private nextRowAt = START_DISTANCE;
  private rowIndex = 0;
  private lastPattern: string | undefined;
  private nextId = 1;
  private jumpBuffer = 0;
  private hudTimer = 0;
  private listeners = new Set<(event: GameEvent) => void>();

  constructor(seed?: number) {
    this.reset(seed ?? 20261229);
  }

  subscribe(listener: (event: GameEvent) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(event: GameEvent): void {
    for (const listener of this.listeners) listener(event);
  }

  /** 重置到菜单待机（seed 默认固定，方便菜单画面稳定预览） */
  reset(seed = 20261229): void {
    this.seed = seed >>> 0;
    this.rng = mulberry32(this.seed);
    this.status = "menu";
    this.time = 0;
    this.travel = 0;
    this.speed = INITIAL_SPEED;
    this.distance = 0;
    this.score = 0;
    this.pickupScore = 0;
    this.starfish = 0;
    this.ducks = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.maxCombo = 0;
    this.hearts = MAX_HEARTS;
    this.speedTier = 0;
    this.maxSpeedTier = 0;
    this.deathTime = 0;
    this.player = freshPlayer();
    this.obstacles = [];
    this.pickups = [];
    this.nextId = 1;
    this.nextRowAt = START_DISTANCE;
    this.rowIndex = 0;
    this.lastPattern = undefined;
    this.jumpBuffer = 0;
    this.hudTimer = 0;
    this.spawnAhead();
    this.flushHud();
  }

  /** 开始新一局（不传 seed 时随机；单测 / 回放可传固定 seed） */
  start(seed?: number): void {
    this.reset(seed ?? randomSeed());
    this.status = "playing";
    this.emit({ type: "start" });
    this.flushHud();
  }

  toMenu(): void {
    this.reset(20261229);
  }

  /** 玩家输入：左右变道（越过边缘无效）或起跳（空中按下进入 0.14 s 落地缓冲）。 */
  action(action: Action): boolean {
    if (this.status !== "playing") return false;
    const player = this.player;
    if (action === "left" || action === "right") {
      const dir = action === "left" ? -1 : 1;
      const from = player.lane;
      const to = Math.max(0, Math.min(LANES - 1, from + dir));
      if (to === from) return false;
      player.lane = to;
      this.emit({ type: "lane", from, to, dir });
      return true;
    }
    if (action === "jump") {
      if (player.grounded) {
        this.doJump();
      } else {
        this.jumpBuffer = JUMP_BUFFER;
      }
      return true;
    }
    return false;
  }

  private doJump(): void {
    const player = this.player;
    player.grounded = false;
    player.vy = JUMP_V;
    this.jumpBuffer = 0;
    this.emit({ type: "jump", x: player.x });
  }

  update(rawDelta: number): void {
    if (this.status === "over") {
      this.updateDeath(rawDelta);
      return;
    }
    if (this.status !== "playing") return;

    const delta = Math.max(0, Math.min(rawDelta, 0.05));
    this.time += delta;
    // 重力滑行：沿弯道下坡的分力 − 水阻（缓坡上速度回落到 MIN_SPEED，陡坡上加速）
    const accel = SLIDE_GRAVITY * slopeSinAt(this.distance) - SLIDE_DRAG * (this.speed - MIN_SPEED);
    this.speed = Math.max(MIN_SPEED, Math.min(MAX_SPEED, this.speed + accel * delta));
    const travel = this.speed * delta;
    this.travel += travel;
    this.distance += travel;

    this.updatePlayer(delta);
    this.moveWorld(travel);
    this.spawnAhead();
    this.collectPickups(travel);
    if (this.status === "playing") this.checkCrash(travel);

    if (this.status === "playing") {
      this.refreshScore();
      // 速度档随重力滑行的瞬时速度带滞回升降；只有刷新最高档时才弹加速提示
      const tier = tierForSpeed(this.speed, this.speedTier);
      if (tier > this.speedTier) {
        this.speedTier = tier;
        if (tier > this.maxSpeedTier) {
          this.maxSpeedTier = tier;
          this.emit({ type: "speedup", tier, name: SPEED_TIERS[tier].name });
        }
      } else if (tier < this.speedTier) {
        this.speedTier = tier;
      }
      this.hudTimer += delta;
      if (this.hudTimer >= 0.06) this.flushHud();
    }
  }

  private updatePlayer(delta: number): void {
    const player = this.player;
    const targetX = LANE_XS[player.lane];
    const k = 1 - Math.exp(-17 * delta);
    player.x += (targetX - player.x) * k;
    if (Math.abs(targetX - player.x) < 0.002) player.x = targetX;
    player.lean = Math.max(-0.42, Math.min(0.42, (targetX - player.x) * 0.7));

    if (player.invuln > 0) player.invuln = Math.max(0, player.invuln - delta);
    if (this.jumpBuffer > 0) this.jumpBuffer = Math.max(0, this.jumpBuffer - delta);

    if (this.combo > 0) {
      this.comboTimer -= delta;
      if (this.comboTimer <= 0) {
        const lost = this.combo;
        this.combo = 0;
        this.comboTimer = 0;
        this.emit({ type: "combo-lost", combo: lost });
      }
    }

    if (player.grounded && this.jumpBuffer > 0) {
      this.doJump();
    }

    if (!player.grounded) {
      // 精确匀加速积分：y += v·dt − ½g·dt²，离散顶点与解析值一致
      const vy0 = player.vy;
      player.y += vy0 * delta - 0.5 * GRAVITY * delta * delta;
      player.vy = vy0 - GRAVITY * delta;
      if (player.y <= 0) {
        const impact = -player.vy;
        player.y = 0;
        player.vy = 0;
        player.grounded = true;
        this.emit({ type: "land", x: player.x, impact, heavy: impact >= LAND_HEAVY_IMPACT });
        // 空中提前按下的跳跃缓冲在落地瞬间兑现（连跳手感）
        if (this.jumpBuffer > 0) this.doJump();
      }
    }
  }

  private moveWorld(travel: number): void {
    for (const o of this.obstacles) o.z += travel;
    for (const p of this.pickups) p.z += travel;
    if (this.obstacles.length > 0 && this.obstacles[0].z > DESPAWN_Z) {
      this.obstacles = this.obstacles.filter((o) => o.z <= DESPAWN_Z);
    }
    if (this.pickups.length > 0 && this.pickups[0].z > DESPAWN_Z) {
      this.pickups = this.pickups.filter((p) => p.z <= DESPAWN_Z);
    }
  }

  private spawnAhead(): void {
    let guard = 0;
    while (this.nextRowAt - this.distance < SPAWN_Z && guard < 16) {
      guard += 1;
      const rowZ = -(this.nextRowAt - this.distance);
      const arrival = this.nextRowAt;
      const row = generateRow({
        rowIndex: this.rowIndex,
        arrivalDistance: arrival,
        // 行距按「到达该里程时的坡度终端速度」估算，让玩家在陡坡/缓坡上都能得到接近一致的反应时间
        speed: cruiseSpeedAt(arrival),
        rng: this.rng,
        prevPattern: this.lastPattern,
      });
      const seedBase = Math.floor(this.rng() * 0xffffff);
      for (const o of row.obstacles) {
        const obstacle: ObstacleEntity = {
          id: this.nextId++,
          kind: o.kind,
          lane: o.lane,
          x: LANE_XS[o.lane],
          z: rowZ,
          hit: false,
          seed: seedBase + o.lane * 17,
        };
        this.obstacles.push(obstacle);
      }
      for (const p of row.pickups) {
        const pickup: PickupEntity = {
          id: this.nextId++,
          kind: p.kind,
          lane: p.lane,
          x: LANE_XS[p.lane],
          y: p.y,
          z: rowZ + p.zOff,
          taken: false,
          seed: Math.floor(this.rng() * 0xffffff),
        };
        this.pickups.push(pickup);
      }
      this.rowIndex += 1;
      this.lastPattern = row.pattern;
      this.nextRowAt += row.gap;
    }
  }

  private collectPickups(travel: number): void {
    const player = this.player;
    const centerY = player.y + BODY_CENTER_Y;
    for (const pickup of this.pickups) {
      if (pickup.taken) continue;
      const zNow = pickup.z;
      const zBefore = zNow - travel;
      if (zNow < -COLLECT_HALF_Z || zBefore > COLLECT_HALF_Z) continue;
      if (Math.abs(pickup.x - player.x) > COLLECT_HALF_X) continue;
      if (Math.abs(pickup.y - centerY) > COLLECT_HALF_Y) continue;
      pickup.taken = true;
      if (pickup.kind === "starfish") {
        this.combo += 1;
        this.maxCombo = Math.max(this.maxCombo, this.combo);
        this.comboTimer = COMBO_WINDOW;
        this.starfish += 1;
        const mult = comboMult(this.combo);
        const points = Math.round(STAR_POINTS * mult);
        this.pickupScore += points;
        const milestone = COMBO_MILESTONES.includes(this.combo) ? this.combo : 0;
        this.refreshScore();
        this.emit({
          type: "collect",
          kind: "starfish",
          x: pickup.x,
          y: pickup.y,
          z: pickup.z,
          combo: this.combo,
          mult,
          points,
          healed: false,
          milestone,
        });
      } else {
        this.ducks += 1;
        const before = this.hearts;
        this.hearts = Math.min(MAX_HEARTS, this.hearts + 1);
        this.pickupScore += DUCK_POINTS;
        this.refreshScore();
        this.emit({
          type: "collect",
          kind: "duck",
          x: pickup.x,
          y: pickup.y,
          z: pickup.z,
          combo: this.combo,
          mult: 1,
          points: DUCK_POINTS,
          healed: this.hearts > before,
          milestone: 0,
        });
      }
      this.flushHud();
    }
  }

  private checkCrash(travel: number): void {
    if (this.player.invuln > 0 || this.status !== "playing") return;
    const player = this.player;
    for (const obstacle of this.obstacles) {
      if (obstacle.hit) continue;
      const spec = OBSTACLE_SPECS[obstacle.kind];
      const halfZ = PLAYER_HALF_D + spec.halfD;
      const zNow = obstacle.z;
      const zBefore = zNow - travel;
      if (zNow < -halfZ || zBefore > halfZ) continue;
      if (Math.abs(obstacle.x - player.x) >= PLAYER_HALF_W + spec.halfW) continue;
      if (player.y >= spec.height - COLLIDE_CLEARANCE) continue;
      this.applyHit(obstacle);
      if (this.status !== "playing") return;
    }
  }

  private applyHit(obstacle: ObstacleEntity): void {
    obstacle.hit = true;
    const player = this.player;
    this.hearts = Math.max(0, this.hearts - 1);
    const lostCombo = this.combo;
    this.combo = 0;
    this.comboTimer = 0;
    player.invuln = INVULN_TIME;
    this.jumpBuffer = 0;
    this.emit({
      type: "hit",
      kind: obstacle.kind,
      x: obstacle.x,
      y: player.y,
      z: obstacle.z,
      hearts: this.hearts,
      combo: lostCombo,
    });
    if (this.hearts <= 0) {
      this.status = "over";
      this.deathTime = 0;
      this.refreshScore();
      this.emit({
        type: "crash",
        kind: obstacle.kind,
        x: obstacle.x,
        y: player.y,
        z: obstacle.z,
      });
      this.flushHud();
      this.onGameOver?.(this.snapshot());
    } else {
      this.flushHud();
    }
  }

  /** 撞击后的表现时间：70ms 硬直 → 慢动作滑停（不再接受输入） */
  private updateDeath(rawDelta: number): void {
    const realDelta = Math.max(0, Math.min(rawDelta, 0.05));
    this.deathTime += realDelta;
    let scale: number;
    if (this.deathTime < HITSTOP_TIME) {
      scale = HITSTOP_SCALE;
    } else {
      const k = Math.max(0, 1 - (this.deathTime - HITSTOP_TIME) / DEATH_SLOWMO);
      scale = DEATH_SLOWMO_SCALE * k * k;
    }
    const travel = this.speed * realDelta * scale;
    this.travel += travel;
    this.moveWorld(travel);
  }

  private refreshScore(): void {
    this.score = Math.floor(this.distance) + this.pickupScore;
  }

  hudSnapshot(): HudSnapshot {
    return {
      score: this.score,
      distance: Math.floor(this.distance),
      starfish: this.starfish,
      ducks: this.ducks,
      hearts: this.hearts,
      combo: this.combo,
      mult: comboMult(this.combo),
      comboRatio: this.combo > 0 ? Math.max(0, Math.min(1, this.comboTimer / COMBO_WINDOW)) : 0,
      speedTier: this.speedTier,
      maxCombo: this.maxCombo,
      speed: this.speed,
    };
  }

  private flushHud(): void {
    this.hudTimer = 0;
    this.onHud?.(this.hudSnapshot());
  }

  snapshot(): EngineSnapshot {
    return {
      ...this.hudSnapshot(),
      status: this.status,
      time: this.time,
      travel: this.travel,
      pickupScore: this.pickupScore,
      comboLeft: this.comboTimer,
      invuln: this.player.invuln,
      player: { ...this.player },
      obstacles: this.obstacles.map((o) => ({ ...o })),
      pickups: this.pickups.map((p) => ({ ...p })),
      seed: this.seed,
      rowIndex: this.rowIndex,
      lastPattern: this.lastPattern,
      maxSpeedTier: this.maxSpeedTier,
    };
  }
}

/** 默认共享引擎单例（游戏运行用；单测可直接 new SplashEngine） */
export const engine = new SplashEngine();
