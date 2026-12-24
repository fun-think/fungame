import {
  BASE_SPEED,
  DESPAWN_Z,
  GRAVITY,
  JUMP_SPEED,
  LANE_XS,
  MAX_SPEED,
  OBSTACLE_SPECS,
  PLAYER_HALF_D,
  PLAYER_HALF_W,
  PLAYER_HEIGHT,
  ROLL_HEIGHT,
  ROLL_TIME,
  ROW_GAP,
  SPAWN_Z,
  SPEED_ACCEL,
  START_SPAWN_Z,
  type ObstacleKind,
} from "./constants.ts";
import { makeRow } from "./spawner.ts";

export type GameStatus = "menu" | "playing" | "over";
export type Action = "left" | "right" | "jump" | "roll";

export interface ObstacleEntity {
  id: number;
  kind: ObstacleKind;
  lane: number;
  z: number;
}

export interface CoinEntity {
  id: number;
  lane: number;
  y: number;
  z: number;
}

export interface PlayerState {
  lane: number;
  x: number;
  y: number;
  vy: number;
  grounded: boolean;
  roll: number;
}

class RunnerEngine {
  status: GameStatus = "menu";
  time = 0;
  // 累计前进距离，用于场景滚动与跑步动画
  travel = 0;
  speed = BASE_SPEED;
  distance = 0;
  coins = 0;
  score = 0;
  player: PlayerState = { lane: 1, x: 0, y: 0, vy: 0, grounded: true, roll: 0 };
  obstacles: ObstacleEntity[] = [];
  coinEntities: CoinEntity[] = [];
  onHud?: (distance: number, coins: number, score: number) => void;
  onGameOver?: (score: number, coins: number, distance: number) => void;

  private nextId = 1;
  private nextSpawnZ = START_SPAWN_Z;
  private hudTimer = 0;

  reset() {
    this.status = "menu";
    this.time = 0;
    this.travel = 0;
    this.speed = BASE_SPEED;
    this.distance = 0;
    this.coins = 0;
    this.score = 0;
    this.player = { lane: 1, x: 0, y: 0, vy: 0, grounded: true, roll: 0 };
    this.obstacles = [];
    this.coinEntities = [];
    this.nextId = 1;
    this.nextSpawnZ = START_SPAWN_Z;
    this.hudTimer = 0;
    this.spawnAhead();
  }

  start() {
    this.reset();
    this.status = "playing";
    this.emitHud();
  }

  action(action: Action) {
    if (this.status !== "playing") return;
    const player = this.player;

    if (action === "left") {
      player.lane = Math.max(0, player.lane - 1);
      return;
    }
    if (action === "right") {
      player.lane = Math.min(LANE_XS.length - 1, player.lane + 1);
      return;
    }
    if (action === "jump") {
      if (!player.grounded) return;
      player.grounded = false;
      player.vy = JUMP_SPEED;
      player.roll = 0;
      return;
    }

    player.roll = ROLL_TIME;
    if (!player.grounded) {
      player.vy = Math.min(player.vy, -18);
    }
  }

  update(rawDelta: number) {
    if (this.status !== "playing") return;

    const delta = Math.min(rawDelta, 0.05);
    this.time += delta;
    this.speed = Math.min(MAX_SPEED, BASE_SPEED + this.time * SPEED_ACCEL);

    const travel = this.speed * delta;
    this.travel += travel;
    this.distance += travel;

    this.updatePlayer(delta);
    this.moveWorld(travel);
    this.spawnAhead();
    this.collectCoins();
    this.checkCrash();

    this.score = Math.floor(this.distance) + this.coins * 10;
    this.updateHud(delta);
  }

  private updatePlayer(delta: number) {
    const player = this.player;
    const targetX = LANE_XS[player.lane];
    player.x += (targetX - player.x) * Math.min(1, delta * 14);

    if (player.roll > 0) {
      player.roll = Math.max(0, player.roll - delta);
    }

    if (!player.grounded) {
      player.y += player.vy * delta;
      player.vy += GRAVITY * delta;
      if (player.y <= 0) {
        player.y = 0;
        player.vy = 0;
        player.grounded = true;
      }
    }
  }

  private moveWorld(travel: number) {
    // 生成线跟随世界一起前进，才能持续在前方补充关卡
    this.nextSpawnZ += travel;

    for (let i = this.obstacles.length - 1; i >= 0; i -= 1) {
      const obstacle = this.obstacles[i];
      obstacle.z += travel;
      if (obstacle.z > DESPAWN_Z) {
        this.obstacles.splice(i, 1);
      }
    }

    for (let i = this.coinEntities.length - 1; i >= 0; i -= 1) {
      const coin = this.coinEntities[i];
      coin.z += travel;
      if (coin.z > DESPAWN_Z) {
        this.coinEntities.splice(i, 1);
      }
    }
  }

  private spawnAhead() {
    const level = Math.min(1, this.distance / 900);
    while (this.nextSpawnZ > SPAWN_Z) {
      const row = makeRow(this.nextSpawnZ, Math.random, level);
      for (const obstacle of row.obstacles) {
        this.obstacles.push({
          id: this.nextId,
          kind: obstacle.kind,
          lane: obstacle.lane,
          z: row.z,
        });
        this.nextId += 1;
      }
      for (const coin of row.coins) {
        this.coinEntities.push({
          id: this.nextId,
          lane: coin.lane,
          y: coin.y,
          z: coin.z,
        });
        this.nextId += 1;
      }
      this.nextSpawnZ -= ROW_GAP + Math.random() * 5;
    }
  }

  private collectCoins() {
    const player = this.player;
    for (let i = this.coinEntities.length - 1; i >= 0; i -= 1) {
      const coin = this.coinEntities[i];
      if (Math.abs(coin.z) > 0.9) continue;
      if (Math.abs(player.x - LANE_XS[coin.lane]) > 1) continue;
      if (Math.abs(player.y + 0.9 - coin.y) > 1.15) continue;
      this.coins += 1;
      this.coinEntities.splice(i, 1);
    }
  }

  private checkCrash() {
    const player = this.player;
    const bottom = player.y;
    const top = player.y + (player.roll > 0 ? ROLL_HEIGHT : PLAYER_HEIGHT);

    for (const obstacle of this.obstacles) {
      const spec = OBSTACLE_SPECS[obstacle.kind];
      if (Math.abs(obstacle.z) > spec.d / 2 + PLAYER_HALF_D) continue;
      if (Math.abs(player.x - LANE_XS[obstacle.lane]) > spec.w / 2 + PLAYER_HALF_W) continue;
      if (bottom >= spec.y0 + spec.h) continue;
      if (top <= spec.y0) continue;

      this.status = "over";
      this.score = Math.floor(this.distance) + this.coins * 10;
      this.emitHud();
      this.onGameOver?.(this.score, this.coins, Math.floor(this.distance));
      return;
    }
  }

  private updateHud(delta: number) {
    this.hudTimer += delta;
    if (this.hudTimer < 0.1) return;
    this.hudTimer = 0;
    this.emitHud();
  }

  private emitHud() {
    this.onHud?.(Math.floor(this.distance), this.coins, this.score);
  }
}

export const engine = new RunnerEngine();
engine.reset();
