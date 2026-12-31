/** 实时特效：GPU 点精灵粒子池（消除火花 / 过关金雨）、地面光环池、飘分文字精灵池，消费 session. */
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { RELICS, cellToWorldX, cellToWorldZ, type RelicKind } from "../game/constants";
import { i18n } from "../game/i18n";
import type { CellPos } from "../game/path";
import { fxQueue } from "../game/session";
import { useGameStore } from "../game/store";
import { ringTexture, scoreTextTexture, sparkTexture } from "./canvasTextures";
import { PLINTH_TOP_Y } from "./layout";

const MAX_P = 560;
const RING_POOL = 10;
const TEXT_POOL = 8;

const KIND_INDEX: Record<RelicKind, number> = RELICS.reduce(
  (acc, r, i) => {
    acc[r.id] = i;
    return acc;
  },
  {} as Record<RelicKind, number>,
);

const PARTICLE_VERT = /* glsl */ `
attribute float aSize;
attribute float aAlpha;
attribute vec3 aColor;
varying vec3 vColor;
varying float vAlpha;
uniform float uH;
void main() {
  vColor = aColor;
  vAlpha = aAlpha;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * (uH / max(0.1, -mv.z));
  gl_Position = projectionMatrix * mv;
}
`;

const PARTICLE_FRAG = /* glsl */ `
uniform sampler2D uMap;
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec4 tex = texture2D(uMap, gl_PointCoord);
  if (tex.a * vAlpha < 0.004) discard;
  gl_FragColor = vec4(vColor * tex.rgb, tex.a * vAlpha);
}
`;

interface RingSlot {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  active: boolean;
  age: number;
  dur: number;
  from: number;
  to: number;
}

interface TextSlot {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  active: boolean;
  age: number;
  dur: number;
  baseX: number;
  baseY: number;
  baseZ: number;
}

function pushRgb(arr: Float32Array, i: number, r: number, g: number, b: number): void {
  arr[i * 3] = r;
  arr[i * 3 + 1] = g;
  arr[i * 3 + 2] = b;
}

function buildFx() {
  const group = new THREE.Group();

  // --- 粒子 ---
  const geometry = new THREE.BufferGeometry();
  const pos = new Float32Array(MAX_P * 3);
  const col = new Float32Array(MAX_P * 3);
  const size = new Float32Array(MAX_P);
  const alpha = new Float32Array(MAX_P);
  for (let i = 0; i < MAX_P; i++) pos[i * 3 + 1] = -50;
  geometry.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geometry.setAttribute("aColor", new THREE.BufferAttribute(col, 3));
  geometry.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
  geometry.setAttribute("aAlpha", new THREE.BufferAttribute(alpha, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uMap: { value: sparkTexture() }, uH: { value: 1100 } },
    vertexShader: PARTICLE_VERT,
    fragmentShader: PARTICLE_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geometry, mat);
  points.frustumCulled = false;
  points.renderOrder = 8;
  group.add(points);

  // --- 光环 ---
  const ringGeo = new THREE.PlaneGeometry(1, 1);
  const ringTex = ringTexture();
  const rings: RingSlot[] = [];
  for (let i = 0; i < RING_POOL; i++) {
    const m = new THREE.MeshBasicMaterial({
      map: ringTex,
      color: new THREE.Color(2.2, 1.6, 0.6),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(ringGeo, m);
    mesh.rotation.x = -Math.PI / 2;
    mesh.visible = false;
    mesh.renderOrder = 2;
    group.add(mesh);
    rings.push({ mesh, mat: m, active: false, age: 0, dur: 0.45, from: 0.4, to: 1.6 });
  }

  // --- 飘分文字 ---
  const baseText = scoreTextTexture("+100");
  const texts: TextSlot[] = [];
  for (let i = 0; i < TEXT_POOL; i++) {
    const m = new THREE.SpriteMaterial({ map: baseText.tex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false });
    const sprite = new THREE.Sprite(m);
    sprite.visible = false;
    sprite.renderOrder = 20;
    group.add(sprite);
    texts.push({ sprite, mat: m, active: false, age: 0, dur: 1.05, baseX: 0, baseY: 0, baseZ: 0 });
  }

  const sim = {
    pos,
    vel: new Float32Array(MAX_P * 3),
    col,
    age: new Float32Array(MAX_P),
    life: new Float32Array(MAX_P),
    baseSize: new Float32Array(MAX_P),
    grav: new Float32Array(MAX_P),
    drag: new Float32Array(MAX_P),
    peak: new Float32Array(MAX_P),
    active: new Uint8Array(MAX_P),
    cursor: 0,
  };

  return { group, geometry, mat, sim, rings, texts };
}

export function Effects() {
  const fx = useMemo(buildFx, []);
  const layoutRef = useRef(-1);

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const store = useGameStore.getState();
    const cols = store.cols;
    const rows = store.rows;
    const { geometry, mat, sim, rings, texts } = fx;

    // 换层 / 重开：清掉上一关残留的光环、飘分和粒子
    if (layoutRef.current !== store.layoutVersion) {
      layoutRef.current = store.layoutVersion;
      for (const r of rings) {
        r.active = false;
        r.mesh.visible = false;
      }
      for (const t of texts) {
        t.active = false;
        t.sprite.visible = false;
      }
      sim.active.fill(0);
      for (let i = 0; i < MAX_P; i++) sim.pos[i * 3 + 1] = -50;
      (geometry.getAttribute("aAlpha") as THREE.BufferAttribute).array.fill(0);
      geometry.getAttribute("position").needsUpdate = true;
      (geometry.getAttribute("aAlpha") as THREE.BufferAttribute).needsUpdate = true;
    }

    const spawn = (x: number, y: number, z: number, vx: number, vy: number, vz: number, r: number, g: number, b: number, sz: number, life: number, grav: number, drag: number, peak = 1) => {
      const i = sim.cursor;
      sim.cursor = (sim.cursor + 1) % MAX_P;
      pushRgb(sim.pos, i, x, y, z);
      pushRgb(sim.vel, i, vx, vy, vz);
      pushRgb(sim.col, i, r, g, b);
      sim.baseSize[i] = sz;
      sim.peak[i] = peak;
      sim.age[i] = 0;
      sim.life[i] = life;
      sim.grav[i] = grav;
      sim.drag[i] = drag;
      sim.active[i] = 1;
    };

    const spawnRing = (x: number, z: number, r: number, g: number, b: number, from: number, to: number, dur: number) => {
      let slot: RingSlot | null = null;
      for (const s of rings) if (!s.active) { slot = s; break; }
      if (!slot) {
        for (const s of rings) if (!slot || s.age / s.dur > slot.age / slot.dur) slot = s;
      }
      if (!slot) return;
      slot.active = true;
      slot.age = 0;
      slot.dur = dur;
      slot.from = from;
      slot.to = to;
      slot.mesh.position.set(x, PLINTH_TOP_Y + 0.02, z);
      slot.mat.color.setRGB(r, g, b);
      slot.mat.opacity = 1;
      slot.mesh.scale.setScalar(from);
      slot.mesh.visible = true;
    };

    const spawnText = (x: number, y: number, z: number, main: string, sub: string, tone: "gold" | "green" | "red") => {
      let slot: TextSlot | null = null;
      for (const t of texts) if (!t.active) { slot = t; break; }
      if (!slot) {
        for (const t of texts) if (!slot || t.age / t.dur > slot.age / slot.dur) slot = t;
      }
      if (!slot) return;
      if (slot.mat.map !== scoreTextTexture(main, sub, tone).tex) {
        slot.mat.map = scoreTextTexture(main, sub, tone).tex;
        slot.mat.needsUpdate = true;
      }
      slot.active = true;
      slot.age = 0;
      slot.dur = 1.05;
      slot.baseX = x;
      slot.baseY = y;
      slot.baseZ = z;
      slot.sprite.position.set(x, y, z);
      slot.sprite.scale.set(0.01, 0.01, 1);
      slot.mat.opacity = 1;
      slot.sprite.visible = true;
    };

    // 消费事件
    while (fxQueue.length) {
      const ev = fxQueue.shift()!;
      if (ev.type === "match") {
        const kindIdx = KIND_INDEX[ev.kind] ?? 0;
        const kc = new THREE.Color(RELICS[kindIdx].color);
        for (const cell of [ev.a, ev.b] as CellPos[]) {
          const x = cellToWorldX(cell.c, cols);
          const z = cellToWorldZ(cell.r, rows);
          for (let i = 0; i < 12; i++) {
            const a = Math.random() * Math.PI * 2;
            const sp = 1.1 + Math.random() * 2.6;
            spawn(x + (Math.random() - 0.5) * 0.3, 0.55 + Math.random() * 0.45, z + (Math.random() - 0.5) * 0.3, Math.cos(a) * sp, 1.6 + Math.random() * 3.4, Math.sin(a) * sp, 2.4, 1.75, 0.7, 0.13 + Math.random() * 0.16, 0.5 + Math.random() * 0.4, -7.5, 1.4);
          }
          for (let i = 0; i < 7; i++) {
            const a = Math.random() * Math.PI * 2;
            const sp = 0.8 + Math.random() * 2.0;
            spawn(x, 0.5 + Math.random() * 0.4, z, Math.cos(a) * sp, 1.2 + Math.random() * 2.4, Math.sin(a) * sp, kc.r * 2.4, kc.g * 2.4, kc.b * 2.4, 0.1 + Math.random() * 0.13, 0.45 + Math.random() * 0.35, -6.5, 1.6);
          }
          spawnRing(x, z, 2.3, 1.7, 0.65, 0.35, 1.55, 0.45);
          spawnRing(x, z, kc.r * 2.6, kc.g * 2.6, kc.b * 2.6, 0.15, 0.95, 0.36);
        }
        const mx = (cellToWorldX(ev.a.c, cols) + cellToWorldX(ev.b.c, cols)) / 2;
        const mz = (cellToWorldZ(ev.a.r, rows) + cellToWorldZ(ev.b.r, rows)) / 2;
        const tone: "gold" | "green" | "red" = ev.mult >= 2 ? "green" : "gold";
        const sub = ev.combo >= 2 ? `${i18n.t("hud.comboCount", { n: ev.combo })}${ev.mult > 1 ? ` · ×${ev.mult}` : ""}` : "";
        spawnText(mx, 1.55, mz, `+${ev.gained}`, sub, tone);
      } else if (ev.type === "shuffle") {
        for (let i = 0; i < 46; i++) {
          const a = (i / 46) * Math.PI * 2 + Math.random() * 0.3;
          const rad = 1.5 + Math.random() * 4.2;
          const x = Math.cos(a) * rad * (cols / 10);
          const z = Math.sin(a) * rad * (rows / 8) * 0.8;
          spawn(x, 0.35 + Math.random() * 0.9, z, -Math.sin(a) * 1.4, 0.8 + Math.random() * 1.6, Math.cos(a) * 1.4, 2.2, 1.6, 0.65, 0.11 + Math.random() * 0.12, 0.55 + Math.random() * 0.4, -1.2, 0.8);
        }
      } else if (ev.type === "stageClear" || ev.type === "victory") {
        // 过关时收起还没飘完的分数文字，避免堆在过场卡片上
        for (const t of texts) {
          t.active = false;
          t.sprite.visible = false;
        }
        const count = ev.type === "victory" ? 150 : 80;
        const kindColors = RELICS.map((r) => new THREE.Color(r.color));
        for (let i = 0; i < count; i++) {
          const x = (Math.random() - 0.5) * (cols + 2) * 0.95;
          const z = (Math.random() - 0.5) * (rows + 2) * 0.95;
          const kc = kindColors[Math.floor(Math.random() * kindColors.length)];
          const gold = Math.random() < 0.55;
          spawn(
            x,
            2.2 + Math.random() * 2.8,
            z,
            (Math.random() - 0.5) * 1.6,
            -0.4 + Math.random() * 1.2,
            (Math.random() - 0.5) * 1.6,
            gold ? 2.5 : kc.r * 2.4,
            gold ? 1.9 : kc.g * 2.4,
            gold ? 0.75 : kc.b * 2.4,
            0.14 + Math.random() * 0.18,
            1.1 + Math.random() * 0.9,
            -3.2,
            0.4,
          );
        }
        spawnRing(0, 0, 2.3, 1.65, 0.6, 1.0, 7.2, 0.85);
        spawnRing(0, 0, 1.7, 1.15, 0.42, 0.5, 5.2, 0.7);
      }
    }

    // 更新粒子
    const pArr = sim.pos;
    const cArr = sim.col;
    const attrPos = geometry.getAttribute("position") as THREE.BufferAttribute;
    const attrCol = geometry.getAttribute("aColor") as THREE.BufferAttribute;
    const attrSize = geometry.getAttribute("aSize") as THREE.BufferAttribute;
    const attrAlpha = geometry.getAttribute("aAlpha") as THREE.BufferAttribute;
    for (let i = 0; i < MAX_P; i++) {
      if (!sim.active[i]) continue;
      sim.age[i] += dt;
      const life = sim.life[i];
      if (sim.age[i] >= life) {
        sim.active[i] = 0;
        attrAlpha.array[i] = 0;
        pArr[i * 3 + 1] = -50;
        attrPos.array[i * 3 + 1] = -50;
        attrPos.needsUpdate = true;
        attrAlpha.needsUpdate = true;
        continue;
      }
      const dragK = Math.exp(-sim.drag[i] * dt);
      sim.vel[i * 3] *= dragK;
      sim.vel[i * 3 + 2] *= dragK;
      sim.vel[i * 3 + 1] = sim.vel[i * 3 + 1] * dragK + sim.grav[i] * dt;
      pArr[i * 3] += sim.vel[i * 3] * dt;
      pArr[i * 3 + 1] += sim.vel[i * 3 + 1] * dt;
      pArr[i * 3 + 2] += sim.vel[i * 3 + 2] * dt;
      if (pArr[i * 3 + 1] < 0.12) {
        pArr[i * 3 + 1] = 0.12;
        sim.vel[i * 3 + 1] *= -0.35;
      }
      const t = sim.age[i] / life;
      const fade = t < 0.12 ? t / 0.12 : 1 - (t - 0.12) / 0.88;
      attrPos.array[i * 3] = pArr[i * 3];
      attrPos.array[i * 3 + 1] = pArr[i * 3 + 1];
      attrPos.array[i * 3 + 2] = pArr[i * 3 + 2];
      attrCol.array[i * 3] = cArr[i * 3];
      attrCol.array[i * 3 + 1] = cArr[i * 3 + 1];
      attrCol.array[i * 3 + 2] = cArr[i * 3 + 2];
      attrSize.array[i] = sim.baseSize[i] * (0.55 + 0.45 * Math.sin(Math.min(1, t * 3) * Math.PI * 0.5)) * (1 - 0.35 * t);
      attrAlpha.array[i] = Math.max(0, fade) * sim.peak[i];
    }
    attrPos.needsUpdate = true;
    attrCol.needsUpdate = true;
    attrSize.needsUpdate = true;
    attrAlpha.needsUpdate = true;
    const cam = state.camera as THREE.PerspectiveCamera;
    mat.uniforms.uH.value = (state.size.height * state.viewport.dpr) / (2 * Math.tan(((cam.fov || 38) * Math.PI) / 360));

    // 更新光环
    for (const r of rings) {
      if (!r.active) continue;
      r.age += dt;
      const t = r.age / r.dur;
      if (t >= 1) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }
      const e = 1 - Math.pow(1 - t, 3);
      r.mesh.scale.setScalar(r.from + (r.to - r.from) * e);
      r.mat.opacity = Math.pow(1 - t, 1.6);
    }

    // 更新飘分文字
    for (const t of texts) {
      if (!t.active) continue;
      t.age += dt;
      const k = t.age / t.dur;
      if (k >= 1) {
        t.active = false;
        t.sprite.visible = false;
        continue;
      }
      const rise = 1 - Math.pow(1 - k, 2.2);
      t.sprite.position.set(t.baseX, t.baseY + rise * 0.85, t.baseZ);
      const pop = k < 0.18 ? 0.55 + 0.65 * Math.sin((k / 0.18) * Math.PI * 0.5) : 1.2 + 0.1 * Math.sin((k - 0.18) * 9);
      t.sprite.scale.set(2.35 * pop, 1.175 * pop, 1);
      t.mat.opacity = k < 0.68 ? 1 : Math.max(0, 1 - (k - 0.68) / 0.32);
    }
  });

  return <primitive object={fx.group} />;
}
