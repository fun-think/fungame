/** 特效：曳光弹、枪口火光、粒子（火花 / 尘土 / 水花 / 烟雾）、爆炸、火焰网格、焦土与手雷预警。 */
import { useFrame, useThree } from "@react-three/fiber";
import { useMemo } from "react";
import * as THREE from "three";
import { WEAPONS } from "../game/config";
import { getEngine, fxQueue } from "../game/session";
import { terrainHeight } from "../game/terrain";
import type { Engine } from "../game/engine";
import { ENV } from "./env";
import { LOW_QUALITY } from "./layout";
import { makeSpriteTexture } from "./textures";

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const Z_AXIS = new THREE.Vector3(0, 0, 1);
const UP = new THREE.Vector3(0, 1, 0);
const _dir = new THREE.Vector3();

class Particles {
  points: THREE.Points;
  private pos: Float32Array;
  private col: Float32Array;
  private vel: Float32Array;
  private life: Float32Array;
  private maxLife: Float32Array;
  private grav: Float32Array;
  private cursor = 0;
  readonly count: number;

  constructor(count: number, texture: THREE.Texture, size: number, blending: THREE.Blending, opacity: number) {
    this.count = count;
    this.pos = new Float32Array(count * 3).fill(-999);
    this.col = new Float32Array(count * 3);
    this.vel = new Float32Array(count * 3);
    this.life = new Float32Array(count);
    this.maxLife = new Float32Array(count).fill(1);
    this.grav = new Float32Array(count);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(this.col, 3));
    const mat = new THREE.PointsMaterial({
      size,
      map: texture,
      transparent: true,
      depthWrite: false,
      vertexColors: true,
      blending,
      opacity,
      sizeAttenuation: true,
      toneMapped: false,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
  }

  spawn(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, r: number, g: number, b: number, gravity = 9): void {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.count;
    this.pos[i * 3] = x;
    this.pos[i * 3 + 1] = y;
    this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx;
    this.vel[i * 3 + 1] = vy;
    this.vel[i * 3 + 2] = vz;
    this.life[i] = life;
    this.maxLife[i] = life;
    this.grav[i] = gravity;
    this.col[i * 3] = r;
    this.col[i * 3 + 1] = g;
    this.col[i * 3 + 2] = b;
  }

  update(dt: number): void {
    let any = false;
    for (let i = 0; i < this.count; i++) {
      if (this.life[i] <= 0) continue;
      any = true;
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.pos[i * 3 + 1] = -999;
        continue;
      }
      this.vel[i * 3 + 1] -= this.grav[i] * dt;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
    }
    if (any) {
      const g = this.points.geometry;
      (g.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (g.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    }
  }
}

interface TracerItem {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  t: number;
  dur: number;
}
interface FlashItem {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  t: number;
  dur: number;
}
interface BoomItem {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  ring: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  t: number;
  dur: number;
  radius: number;
}

export function Effects() {
  const camera = useThree((s) => s.camera);
  const res = useMemo(() => {
    const glow = makeSpriteTexture("glow");
    const spark = makeSpriteTexture("spark");
    const smoke = makeSpriteTexture("smoke");
    const flame = makeSpriteTexture("flame");
    const ring = makeSpriteTexture("ring");

    // 粒子
    const sparks = new Particles(LOW_QUALITY ? 160 : 300, spark, 0.2, THREE.AdditiveBlending, 1);
    const dusts = new Particles(LOW_QUALITY ? 110 : 200, smoke, 0.62, THREE.NormalBlending, 0.5);

    // 曳光弹
    const tracerGeo = new THREE.CylinderGeometry(1, 1, 1, 5, 1, true);
    tracerGeo.translate(0, 0.5, 0);
    const tracers: TracerItem[] = [];
    for (let i = 0; i < 32; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
      const mesh = new THREE.Mesh(tracerGeo, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      mesh.renderOrder = 8;
      tracers.push({ mesh, mat, t: 0, dur: 0.07 });
    }

    // 枪口火光
    const flashGeo = new THREE.PlaneGeometry(1, 1);
    const flashes: FlashItem[] = [];
    for (let i = 0; i < 10; i++) {
      const mat = new THREE.MeshBasicMaterial({ map: glow, color: 0xffd98a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
      const mesh = new THREE.Mesh(flashGeo, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      mesh.renderOrder = 9;
      flashes.push({ mesh, mat, t: 0, dur: 0.055 });
    }

    // 爆炸球 + 冲击环
    const booms: BoomItem[] = [];
    for (let i = 0; i < 4; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffb04a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
      const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      mesh.renderOrder = 7;
      const ringMat = new THREE.MeshBasicMaterial({ map: ring, color: 0xffe0a0, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false });
      const ringMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), ringMat);
      ringMesh.rotation.x = -Math.PI / 2;
      ringMesh.visible = false;
      ringMesh.frustumCulled = false;
      ringMesh.renderOrder = 7;
      booms.push({ mesh, mat, ring: ringMesh, ringMat, t: 0, dur: 0.42, radius: 1 });
    }

    // 灯光池
    const lights: THREE.PointLight[] = [];
    for (let i = 0; i < 2; i++) {
      const l = new THREE.PointLight(0xff9a4a, 0, 34, 2);
      l.position.set(0, 5, 0);
      lights.push(l);
    }
    const lightT = [0, 0];

    // 火焰实例（燃烧格）
    const flameCap = LOW_QUALITY ? 220 : 460;
    const flameGeo = new THREE.PlaneGeometry(1.15, 1.55);
    const flameMat = new THREE.MeshBasicMaterial({ map: flame, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide });
    const flames = new THREE.InstancedMesh(flameGeo, flameMat, flameCap);
    flames.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    flames.frustumCulled = false;
    flames.renderOrder = 6;
    const fcol = new THREE.Color();
    for (let i = 0; i < flameCap; i++) {
      fcol.setHSL(0.06 + (i % 5) * 0.014, 1, 0.55);
      flames.setColorAt(i, fcol);
      flames.setMatrixAt(i, _m.makeScale(0, 0, 0));
    }
    if (flames.instanceColor) flames.instanceColor.needsUpdate = true;

    // 焦土
    const charCap = 1100;
    const charGeo = new THREE.CircleGeometry(1.25, 8);
    charGeo.rotateX(-Math.PI / 2);
    const charMat = new THREE.MeshStandardMaterial({ color: 0x1d1915, roughness: 1, metalness: 0 });
    const chars = new THREE.InstancedMesh(charGeo, charMat, charCap);
    chars.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    chars.frustumCulled = false;
    chars.receiveShadow = false;
    chars.count = 0;

    // 燃烧瓶投掷物
    const molotovs: THREE.Mesh[] = [];
    for (let i = 0; i < 4; i++) {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.24, 6), new THREE.MeshBasicMaterial({ color: 0xffb347, toneMapped: false }));
      mesh.visible = false;
      molotovs.push(mesh);
    }
    // 手雷预警圈
    const warns: THREE.Mesh[] = [];
    for (let i = 0; i < 4; i++) {
      const mat = new THREE.MeshBasicMaterial({ map: ring, color: 0xff4a35, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      mesh.frustumCulled = false;
      warns.push(mesh);
    }

    return {
      textures: { glow, spark, smoke, flame, ring },
      sparks,
      dusts,
      tracers,
      flashes,
      booms,
      lights,
      lightT,
      flames,
      flameCap,
      chars,
      charCap,
      molotovs,
      warns,
    };
  }, []);

  const state = useMemo(
    () => ({
      tIdx: 0,
      fIdx: 0,
      bIdx: 0,
      lIdx: 0,
      flamesCells: [] as { x: number; z: number; y: number; life: number }[],
      charCount: 0,
      lastEngine: null as Engine | null,
      fireSpawnAcc: 0,
    }),
    [],
  );

  useFrame((_, rawDelta) => {
    const dt = Math.min(0.05, rawDelta);
    const t = ENV.uTime.value;
    const cam = camera;
    const e = getEngine();
    const { sparks, dusts, tracers, flashes, booms, lights, lightT, flames, flameCap, chars, charCap, molotovs, warns } = res;

    // ---------- 消费事件队列 ----------
    const events = fxQueue.splice(0, fxQueue.length);
    for (const ev of events) {
      switch (ev.type) {
        case "shot": {
          const tr = tracers[state.tIdx];
          state.tIdx = (state.tIdx + 1) % tracers.length;
          _dir.set(ev.hx - ev.ox, ev.hy - ev.oy, ev.hz - ev.oz);
          const len = _dir.length();
          if (len > 0.05) {
            _dir.divideScalar(len);
            tr.mesh.position.set(ev.ox, ev.oy, ev.oz);
            tr.mesh.quaternion.setFromUnitVectors(UP, _dir);
            tr.mesh.scale.set(0.014, len, 0.014);
            tr.mat.color.set(WEAPONS[ev.weapon].tracer);
            tr.mat.opacity = 0.9;
            tr.mesh.visible = true;
            tr.t = tr.dur;
          }
          const fl = flashes[state.fIdx];
          state.fIdx = (state.fIdx + 1) % flashes.length;
          fl.mesh.position.set(ev.ox, ev.oy, ev.oz);
          fl.mesh.quaternion.copy(cam.quaternion);
          fl.mesh.scale.setScalar(0.42 + Math.random() * 0.18);
          fl.mat.opacity = 1;
          fl.mesh.visible = true;
          fl.t = fl.dur;
          break;
        }
        case "enemyShot": {
          const tr = tracers[state.tIdx];
          state.tIdx = (state.tIdx + 1) % tracers.length;
          _dir.set(ev.tx - ev.ex, ev.ty - ev.ey, ev.tz - ev.ez);
          const len = _dir.length();
          if (len > 0.05) {
            _dir.divideScalar(len);
            tr.mesh.position.set(ev.ex, ev.ey, ev.ez);
            tr.mesh.quaternion.setFromUnitVectors(UP, _dir);
            tr.mesh.scale.set(ev.sniper ? 0.024 : 0.011, len, ev.sniper ? 0.024 : 0.011);
            tr.mat.color.set(ev.sniper ? 0xffd0a0 : 0xff7a45);
            tr.mat.opacity = 0.85;
            tr.mesh.visible = true;
            tr.t = tr.dur + 0.04;
          }
          const fl = flashes[state.fIdx];
          state.fIdx = (state.fIdx + 1) % flashes.length;
          fl.mesh.position.set(ev.ex, ev.ey, ev.ez);
          fl.mesh.quaternion.copy(cam.quaternion);
          fl.mesh.scale.setScalar(ev.sniper ? 0.7 : 0.36);
          fl.mat.color.set(0xff8a50);
          fl.mat.opacity = 0.9;
          fl.mesh.visible = true;
          fl.t = fl.dur;
          break;
        }
        case "impact": {
          if (ev.kind === "dust") {
            for (let i = 0; i < 5; i++) {
              dusts.spawn(ev.x, ev.y + 0.05, ev.z, (Math.random() - 0.5) * 1.8, 0.5 + Math.random() * 1.4, (Math.random() - 0.5) * 1.8, 0.4 + Math.random() * 0.3, 0.72, 0.64, 0.5, 1.5);
            }
          } else if (ev.kind === "water") {
            for (let i = 0; i < 8; i++) {
              dusts.spawn(ev.x, ev.y + 0.05, ev.z, (Math.random() - 0.5) * 2.4, 1.6 + Math.random() * 2.4, (Math.random() - 0.5) * 2.4, 0.45 + Math.random() * 0.25, 0.86, 0.95, 1.0, 9);
            }
          } else if (ev.kind === "wood") {
            for (let i = 0; i < 6; i++) {
              sparks.spawn(ev.x, ev.y, ev.z, (Math.random() - 0.5) * 3, 0.6 + Math.random() * 2, (Math.random() - 0.5) * 3, 0.28 + Math.random() * 0.2, 0.62, 0.42, 0.22, 9);
            }
            dusts.spawn(ev.x, ev.y, ev.z, 0, 0.5, 0, 0.35, 0.6, 0.48, 0.34, 1);
          } else if (ev.kind === "metal") {
            for (let i = 0; i < 9; i++) {
              sparks.spawn(ev.x, ev.y, ev.z, (Math.random() - 0.5) * 5, 0.5 + Math.random() * 3, (Math.random() - 0.5) * 5, 0.22 + Math.random() * 0.22, 1.0, 0.82, 0.38, 11);
            }
          } else {
            for (let i = 0; i < 7; i++) {
              sparks.spawn(ev.x, ev.y, ev.z, (Math.random() - 0.5) * 4, 0.4 + Math.random() * 2.6, (Math.random() - 0.5) * 4, 0.2 + Math.random() * 0.2, 1.0, 0.6, 0.32, 11);
            }
            dusts.spawn(ev.x, ev.y, ev.z, 0, 0.4, 0, 0.3, 0.55, 0.36, 0.3, 1);
          }
          break;
        }
        case "explosion": {
          const b = booms[state.bIdx];
          state.bIdx = (state.bIdx + 1) % booms.length;
          b.mesh.position.set(ev.x, ev.y + 0.4, ev.z);
          b.ring.position.set(ev.x, terrainHeight(ev.x, ev.z) + 0.12, ev.z);
          b.t = 0;
          b.dur = ev.fire ? 0.32 : 0.46;
          b.radius = ev.radius;
          b.mesh.visible = true;
          b.ring.visible = true;
          b.mat.color.set(ev.fire ? 0xff8a35 : 0xffb04a);
          for (let i = 0; i < 26; i++) {
            const a = Math.random() * Math.PI * 2;
            const sp = 4 + Math.random() * ev.radius * 1.4;
            sparks.spawn(ev.x, ev.y + 0.5, ev.z, Math.cos(a) * sp, 2 + Math.random() * 7, Math.sin(a) * sp, 0.4 + Math.random() * 0.45, 1.0, 0.62 + Math.random() * 0.25, 0.22, 8);
          }
          for (let i = 0; i < 14; i++) {
            const a = Math.random() * Math.PI * 2;
            const sp = 1.5 + Math.random() * 4;
            dusts.spawn(ev.x, ev.y + 0.6, ev.z, Math.cos(a) * sp, 1.5 + Math.random() * 3.5, Math.sin(a) * sp, 0.9 + Math.random() * 0.7, 0.36, 0.33, 0.3, -0.6);
          }
          // 灯光
          const li = state.lIdx;
          state.lIdx = (state.lIdx + 1) % lights.length;
          lights[li].position.set(ev.x, ev.y + 1.6, ev.z);
          lights[li].color.set(ev.fire ? 0xff8a3a : 0xffb04a);
          lights[li].intensity = 55;
          lightT[li] = 0.5;
          break;
        }
        case "fireIgnite": {
          for (let i = 0; i < 12; i++) {
            const a = Math.random() * Math.PI * 2;
            sparks.spawn(ev.x + Math.cos(a) * Math.random() * 1.5, terrainHeight(ev.x, ev.z) + 0.3, ev.z + Math.sin(a) * Math.random() * 1.5, Math.cos(a) * 1.4, 2 + Math.random() * 2.5, Math.sin(a) * 1.4, 0.5 + Math.random() * 0.4, 1.0, 0.55, 0.18, 2.5);
          }
          break;
        }
        case "pickup": {
          for (let i = 0; i < 14; i++) {
            const a = Math.random() * Math.PI * 2;
            sparks.spawn(ev.x, ev.y + 0.4, ev.z, Math.cos(a) * 1.6, 1.6 + Math.random() * 2.2, Math.sin(a) * 1.6, 0.5 + Math.random() * 0.3, 1.0, 0.85, 0.4, 2);
          }
          break;
        }
        case "heal": {
          for (let i = 0; i < 12; i++) {
            const a = Math.random() * Math.PI * 2;
            sparks.spawn(ev.x + Math.cos(a) * 0.4, ev.y - 0.5, ev.z + Math.sin(a) * 0.4, Math.cos(a) * 0.4, 1.4 + Math.random() * 1.4, Math.sin(a) * 0.4, 0.6 + Math.random() * 0.3, 0.5, 1.0, 0.62, -0.5);
          }
          break;
        }
        case "takedown": {
          for (let i = 0; i < 5; i++) dusts.spawn(ev.x, ev.y - 0.4, ev.z, (Math.random() - 0.5) * 1.2, 0.4 + Math.random(), (Math.random() - 0.5) * 1.2, 0.45, 0.6, 0.55, 0.45, 1);
          break;
        }
        case "enemyDied": {
          const big = ev.kind === "boss";
          const n = big ? 36 : 8;
          for (let i = 0; i < n; i++) {
            const a = Math.random() * Math.PI * 2;
            const sp = big ? 3 + Math.random() * 8 : 0.8 + Math.random() * 2;
            dusts.spawn(ev.x, ev.y + 1, ev.z, Math.cos(a) * sp, 1 + Math.random() * (big ? 5 : 1.5), Math.sin(a) * sp, 0.5 + Math.random() * (big ? 0.6 : 0.3), big ? 0.45 : 0.55, big ? 0.32 : 0.5, big ? 0.3 : 0.42, 1);
          }
          if (big) {
            sparks.points.geometry.attributes.position.needsUpdate = true;
            for (let i = 0; i < 30; i++) {
              const a = Math.random() * Math.PI * 2;
              sparks.spawn(ev.x, ev.y + 1.4, ev.z, Math.cos(a) * (4 + Math.random() * 6), 2 + Math.random() * 6, Math.sin(a) * (4 + Math.random() * 6), 0.6, 1.0, 0.7, 0.3, 7);
            }
          }
          break;
        }
        case "flagRaise":
        case "outpostLiberated": {
          for (let i = 0; i < 26; i++) {
            const a = Math.random() * Math.PI * 2;
            sparks.spawn(ev.x, ev.y + 5.2, ev.z, Math.cos(a) * (1 + Math.random() * 3), 1 + Math.random() * 4, Math.sin(a) * (1 + Math.random() * 3), 0.9 + Math.random() * 0.6, i % 2 ? 1.0 : 0.4, 0.82, i % 2 ? 0.4 : 1.0, 3.2);
          }
          break;
        }
        case "waveSpawn": {
          for (let i = 0; i < 6; i++) dusts.spawn(ev.x + (Math.random() - 0.5) * 3, ev.y + 0.3, ev.z + (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 1.2, 0.6 + Math.random(), (Math.random() - 0.5) * 1.2, 0.6, 0.66, 0.6, 0.5, 0.6);
          break;
        }
        default:
          break;
      }
    }

    // ---------- 更新曳光 / 闪光 / 爆炸 ----------
    for (const tr of tracers) {
      if (tr.t > 0) {
        tr.t -= dt;
        tr.mat.opacity = Math.max(0, tr.t / tr.dur) * 0.9;
        if (tr.t <= 0) tr.mesh.visible = false;
      }
    }
    for (const fl of flashes) {
      if (fl.t > 0) {
        fl.t -= dt;
        fl.mesh.quaternion.copy(cam.quaternion);
        fl.mat.opacity = Math.max(0, fl.t / fl.dur);
        if (fl.t <= 0) fl.mesh.visible = false;
      }
    }
    for (const b of booms) {
      if (!b.mesh.visible) continue;
      b.t += dt;
      const k = Math.min(1, b.t / b.dur);
      const e2 = 1 - (1 - k) * (1 - k);
      const s = b.radius * 0.35 + e2 * b.radius * 0.75;
      b.mesh.scale.setScalar(s);
      b.mat.opacity = (1 - k) * 0.85;
      b.ring.scale.setScalar(b.radius * (0.4 + e2 * 1.1));
      b.ringMat.opacity = (1 - k) * 0.9;
      if (k >= 1) {
        b.mesh.visible = false;
        b.ring.visible = false;
      }
    }
    for (let i = 0; i < lights.length; i++) {
      if (lightT[i] > 0) {
        lightT[i] -= dt;
        lights[i].intensity = Math.max(0, lightT[i] / 0.5) * 55;
      } else if (lights[i].intensity > 0) {
        lights[i].intensity = 0;
      }
    }
    sparks.update(dt);
    dusts.update(dt);

    // ---------- 火焰 / 焦土 / 投掷物 / 手雷预警 ----------
    if (e) {
      if (state.lastEngine !== e) {
        state.lastEngine = e;
        state.charCount = 0;
        chars.count = 0;
      }
      const cells = e.fire.burningCells(state.flamesCells);
      const n = Math.min(cells.length, flameCap);
      for (let i = 0; i < n; i++) {
        const c = cells[i];
        const h = ((i * 37 + Math.floor(t * 9) * 13) % 100) / 100;
        const flick = 0.75 + 0.35 * Math.sin(t * 11 + i * 1.7) + (1 - c.life) * 0.45;
        const sx = (1.0 + h * 0.5) * flick;
        const sy = (1.25 + (1 - h) * 0.9) * flick;
        _q.copy(cam.quaternion);
        _q2.setFromAxisAngle(Z_AXIS, h * 0.9 - 0.45);
        _q.multiply(_q2);
        _p.set(c.x, c.y + 0.72 + h * 0.35, c.z);
        _s.set(sx, sy, 1);
        _m.compose(_p, _q, _s);
        flames.setMatrixAt(i, _m);
      }
      for (let i = n; i < flameCap; i++) {
        _m.makeScale(0, 0, 0);
        flames.setMatrixAt(i, _m);
      }
      flames.instanceMatrix.needsUpdate = true;

      // 烟雾
      state.fireSpawnAcc += dt;
      if (cells.length > 0 && state.fireSpawnAcc > 0.09) {
        state.fireSpawnAcc = 0;
        const c = cells[Math.floor(Math.random() * Math.min(cells.length, 60))];
        dusts.spawn(c.x + (Math.random() - 0.5) * 1.2, c.y + 1.5, c.z + (Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 0.6 + 0.5, 1.2 + Math.random() * 1.2, (Math.random() - 0.5) * 0.6 + 0.3, 2.2 + Math.random() * 1.2, 0.3, 0.28, 0.26, -0.3);
      }
      // 火光
      if (cells.length > 0 && lightT[1] <= 0.05) {
        let best = cells[0];
        let bd = Infinity;
        for (let i = 0; i < cells.length; i += 3) {
          const d = (cells[i].x - cam.position.x) ** 2 + (cells[i].z - cam.position.z) ** 2;
          if (d < bd) {
            bd = d;
            best = cells[i];
          }
        }
        lights[1].position.set(best.x, best.y + 1.6, best.z);
        lights[1].color.set(0xff8a3a);
        lights[1].intensity = 7 + Math.sin(t * 13) * 2 + Math.min(12, cells.length * 0.15);
      }

      // 焦土
      const burned = e.fire.burnedIndices();
      if (burned.length !== state.charCount) {
        const from = Math.min(state.charCount, burned.length);
        const to = Math.min(burned.length, charCap);
        for (let k = from; k < to; k++) {
          const idx = burned[k];
          const c = e.fire.centerOf(idx);
          const hsh = (idx * 2654435761) >>> 0;
          const r1 = ((hsh & 0xff) / 255 - 0.5) * 0.7;
          const r2 = (((hsh >> 8) & 0xff) / 255 - 0.5) * 0.7;
          const s = 0.95 + (((hsh >> 16) & 0xff) / 255) * 0.45;
          _q.setFromAxisAngle(UP, (idx % 17) * 0.37);
          _p.set(c.x + r1, terrainHeight(c.x, c.z) + 0.08 + (idx % 5) * 0.012, c.z + r2);
          _s.set(s, 1, s);
          _m.compose(_p, _q, _s);
          chars.setMatrixAt(k, _m);
        }
        chars.count = to;
        chars.instanceMatrix.needsUpdate = true;
        state.charCount = burned.length;
      }

      // 燃烧瓶
      for (let i = 0; i < molotovs.length; i++) {
        const th = e.throwables[i];
        molotovs[i].visible = !!th;
        if (th) {
          molotovs[i].position.set(th.x, th.y, th.z);
          molotovs[i].rotation.set(t * 9, t * 5, 0);
        }
      }
      // 手雷预警
      for (let i = 0; i < warns.length; i++) {
        const g = e.grenades[i];
        warns[i].visible = !!g;
        if (g) {
          const k = 1 - g.t / g.total;
          warns[i].position.set(g.x, terrainHeight(g.x, g.z) + 0.14, g.z);
          const s = 2.2 + k * 3.0;
          warns[i].scale.set(s, s, s);
          (warns[i].material as THREE.MeshBasicMaterial).opacity = 0.5 + 0.5 * Math.abs(Math.sin(t * 12));
        }
      }
    } else {
      for (let i = 0; i < flameCap; i++) flames.setMatrixAt(i, _m.makeScale(0, 0, 0));
      flames.instanceMatrix.needsUpdate = true;
      for (const m of molotovs) m.visible = false;
      for (const w of warns) w.visible = false;
    }
  });

  return (
    <>
      <primitive object={res.sparks.points} />
      <primitive object={res.dusts.points} />
      {res.tracers.map((tr, i) => (
        <primitive key={"tr" + i} object={tr.mesh} />
      ))}
      {res.flashes.map((fl, i) => (
        <primitive key={"fl" + i} object={fl.mesh} />
      ))}
      {res.booms.map((b, i) => (
        <group key={"boom" + i}>
          <primitive object={b.mesh} />
          <primitive object={b.ring} />
        </group>
      ))}
      {res.lights.map((l, i) => (
        <primitive key={"li" + i} object={l} />
      ))}
      <primitive object={res.flames} />
      <primitive object={res.chars} />
      {res.molotovs.map((m, i) => (
        <primitive key={"mo" + i} object={m} />
      ))}
      {res.warns.map((w, i) => (
        <primitive key={"wa" + i} object={w} />
      ))}
    </>
  );
}
