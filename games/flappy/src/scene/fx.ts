import * as THREE from "three";

interface Particle {
  alive: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  ttl: number;
  s0: number;
  s1: number;
  rx: number;
  ry: number;
  rz: number;
  wx: number;
  wy: number;
  wz: number;
}

function makePool(n: number): Particle[] {
  return Array.from({ length: n }, () => ({
    alive: false,
    x: 0,
    y: -999,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    life: 0,
    ttl: 1,
    s0: 1,
    s1: 1,
    rx: 0,
    ry: 0,
    rz: 0,
    wx: 0,
    wy: 0,
    wz: 0,
  }));
}

function slot(list: Particle[]): Particle | null {
  let oldest: Particle | null = null;
  for (const p of list) {
    if (!p.alive) return p;
    if (!oldest || p.life < oldest.life) oldest = p;
  }
  return oldest;
}

const FEATHER_COLORS = ["#ffd23f", "#ffb703", "#ff8a1f", "#fff3c4", "#ffffff"];

/**
 * 两套对象池粒子：拍翅的气团 + 撞击时的羽毛。
 * 全部写进 InstancedMesh 的 instanceMatrix，用 scale -> 0 表示消失，
 * 因此不需要 transparent 排序，也不需要每帧分配。
 */
export class FxSystem {
  readonly puffCap = 48;
  readonly featherCap = 60;

  private readonly puffs = makePool(this.puffCap);
  private readonly feathers = makePool(this.featherCap);
  private readonly dummy = new THREE.Object3D();
  private puffMesh: THREE.InstancedMesh | null = null;
  private featherMesh: THREE.InstancedMesh | null = null;

  attachPuff(mesh: THREE.InstancedMesh | null): void {
    this.puffMesh = mesh;
    if (mesh) mesh.frustumCulled = false;
    this.syncPuffs();
  }

  attachFeather(mesh: THREE.InstancedMesh | null): void {
    this.featherMesh = mesh;
    if (mesh) {
      mesh.frustumCulled = false;
      const color = new THREE.Color();
      for (let i = 0; i < this.featherCap; i++) {
        color.set(FEATHER_COLORS[i % FEATHER_COLORS.length]);
        mesh.setColorAt(i, color);
      }
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    this.syncFeathers();
  }

  /** 拍翅：小鸟身后喷出一小团气雾 */
  onFlap(birdY: number, speed: number): void {
    for (let i = 0; i < 3; i++) {
      const p = slot(this.puffs);
      if (!p) return;
      p.alive = true;
      p.x = -0.55 + Math.random() * 0.2;
      p.y = birdY - 0.12 + Math.random() * 0.26;
      p.z = (Math.random() - 0.5) * 1.1;
      p.vx = -speed * 0.42 - 1.2 + Math.random() * 0.8;
      p.vy = 1.1 + Math.random() * 1.4;
      p.vz = (Math.random() - 0.5) * 1.2;
      p.ttl = p.life = 0.4 + Math.random() * 0.22;
      p.s0 = 0.45 + Math.random() * 0.3;
      p.s1 = p.s0 * 2.6;
    }
  }

  /** 撞击：羽毛四散 */
  onHit(birdY: number): void {
    for (let i = 0; i < 34; i++) {
      const p = slot(this.feathers);
      if (!p) return;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const sp = 3 + Math.random() * 6.5;
      p.alive = true;
      p.x = Math.random() * 0.4 - 0.2;
      p.y = birdY + Math.random() * 0.3;
      p.z = Math.cos(phi) * 0.4;
      p.vx = Math.cos(theta) * Math.sin(phi) * sp * 0.9;
      p.vy = Math.abs(Math.cos(phi)) * sp * 0.85 + 1.5;
      p.vz = Math.sin(theta) * Math.sin(phi) * sp;
      p.ttl = p.life = 0.85 + Math.random() * 0.6;
      p.s0 = 0.8 + Math.random() * 0.7;
      p.s1 = 0.12;
      p.rx = Math.random() * 6.28;
      p.ry = Math.random() * 6.28;
      p.rz = Math.random() * 6.28;
      p.wx = (Math.random() - 0.5) * 14;
      p.wy = (Math.random() - 0.5) * 14;
      p.wz = (Math.random() - 0.5) * 14;
    }
  }

  reset(): void {
    for (const p of this.puffs) p.alive = false;
    for (const p of this.feathers) p.alive = false;
    this.syncPuffs();
    this.syncFeathers();
  }

  update(dt: number): void {
    for (const p of this.puffs) {
      if (!p.alive) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.alive = false;
        continue;
      }
      p.vx *= 1 - Math.min(0.9, 1.9 * dt);
      p.vy += 2.4 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
    }

    for (const p of this.feathers) {
      if (!p.alive) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.alive = false;
        continue;
      }
      p.vy -= 15.5 * dt;
      p.vx *= 1 - Math.min(0.9, 1.25 * dt);
      p.vz *= 1 - Math.min(0.9, 1.25 * dt);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.04) {
        p.y = 0.04;
        p.vy *= -0.28;
        p.vx *= 0.6;
      }
      p.rx += p.wx * dt;
      p.ry += p.wy * dt;
      p.rz += p.wz * dt;
    }

    this.syncPuffs();
    this.syncFeathers();
  }

  private syncPuffs(): void {
    const mesh = this.puffMesh;
    if (!mesh) return;
    for (let i = 0; i < this.puffCap; i++) {
      const p = this.puffs[i];
      const t = p.alive ? 1 - p.life / p.ttl : 0;
      const s = p.alive ? p.s0 + (p.s1 - p.s0) * t : 0;
      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.rotation.set(p.rx, p.ry, p.rz);
      this.dummy.scale.setScalar(s);
      this.dummy.updateMatrix();
      mesh.setMatrixAt(i, this.dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  private syncFeathers(): void {
    const mesh = this.featherMesh;
    if (!mesh) return;
    for (let i = 0; i < this.featherCap; i++) {
      const p = this.feathers[i];
      const t = p.alive ? 1 - p.life / p.ttl : 0;
      const s = p.alive ? p.s0 + (p.s1 - p.s0) * t : 0;
      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.rotation.set(p.rx, p.ry, p.rz);
      this.dummy.scale.setScalar(s);
      this.dummy.updateMatrix();
      mesh.setMatrixAt(i, this.dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }
}
