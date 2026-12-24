import * as THREE from "three";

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
  playerPos: new THREE.Vector3(0, 0, 10),
  playerChest: new THREE.Vector3(0, 1.35, 10),
  playerSpeed: 0,
  shake: 0,
  blocking: false,
  blockHitId: 0,
};

export function resetCombat() {
  combat.arena = null;
  combat.enemies.clear();
  combat.playerPos.set(0, 0, 10);
  combat.playerChest.set(0, 1.35, 10);
  combat.playerSpeed = 0;
  combat.shake = 0;
  combat.blocking = false;
  combat.blockHitId = 0;
}
