import type { Vector3 } from "three";
import type { EnemyKind } from "../types";

export type EnemyCategory = "wave" | "boss";

export interface EnemySpawnRequest {
  kind: EnemyKind;
  category: EnemyCategory;
  x: number;
  z: number;
  healthMultiplier: number;
  damageMultiplier: number;
}

export interface EnemyDeathInfo {
  id: number;
  kind: EnemyKind;
  category: EnemyCategory;
  headshot: boolean;
  position: Vector3;
}

export interface EnemyManagerHandle {
  spawn(request: EnemySpawnRequest): boolean;
  clearAll(category?: EnemyCategory): void;
  getAliveCount(category?: EnemyCategory): number;
}
