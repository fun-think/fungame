import * as THREE from "three";

export interface Bullet {
  pos: THREE.Vector3;
  dir: THREE.Vector3;
  speed: number;
  life: number;
  damage: number;
  mesh: THREE.Mesh | null;
}

const bullets: Bullet[] = [];

export function spawnBullet(from: THREE.Vector3, dir: THREE.Vector3, damage: number) {
  bullets.push({
    pos: from.clone(),
    dir: dir.clone().normalize(),
    speed: 120,
    life: 1.6,
    damage,
    mesh: null,
  });
}

export function getBullets() {
  return bullets;
}

export function removeBullet(index: number) {
  bullets.splice(index, 1);
}

export function clearBullets() {
  bullets.length = 0;
}
