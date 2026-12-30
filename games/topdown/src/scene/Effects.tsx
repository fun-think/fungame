/** 3D 实时特效：火花 / 烟雾余烬 / 冲击波环 / 爆炸闪核 / 月牙斩痕 / 光柱 / 漂浮伤害数字。事件来自引擎 fxQueue。 */
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { FxEvent } from "../game/engine";
import { makeRng } from "../game/rng";
import { fxQueue, getEngine } from "../game/session";
import { makeCrescentGeometry, makeSoftCircleTexture, makeStarTexture } from "./geometry";

type RGB = [number, number, number];

const SPARK_N = 820;
const EMBER_N = 240;
const RING_N = 26;
const FLASH_N = 16;
const SLASH_N = 20;
const NUM_N = 26;
const PILLAR_N = 4;

const KIND_COLORS: RGB[] = [
  [0.78, 0.36, 1.0],
  [1.0, 0.5, 0.16],
  [0.56, 0.64, 1.0],
  [0.95, 0.42, 1.0],
  [1.0, 0.28, 0.62],
];
const C_GOLD: RGB = [1.0, 0.82, 0.3];
const C_WHITE: RGB = [1.0, 0.96, 0.86];
const C_CYAN: RGB = [0.35, 0.95, 1.0];
const C_LIME: RGB = [0.62, 1.0, 0.35];
const C_RED: RGB = [1.0, 0.25, 0.3];
const C_MAGENTA: RGB = [1.0, 0.3, 0.75];
const C_ORANGE: RGB = [1.0, 0.55, 0.2];
const C_VIOLET: RGB = [0.68, 0.4, 1.0];
const C_GREEN: RGB = [0.35, 1.0, 0.5];

function scaled(c: RGB, k: number): RGB {
  return [c[0] * k, c[1] * k, c[2] * k];
}

function mix(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

class ParticlePool {
  readonly px: Float32Array;
  readonly py: Float32Array;
  readonly pz: Float32Array;
  readonly vx: Float32Array;
  readonly vy: Float32Array;
  readonly vz: Float32Array;
  readonly life: Float32Array;
  readonly max: Float32Array;
  readonly grav: Float32Array;
  readonly drag: Float32Array;
  readonly cr: Float32Array;
  readonly cg: Float32Array;
  readonly cb: Float32Array;
  readonly geo: THREE.BufferGeometry;
  private cur = 0;

  constructor(readonly n: number) {
    this.px = new Float32Array(n);
    this.py = new Float32Array(n).fill(-100);
    this.pz = new Float32Array(n);
    this.vx = new Float32Array(n);
    this.vy = new Float32Array(n);
    this.vz = new Float32Array(n);
    this.life = new Float32Array(n);
    this.max = new Float32Array(n).fill(1);
    this.grav = new Float32Array(n);
    this.drag = new Float32Array(n);
    this.cr = new Float32Array(n);
    this.cg = new Float32Array(n);
    this.cb = new Float32Array(n);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < n; i++) pos.setY(i, -100);
    this.geo = g;
  }

  spawn(x: number, y: number, z: number, vx: number, vy: number, vz: number, col: RGB, life: number, grav: number, drag: number): void {
    const i = this.cur;
    this.cur = (this.cur + 1) % this.n;
    this.px[i] = x;
    this.py[i] = y;
    this.pz[i] = z;
    this.vx[i] = vx;
    this.vy[i] = vy;
    this.vz[i] = vz;
    this.cr[i] = col[0];
    this.cg[i] = col[1];
    this.cb[i] = col[2];
    this.life[i] = life;
    this.max[i] = life;
    this.grav[i] = grav;
    this.drag[i] = drag;
  }

  update(dt: number): void {
    const pos = this.geo.attributes.position as THREE.BufferAttribute;
    const col = this.geo.attributes.color as THREE.BufferAttribute;
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) {
        if (pos.getY(i) !== -100) {
          pos.setXYZ(i, 0, -100, 0);
          col.setXYZ(i, 0, 0, 0);
        }
        continue;
      }
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        pos.setXYZ(i, 0, -100, 0);
        col.setXYZ(i, 0, 0, 0);
        continue;
      }
      const d = Math.exp(-this.drag[i] * dt);
      this.vx[i] *= d;
      this.vz[i] *= d;
      this.vy[i] = this.vy[i] * d - this.grav[i] * dt;
      this.px[i] += this.vx[i] * dt;
      this.py[i] = Math.max(0.06, this.py[i] + this.vy[i] * dt);
      this.pz[i] += this.vz[i] * dt;
      const k = Math.pow(this.life[i] / this.max[i], 0.55);
      pos.setXYZ(i, this.px[i], this.py[i], this.pz[i]);
      col.setXYZ(i, this.cr[i] * k, this.cg[i] * k, this.cb[i] * k);
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
  }
}

interface RingSlot {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  active: boolean;
  delay: number;
  life: number;
  max: number;
  r0: number;
  r1: number;
  opacity: number;
  spin: number;
  y: number;
  color: RGB;
}

interface FlashSlot {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  active: boolean;
  life: number;
  max: number;
  r: number;
  color: RGB;
}

interface SlashSlot {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  active: boolean;
  life: number;
  max: number;
  scale: number;
  spin: number;
  color: RGB;
}

interface NumberSlot {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  active: boolean;
  life: number;
  max: number;
  vy: number;
  drift: number;
  w: number;
  h: number;
}

interface PillarSlot {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  active: boolean;
  life: number;
  max: number;
  r: number;
  h: number;
}

const numTexCache = new Map<string, THREE.CanvasTexture>();
function numberTexture(text: string, color: string, big: boolean): THREE.CanvasTexture {
  const key = `${text}|${color}|${big ? 1 : 0}`;
  const hit = numTexCache.get(key);
  if (hit) return hit;
  if (numTexCache.size > 360) {
    for (const t of numTexCache.values()) t.dispose();
    numTexCache.clear();
  }
  const c = document.createElement("canvas");
  c.width = 384;
  c.height = 160;
  const ctx = c.getContext("2d")!;
  let size = big ? 108 : 84;
  ctx.font = `900 ${size}px 'Arial Black', 'PingFang SC', 'Microsoft YaHei', system-ui, sans-serif`;
  while (ctx.measureText(text).width > 336 && size > 34) {
    size -= 6;
    ctx.font = `900 ${size}px 'Arial Black', 'PingFang SC', 'Microsoft YaHei', system-ui, sans-serif`;
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineWidth = 24;
  ctx.strokeStyle = "rgba(24,10,44,0.92)";
  ctx.strokeText(text, 192, 84);
  ctx.lineWidth = 7;
  ctx.strokeStyle = "rgba(255,255,255,0.35)";
  ctx.strokeText(text, 192, 84);
  ctx.fillStyle = color;
  ctx.fillText(text, 192, 84);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.needsUpdate = true;
  numTexCache.set(key, t);
  return t;
}

export function Effects() {
  const rng = useMemo(() => makeRng(20261230), []);
  const sparkTex = useMemo(() => makeStarTexture(), []);
  const softTex = useMemo(() => makeSoftCircleTexture(), []);
  const crescentGeo = useMemo(() => makeCrescentGeometry(), []);

  const sparks = useMemo(() => new ParticlePool(SPARK_N), []);
  const embers = useMemo(() => new ParticlePool(EMBER_N), []);

  const sparkMat = useMemo(
    () => new THREE.PointsMaterial({ size: 0.36, map: sparkTex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, toneMapped: false }),
    [sparkTex],
  );
  const emberMat = useMemo(
    () => new THREE.PointsMaterial({ size: 0.95, map: softTex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, toneMapped: false, opacity: 0.95 }),
    [softTex],
  );

  const ringGeo = useMemo(() => {
    const g = new THREE.RingGeometry(0.9, 1.0, 72);
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);
  const flashGeo = useMemo(() => new THREE.IcosahedronGeometry(1, 2), []);
  const pillarGeo = useMemo(() => {
    const g = new THREE.CylinderGeometry(1, 1, 1, 20, 1, true);
    g.translate(0, 0.5, 0);
    return g;
  }, []);

  const rings = useMemo<RingSlot[]>(
    () =>
      Array.from({ length: RING_N }, () => {
        const mat = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });
        const mesh = new THREE.Mesh(ringGeo, mat);
        mesh.visible = false;
        mesh.renderOrder = 6;
        mesh.frustumCulled = false;
        return { mesh, mat, active: false, delay: 0, life: 0, max: 1, r0: 0.5, r1: 2, opacity: 1, spin: 0, y: 0.08, color: [1, 1, 1] };
      }),
    [ringGeo],
  );
  const flashes = useMemo<FlashSlot[]>(
    () =>
      Array.from({ length: FLASH_N }, () => {
        const mat = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
        const mesh = new THREE.Mesh(flashGeo, mat);
        mesh.visible = false;
        mesh.renderOrder = 7;
        mesh.frustumCulled = false;
        return { mesh, mat, active: false, life: 0, max: 1, r: 1, color: [1, 1, 1] };
      }),
    [flashGeo],
  );
  const slashes = useMemo<SlashSlot[]>(
    () =>
      Array.from({ length: SLASH_N }, () => {
        const mat = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });
        const mesh = new THREE.Mesh(crescentGeo, mat);
        mesh.visible = false;
        mesh.renderOrder = 5;
        mesh.frustumCulled = false;
        return { mesh, mat, active: false, life: 0, max: 1, scale: 1, spin: 0, color: [1, 1, 1] };
      }),
    [crescentGeo],
  );
  const numbers = useMemo<NumberSlot[]>(
    () =>
      Array.from({ length: NUM_N }, () => {
        const mat = new THREE.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false, opacity: 0 });
        const sprite = new THREE.Sprite(mat);
        sprite.visible = false;
        sprite.renderOrder = 60;
        return { sprite, mat, active: false, life: 0, max: 1, vy: 1.6, drift: 0, w: 1, h: 0.5 };
      }),
    [],
  );
  const pillars = useMemo<PillarSlot[]>(
    () =>
      Array.from({ length: PILLAR_N }, () => {
        const mat = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });
        const mesh = new THREE.Mesh(pillarGeo, mat);
        mesh.visible = false;
        mesh.renderOrder = 4;
        mesh.frustumCulled = false;
        return { mesh, mat, active: false, life: 0, max: 1, r: 1, h: 10 };
      }),
    [pillarGeo],
  );

  // effect-local cursors
  const cur = useRef({ ring: 0, flash: 0, slash: 0, num: 0, pillar: 0 });

  useEffect(
    () => () => {
      sparkTex.dispose();
      softTex.dispose();
      crescentGeo.dispose();
      ringGeo.dispose();
      flashGeo.dispose();
      pillarGeo.dispose();
      sparkMat.dispose();
      emberMat.dispose();
      for (const s of rings) s.mat.dispose();
      for (const s of flashes) s.mat.dispose();
      for (const s of slashes) s.mat.dispose();
      for (const s of numbers) s.mat.dispose();
      for (const s of pillars) s.mat.dispose();
    },
    [sparkTex, softTex, crescentGeo, ringGeo, flashGeo, pillarGeo, sparkMat, emberMat, rings, flashes, slashes, numbers, pillars],
  );

  /* ---------------------------------------------------------- spawn helpers */

  const burstSparks = (x: number, y: number, z: number, n: number, col: RGB, speed: number, up = 0.55, grav = 7, spread = 1): void => {
    for (let i = 0; i < n; i++) {
      const a = rng() * Math.PI * 2;
      const sp = speed * (0.35 + rng() * 0.85);
      const v = 0.8 + rng() * 0.35;
      sparks.spawn(x, y, z, Math.cos(a) * sp * spread, sp * up * (0.5 + rng() * 0.9), Math.sin(a) * sp * spread, [col[0] * v, col[1] * v, col[2] * v], 0.34 + rng() * 0.34, grav, 1.8);
    }
    embers.spawn(x, y + 0.1, z, (rng() - 0.5) * 0.8, 0.5 + rng() * 0.7, (rng() - 0.5) * 0.8, scaled(col, 0.32), 0.55 + rng() * 0.35, -0.4, 2.2);
  };

  const spawnRing = (x: number, z: number, r0: number, r1: number, life: number, col: RGB, opacity = 1, delay = 0, y = 0.08, spin = 0): void => {
    const s = rings[cur.current.ring++ % RING_N];
    s.active = true;
    s.delay = delay;
    s.life = life;
    s.max = life;
    s.r0 = r0;
    s.r1 = r1;
    s.opacity = opacity;
    s.y = y;
    s.spin = spin;
    s.color = col;
    s.mesh.position.set(x, y, z);
    s.mesh.rotation.set(0, rng() * 6.28, 0);
  };

  const spawnFlash = (x: number, y: number, z: number, r: number, col: RGB, life: number): void => {
    const s = flashes[cur.current.flash++ % FLASH_N];
    s.active = true;
    s.life = life;
    s.max = life;
    s.r = r;
    s.color = col;
    s.mesh.position.set(x, y, z);
  };

  const spawnSlash = (x: number, z: number, radius: number, col: RGB, y = 0.72): void => {
    const s = slashes[cur.current.slash++ % SLASH_N];
    s.active = true;
    s.life = s.max = 0.2;
    s.scale = radius;
    s.spin = (rng() - 0.5) * 5;
    s.color = col;
    s.mesh.position.set(x, y, z);
    s.mesh.rotation.set(0, rng() * Math.PI * 2, 0);
  };

  const spawnNumber = (text: string, x: number, z: number, color: string, big: boolean, y = 1.7): void => {
    const s = numbers[cur.current.num++ % NUM_N];
    s.active = true;
    s.life = s.max = big ? 0.78 : 0.62;
    s.vy = big ? 2.1 : 1.65;
    s.drift = (rng() - 0.5) * 0.9;
    s.mat.map = numberTexture(text, color, big);
    s.mat.needsUpdate = true;
    s.mat.opacity = 1;
    s.sprite.visible = true;
    s.sprite.position.set(x + (rng() - 0.5) * 0.5, y, z + (rng() - 0.5) * 0.3);
    s.w = big ? 2.15 : 1.35;
    s.h = big ? 0.9 : 0.56;
    s.sprite.scale.set(s.w, s.h, 1);
  };

  const spawnPillar = (x: number, z: number, r: number, h: number, col: RGB, life: number): void => {
    const s = pillars[cur.current.pillar++ % PILLAR_N];
    s.active = true;
    s.life = s.max = life;
    s.r = r;
    s.h = h;
    s.mesh.position.set(x, 0, z);
    s.mesh.scale.set(r, h, r);
    s.mat.color.setRGB(col[0], col[1], col[2]);
    s.mesh.visible = true;
  };

  const handle = (ev: FxEvent): void => {
    const x = ev.x ?? 0;
    const z = ev.z ?? 0;
    const p = getEngine()?.player;
    const px = p?.x ?? 0;
    const pz = p?.z ?? 0;
    switch (ev.kind) {
      case "slash": {
        const tone = ev.tone ?? 0;
        const col = tone === 1 ? C_GOLD : tone === 2 ? C_CYAN : tone === 3 ? C_LIME : [0.75, 0.96, 1.0] as RGB;
        const r = (ev.r ?? 0.7) * 1.45;
        spawnSlash(x, z, r, scaled(col, tone === 3 ? 0.8 : 1.15));
        burstSparks(x, 0.7, z, tone === 3 ? 2 : 4, col, 2.6, 0.5, 7, 0.9);
        break;
      }
      case "hit": {
        const tone = ev.tone ?? 0;
        const col = tone === 1 ? C_GOLD : tone === 2 ? C_RED : C_WHITE;
        burstSparks(x, 0.75, z, tone === 1 ? 8 : 5, col, tone === 1 ? 4.2 : 3.2, 0.55, 8, 0.9);
        if (tone === 1) spawnRing(x, z, 0.25, 0.95, 0.2, C_GOLD, 0.8, 0, 0.1);
        break;
      }
      case "damage": {
        const n = ev.n ?? 0;
        if (n <= 0) break;
        const crit = (ev.tone ?? 0) === 1;
        spawnNumber(crit ? `✦ ${n}` : `${n}`, x, z, crit ? "#ffe066" : "#f6fbff", crit);
        break;
      }
      case "kill": {
        const tone = ev.tone ?? 0;
        const col = KIND_COLORS[Math.max(0, Math.min(KIND_COLORS.length - 1, tone))] ?? C_VIOLET;
        const elite = (ev.n ?? 0) === 1;
        if (tone === 4) {
          // boss death gets its own big event
          burstSparks(x, 1.0, z, 10, C_GOLD, 5.0, 0.7, 6, 1);
          break;
        }
        burstSparks(x, 0.55, z, elite ? 14 : 8, col, elite ? 4.6 : 3.4, 0.62, 7.5);
        embers.spawn(x, 0.4, z, (rng() - 0.5) * 1.2, 0.55 + rng() * 0.5, (rng() - 0.5) * 1.2, scaled(col, 0.45), 0.5 + rng() * 0.3, -0.5, 2.0);
        embers.spawn(x, 0.35, z, (rng() - 0.5) * 1.0, 0.35 + rng() * 0.4, (rng() - 0.5) * 1.0, scaled(col, 0.28), 0.6 + rng() * 0.35, -0.3, 1.8);
        if (elite) {
          burstSparks(x, 0.7, z, 10, C_GOLD, 5.2, 0.7, 6, 1);
          spawnRing(x, z, 0.3, 1.7, 0.3, C_GOLD, 0.9);
          spawnFlash(x, 0.8, z, 0.9, C_GOLD, 0.2);
        }
        // tiny 4-point hit star (white core)
        burstSparks(x, 0.6, z, 2, C_WHITE, 2.2, 0.7, 5, 0.4);
        break;
      }
      case "explode": {
        const tone = ev.tone ?? 0;
        const r = ev.r ?? 2.0;
        const col = tone === 1 ? C_MAGENTA : tone === 2 ? C_GOLD : tone === 3 ? C_VIOLET : C_ORANGE;
        const core = tone === 1 ? C_RED : tone === 2 ? C_WHITE : [1.0, 0.85, 0.5] as RGB;
        spawnRing(x, z, r * 0.45, r * 1.22, 0.36, scaled(col, 1.25), 1, 0, 0.1);
        spawnRing(x, z, r * 0.2, r * 0.8, 0.26, scaled(core, 1.2), 0.75, 0, 0.12);
        spawnFlash(x, 0.85, z, r * (tone === 2 ? 0.36 : 0.5), scaled(mix(col, core, 0.55), 1.2), 0.2);
        spawnPillar(x, z, r * 0.38, 5.5, scaled(col, 0.9), 0.26);
        burstSparks(x, 0.55, z, tone === 2 ? 8 : 22, col, 5.6, 0.65, 9, 1.1);
        burstSparks(x, 0.5, z, 6, C_GOLD, 4.4, 0.7, 8, 1);
        for (let i = 0; i < (tone === 2 ? 2 : 5); i++) {
          embers.spawn(x + (rng() - 0.5) * r * 0.8, 0.5, z + (rng() - 0.5) * r * 0.8, (rng() - 0.5) * 2.4, 0.7 + rng() * 1.1, (rng() - 0.5) * 2.4, scaled(col, 0.5), 0.65 + rng() * 0.45, -0.5, 1.9);
        }
        break;
      }
      case "nova": {
        const r = ev.r ?? 4;
        const quiet = (ev.tone ?? 0) === 1;
        const col = quiet ? [0.45, 0.85, 1.0] as RGB : [0.55, 0.95, 1.0] as RGB;
        spawnRing(x, z, 0.5, r, 0.34, scaled(col, quiet ? 0.9 : 1.25), 0.95, 0, 0.1);
        spawnRing(x, z, 0.3, r * 0.72, 0.26, scaled(C_VIOLET, 1.0), 0.7, 0, 0.11);
        spawnFlash(x, 0.8, z, r * 0.32, scaled(mix(col, C_VIOLET, 0.4), 1.15), 0.2);
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * Math.PI * 2 + rng() * 0.2;
          const rr = r * (0.55 + rng() * 0.35);
          burstSparks(x + Math.cos(a) * rr, 0.5, z + Math.sin(a) * rr, 2, col, 3.2, 0.6, 6, 0.8);
        }
        break;
      }
      case "ult": {
        const r = ev.r ?? 11.5;
        spawnRing(x, z, 1.2, r, 0.62, scaled(C_LIME, 1.5), 1, 0, 0.1);
        spawnRing(x, z, 0.8, r * 0.86, 0.55, scaled(C_CYAN, 1.35), 0.9, 0.1, 0.11);
        spawnRing(x, z, 0.5, r * 1.12, 0.78, scaled(C_VIOLET, 1.15), 0.75, 0.2, 0.09);
        spawnRing(x, z, 0.4, r * 0.55, 0.4, scaled(C_WHITE, 1.4), 0.95, 0, 0.12);
        spawnFlash(x, 1.2, z, 1.7, scaled(C_LIME, 1.3), 0.34);
        spawnFlash(x, 1.0, z, 1.05, scaled(C_WHITE, 1.15), 0.22);
        spawnPillar(x, z, 1.9, 16, scaled(C_LIME, 1.15), 0.62);
        spawnPillar(x, z, 0.7, 20, scaled(C_WHITE, 1.2), 0.44);
        // radial blade storm feel
        for (let i = 0; i < 18; i++) {
          const a = (i / 18) * Math.PI * 2 + rng() * 0.14;
          const rr = 1.2 + rng() * 4.6;
          spawnSlash(x + Math.cos(a) * rr, z + Math.sin(a) * rr, 1.5 + rng() * 1.6, i % 2 === 0 ? scaled(C_LIME, 1.3) : scaled(C_CYAN, 1.25), 0.6 + rng() * 0.6);
        }
        burstSparks(x, 0.9, z, 80, C_LIME, 12, 0.72, 4, 1.25);
        burstSparks(x, 0.9, z, 46, C_CYAN, 9.5, 0.65, 5, 1.2);
        burstSparks(x, 0.9, z, 24, C_WHITE, 7.5, 0.8, 5, 1.2);
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          embers.spawn(x + Math.cos(a) * 1.5, 0.5, z + Math.sin(a) * 1.5, Math.cos(a) * 5.5, 1.2 + rng(), Math.sin(a) * 5.5, scaled(i % 2 ? C_LIME : C_CYAN, 0.5), 0.8 + rng() * 0.4, -0.6, 1.5);
        }
        break;
      }
      case "dash": {
        const x2 = ev.x2 ?? x;
        const z2 = ev.z2 ?? z;
        for (let i = 0; i < 16; i++) {
          const k = i / 15;
          const ox = (rng() - 0.5) * 0.45;
          const oz = (rng() - 0.5) * 0.45;
          sparks.spawn(x + (x2 - x) * k + ox, 0.45 + rng() * 0.45, z + (z2 - z) * k + oz, (rng() - 0.5) * 1.4, 0.4 + rng() * 1.1, (rng() - 0.5) * 1.4, scaled(i % 3 === 0 ? C_LIME : C_CYAN, 1.05), 0.28 + rng() * 0.24, 2.0, 2.2);
        }
        spawnRing(x, z, 0.4, 1.6, 0.25, scaled(C_CYAN, 0.9), 0.75, 0, 0.1);
        spawnSlash((x + x2) / 2, (z + z2) / 2, 1.4, scaled(C_CYAN, 1.2), 0.65);
        embers.spawn(x, 0.4, z, 0, 0.7, 0, scaled(C_CYAN, 0.35), 0.45, -0.3, 1.8);
        break;
      }
      case "hurt": {
        spawnRing(px, pz, 0.6, 2.6, 0.34, scaled(C_RED, 1.2), 0.95, 0, 0.12);
        spawnFlash(px, 0.9, pz, 1.1, [1.6, 0.35, 0.35], 0.22);
        burstSparks(px, 0.8, pz, 16, C_RED, 5.5, 0.6, 8, 1.1);
        if ((ev.n ?? 0) > 0) spawnNumber(`-${ev.n}`, px, pz, "#ff6b78", false, 2.0);
        break;
      }
      case "pickup": {
        const tone = ev.tone ?? 0;
        if (tone === 0) {
          for (let i = 0; i < 2; i++) sparks.spawn(x, 0.45, z, (rng() - 0.5) * 2.2, 1.4 + rng() * 1.6, (rng() - 0.5) * 2.2, scaled(C_CYAN, 0.95), 0.24 + rng() * 0.16, 1.5, 2.4);
        } else if (tone === 1) {
          spawnRing(x, z, 0.3, 1.8, 0.36, scaled(C_GREEN, 1.2), 0.9);
          burstSparks(x, 0.8, z, 14, C_GREEN, 4.2, 0.8, 5, 0.9);
          if ((ev.n ?? 0) > 0) spawnNumber(`+${ev.n}`, x, z, "#7dffa8", true, 1.9);
        } else if (tone === 2) {
          spawnRing(x, z, 0.4, 3.4, 0.46, scaled(C_CYAN, 1.25), 0.95);
          burstSparks(x, 0.8, z, 22, C_CYAN, 6.0, 0.6, 5, 1);
          spawnPillar(x, z, 0.5, 8, scaled(C_CYAN, 1.0), 0.36);
        } else if (tone === 3) {
          spawnRing(x, z, 0.3, 2.2, 0.34, scaled(C_GOLD, 1.3), 0.95);
          burstSparks(x, 0.8, z, 18, C_GOLD, 4.8, 0.8, 5, 1);
        } else {
          spawnRing(px, pz, 0.4, 2.0, 0.32, scaled(C_LIME, 1.1), 0.8);
          burstSparks(px, 0.8, pz, 12, C_LIME, 4.2, 0.7, 6, 1);
        }
        break;
      }
      case "levelup": {
        spawnRing(px, pz, 0.5, 4.4, 0.55, scaled(C_GOLD, 1.3), 1);
        spawnRing(px, pz, 0.4, 2.8, 0.42, scaled(C_LIME, 1.2), 0.9, 0.08);
        spawnPillar(px, pz, 1.1, 11, scaled(C_GOLD, 1.0), 0.5);
        burstSparks(px, 0.9, pz, 30, C_GOLD, 6.5, 0.9, 4, 1.1);
        break;
      }
      case "combo": {
        const mult = ev.n ?? 2;
        spawnNumber(`COMBO ×${mult}`, px, pz, "#ffe066", true, 2.5);
        spawnRing(px, pz, 0.7, 2.2 + mult * 0.25, 0.34, scaled(C_GOLD, 1.1), 0.65, 0, 0.12);
        break;
      }
      case "bossSpawn": {
        const final = (ev.tone ?? 0) === 1;
        const col = final ? C_MAGENTA : C_VIOLET;
        spawnRing(x, z, 1.0, 7.5, 0.75, scaled(col, 1.4), 1);
        spawnRing(x, z, 0.6, 4.6, 0.6, scaled(C_GOLD, 1.1), 0.85, 0.12);
        spawnFlash(x, 1.6, z, 2.6, scaled(col, 1.5), 0.45);
        spawnPillar(x, z, 2.2, 18, scaled(col, 1.0), 0.6);
        burstSparks(x, 1.0, z, 60, col, 9.5, 0.75, 5, 1.2);
        burstSparks(x, 1.0, z, 30, C_GOLD, 7.5, 0.8, 5, 1.1);
        for (let i = 0; i < 10; i++) {
          const a = rng() * Math.PI * 2;
          embers.spawn(x + Math.cos(a) * 1.5, 0.6, z + Math.sin(a) * 1.5, Math.cos(a) * 3.2, 1.2 + rng() * 1.2, Math.sin(a) * 3.2, scaled(col, 0.5), 0.8 + rng() * 0.4, -0.5, 1.6);
        }
        break;
      }
      case "bossPhase": {
        spawnRing(x, z, 1.0, 11, 0.8, scaled(C_RED, 1.5), 1);
        spawnRing(x, z, 0.8, 7, 0.65, scaled(C_MAGENTA, 1.4), 0.9, 0.1);
        spawnFlash(x, 1.4, z, 3.0, [1.8, 0.35, 0.5], 0.4);
        spawnPillar(x, z, 2.4, 20, [1.3, 0.25, 0.45], 0.6);
        burstSparks(x, 1.0, z, 55, C_MAGENTA, 10.5, 0.7, 5, 1.25);
        burstSparks(x, 1.0, z, 25, C_RED, 8.5, 0.7, 5, 1.15);
        break;
      }
      case "bossDie": {
        const final = (ev.tone ?? 0) === 1;
        const col = final ? C_MAGENTA : C_VIOLET;
        spawnRing(x, z, 1.2, 13, 0.95, scaled(C_GOLD, 1.5), 1);
        spawnRing(x, z, 1.0, 9.5, 0.8, scaled(col, 1.5), 0.95, 0.1);
        spawnRing(x, z, 0.8, 6.5, 0.65, scaled(C_WHITE, 1.3), 0.9, 0.2);
        spawnFlash(x, 1.6, z, 2.5, scaled(C_GOLD, 1.25), 0.45);
        spawnFlash(x, 1.2, z, 1.6, scaled(col, 1.2), 0.32);
        spawnPillar(x, z, 2.8, 24, scaled(C_GOLD, 1.2), 0.75);
        spawnPillar(x, z, 1.2, 30, scaled(C_WHITE, 1.2), 0.55);
        burstSparks(x, 1.0, z, 110, C_GOLD, 12.5, 0.75, 5, 1.3);
        burstSparks(x, 1.0, z, 80, col, 11, 0.7, 5, 1.25);
        burstSparks(x, 1.0, z, 40, C_WHITE, 8.5, 0.85, 5, 1.2);
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          spawnSlash(x + Math.cos(a) * 2.2, z + Math.sin(a) * 2.2, 2.4 + rng() * 1.5, i % 2 ? scaled(C_GOLD, 1.4) : scaled(col, 1.4), 0.7 + rng() * 0.8);
        }
        for (let i = 0; i < 14; i++) {
          const a = rng() * Math.PI * 2;
          embers.spawn(x + Math.cos(a) * 1.8, 0.6, z + Math.sin(a) * 1.8, Math.cos(a) * 5, 1.5 + rng() * 1.5, Math.sin(a) * 5, scaled(i % 2 ? C_GOLD : col, 0.55), 0.9 + rng() * 0.5, -0.5, 1.5);
        }
        break;
      }
      case "bossLeave": {
        spawnRing(x, z, 0.8, 5.5, 0.6, scaled(C_VIOLET, 1.2), 0.9);
        spawnFlash(x, 1.2, z, 1.8, scaled(C_VIOLET, 1.3), 0.35);
        burstSparks(x, 0.9, z, 30, C_VIOLET, 7.5, 0.7, 5, 1);
        break;
      }
      case "spawn": {
        const n = ev.n ?? 0;
        if (n === 0) {
          const r = ev.r ?? 13.5;
          spawnRing(x, z, r * 0.78, r * 1.02, 0.7, scaled(C_MAGENTA, 1.2), 0.75, 0, 0.07);
          spawnRing(x, z, r * 0.5, r * 0.95, 0.55, scaled(C_VIOLET, 0.85), 0.45, 0.08, 0.06);
          for (let i = 0; i < 16; i++) {
            const a = (i / 16) * Math.PI * 2 + rng() * 0.2;
            burstSparks(x + Math.cos(a) * r * 0.92, 0.4, z + Math.sin(a) * r * 0.92, 2, C_MAGENTA, 2.8, 0.8, 4, 0.7);
          }
        } else {
          const r = ev.r ?? 4.2;
          spawnRing(x, z, 0.5, r, 0.42, scaled(C_MAGENTA, 1.1), 0.9);
          burstSparks(x, 0.6, z, 14, C_VIOLET, 4.6, 0.7, 6, 1);
        }
        break;
      }
      case "orbBurst": {
        const n = ev.n ?? 0;
        if (n > 0) {
          spawnRing(x, z, 0.5, 3.8 + n * 0.12, 0.34, scaled(C_MAGENTA, 1.15), 0.85, 0, 0.1);
          spawnFlash(x, 1.2, z, 1.2, scaled(C_MAGENTA, 1.15), 0.2);
          for (let i = 0; i < 10; i++) {
            const a = (i / 10) * Math.PI * 2;
            burstSparks(x + Math.cos(a) * 1.2, 1.0, z + Math.sin(a) * 1.2, 2, C_MAGENTA, 4.2, 0.4, 3, 0.8);
          }
        }
        break;
      }
      case "enemyShoot": {
        burstSparks(x, 0.8, z, 3, C_MAGENTA, 1.8, 0.5, 3, 0.8);
        break;
      }
      case "victory": {
        spawnRing(px, pz, 0.8, 9, 0.9, scaled(C_GOLD, 1.4), 1);
        spawnRing(px, pz, 0.5, 6, 0.75, scaled(C_LIME, 1.2), 0.9, 0.12);
        spawnPillar(px, pz, 1.8, 22, scaled(C_GOLD, 1.1), 0.8);
        burstSparks(px, 1.0, pz, 90, C_GOLD, 11, 0.85, 4, 1.25);
        burstSparks(px, 1.0, pz, 50, C_LIME, 9, 0.8, 4, 1.2);
        break;
      }
      case "dead": {
        spawnRing(px, pz, 0.6, 5.5, 0.8, scaled(C_RED, 1.3), 0.95);
        spawnFlash(px, 1.0, pz, 2.0, [1.7, 0.3, 0.35], 0.4);
        burstSparks(px, 0.8, pz, 45, C_RED, 8.5, 0.65, 7, 1.2);
        break;
      }
      default:
        break;
    }
  };

  useFrame((_, deltaRaw) => {
    const dt = Math.min(0.05, deltaRaw);
    // consume typed gameplay events
    if (fxQueue.length > 0) {
      const evs = fxQueue.splice(0, fxQueue.length);
      for (const ev of evs) handle(ev);
    }
    const t = performance.now() / 1000;

    // particles
    sparks.update(dt);
    embers.update(dt);

    // rings
    for (const s of rings) {
      if (!s.active) continue;
      if (s.delay > 0) {
        s.delay -= dt;
        continue;
      }
      s.life -= dt;
      const k = 1 - Math.max(0, s.life / s.max);
      if (s.life <= 0) {
        s.active = false;
        s.mesh.visible = false;
        continue;
      }
      const ease = 1 - Math.pow(1 - k, 3);
      const r = s.r0 + (s.r1 - s.r0) * ease;
      s.mesh.visible = true;
      s.mesh.position.set(s.mesh.position.x, s.y, s.mesh.position.z);
      s.mesh.scale.set(r, 1, r);
      s.mesh.rotation.y += s.spin * dt;
      const fade = Math.pow(1 - k, 1.4) * s.opacity;
      s.mat.opacity = fade;
      s.mat.color.setRGB(s.color[0] * 1.05, s.color[1] * 1.05, s.color[2] * 1.05);
    }

    // flashes
    for (const s of flashes) {
      if (!s.active) continue;
      s.life -= dt;
      const k = 1 - Math.max(0, s.life / s.max);
      if (s.life <= 0) {
        s.active = false;
        s.mesh.visible = false;
        continue;
      }
      const sc = s.r * (0.45 + 0.85 * (1 - Math.pow(1 - k, 2)));
      s.mesh.visible = true;
      s.mesh.scale.setScalar(sc);
      s.mesh.rotation.y = t * 1.5;
      s.mat.opacity = Math.pow(1 - k, 1.7);
      s.mat.color.setRGB(s.color[0] * 1.05, s.color[1] * 1.05, s.color[2] * 1.05);
    }

    // slash arcs
    for (const s of slashes) {
      if (!s.active) continue;
      s.life -= dt;
      const k = 1 - Math.max(0, s.life / s.max);
      if (s.life <= 0) {
        s.active = false;
        s.mesh.visible = false;
        continue;
      }
      s.mesh.visible = true;
      s.mesh.rotation.y += s.spin * dt;
      const sc = s.scale * (0.65 + 0.6 * (1 - Math.pow(1 - k, 2)));
      s.mesh.scale.set(sc, 1, sc);
      s.mat.opacity = Math.pow(1 - k, 1.2);
      s.mat.color.setRGB(s.color[0] * 1.05, s.color[1] * 1.05, s.color[2] * 1.05);
    }

    // floating numbers
    for (const s of numbers) {
      if (!s.active) continue;
      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        s.sprite.visible = false;
        continue;
      }
      const k = 1 - s.life / s.max;
      s.sprite.position.y += s.vy * dt * (1 - k * 0.6);
      s.sprite.position.x += s.drift * dt;
      s.mat.opacity = Math.min(1, (1 - k) * 1.8);
      // quick ease-out pop at spawn
      const pop = 1 + 0.3 * Math.max(0, 1 - k * 6);
      s.sprite.scale.set(s.w * pop, s.h * pop, 1);
    }

    // pillars
    for (const s of pillars) {
      if (!s.active) continue;
      s.life -= dt;
      const k = 1 - Math.max(0, s.life / s.max);
      if (s.life <= 0) {
        s.active = false;
        s.mesh.visible = false;
        continue;
      }
      s.mesh.visible = true;
      const w = s.r * (0.35 + 0.9 * (1 - k));
      s.mesh.scale.set(w, s.h, w);
      s.mat.opacity = Math.pow(1 - k, 1.6) * 0.75;
    }
  });

  return (
    <>
      <points geometry={sparks.geo} material={sparkMat} frustumCulled={false} renderOrder={8} />
      <points geometry={embers.geo} material={emberMat} frustumCulled={false} renderOrder={7} />
      {rings.map((s, i) => (
        <primitive key={`r${i}`} object={s.mesh} />
      ))}
      {flashes.map((s, i) => (
        <primitive key={`f${i}`} object={s.mesh} />
      ))}
      {slashes.map((s, i) => (
        <primitive key={`s${i}`} object={s.mesh} />
      ))}
      {pillars.map((s, i) => (
        <primitive key={`p${i}`} object={s.mesh} />
      ))}
      {numbers.map((s, i) => (
        <primitive key={`n${i}`} object={s.sprite} />
      ))}
    </>
  );
}
