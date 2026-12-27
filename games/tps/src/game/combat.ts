import * as THREE from "three";
import { PLAYER_START } from "./arenaData";

export type EnemyType = "grunt" | "gunner" | "archer" | "mage";

export interface EnemyRuntime {
  id: number;
  type: EnemyType;
  alive: boolean;
  group: THREE.Group | null;
  takeDamage: (damage: number, point: THREE.Vector3, headshot: boolean) => void;
}

export const combat = {
  arena: null as THREE.Object3D | null,
  enemies: new Map<number, EnemyRuntime>(),
  playerPos: new THREE.Vector3(PLAYER_START.x, 0, PLAYER_START.z),
  playerChest: new THREE.Vector3(PLAYER_START.x, 1.35, PLAYER_START.z),
  playerSpeed: 0,
  shake: 0,
  blocking: false,
  blockHitId: 0,
};

export function resetCombat() {
  // combat.arena 由 Arena 组件挂载 / 卸载时维护，Arena 在多次开局之间保持挂载，这里不要清空
  combat.enemies.clear();
  combat.playerPos.set(PLAYER_START.x, 0, PLAYER_START.z);
  combat.playerChest.set(PLAYER_START.x, 1.35, PLAYER_START.z);
  combat.playerSpeed = 0;
  combat.shake = 0;
  combat.blocking = false;
  combat.blockHitId = 0;
}
