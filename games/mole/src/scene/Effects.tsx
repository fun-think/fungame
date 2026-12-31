/** 3D 实时特效：命中星光 / 尘土 / 冲击环 / 漂浮分数文字 / 星锤狂热金色爆发。事件来自会话层的 fxQueue。 */
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { fxQueue } from "../game/session";
import type { FxEvent } from "../game/engine";
import { i18n } from "../game/i18n";
import { makeSoftCircleTexture, makeStarTexture } from "./canvasTextures";
import { BED_Y } from "./layout";

const MAX_STARS = 460;
const MAX_DUST = 200;
const RING_N = 10;
const TEXT_N = 10;

type RGB = [number, number, number];

interface P {
  active: boolean;
  life: number;
  max: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  grav: number;
  drag: number;
  cr: number;
  cg: number;
  cb: number;
}

interface RingS {
  life: number;
  max: number;
  x: number;
  y: number;
  z: number;
  r0: number;
  r1: number;
  cr: number;
  cg: number;
  cb: number;
}

interface TextS {
  life: number;
  max: number;
  x: number;
  y: number;
  z: number;
  vy: number;
}

function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FONT_STACK = "'Arial Black', 'PingFang SC', 'Microsoft YaHei', system-ui, sans-serif";

/** 按画布宽度自适应字号：英文文案更长时不至于被裁切 */
function fitFont(ctx: CanvasRenderingContext2D, text: string, size: number, maxWidth: number): void {
  ctx.font = `900 ${size}px ${FONT_STACK}`;
  const width = ctx.measureText(text).width;
  if (width > maxWidth) {
    ctx.font = `900 ${Math.max(40, Math.floor((size * maxWidth) / width))}px ${FONT_STACK}`;
  }
}

const textTexCache = new Map<string, THREE.CanvasTexture>();
function textTexture(text: string, color: string): THREE.CanvasTexture {
  const key = `${text}|${color}`;
  const hit = textTexCache.get(key);
  if (hit) return hit;
  const c = document.createElement("canvas");
  c.width = 768;
  c.height = 240;
  const ctx = c.getContext("2d")!;
  fitFont(ctx, text, text.length > 5 ? 120 : 150, 700);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineWidth = 30;
  ctx.strokeStyle = "rgba(46,24,6,0.92)";
  ctx.strokeText(text, 384, 126);
  ctx.lineWidth = 10;
  ctx.strokeStyle = "rgba(255,255,255,0.32)";
  ctx.strokeText(text, 384, 126);
  ctx.fillStyle = color;
  ctx.fillText(text, 384, 126);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.needsUpdate = true;
  textTexCache.set(key, t);
  return t;
}

const C_GOLD: RGB = [1.0, 0.84, 0.36];
const C_WHITE: RGB = [1.0, 0.97, 0.86];
const C_RED: RGB = [1.0, 0.38, 0.2];
const C_ORANGE: RGB = [1.0, 0.6, 0.22];
const C_SOIL: RGB = [0.62, 0.45, 0.28];
const C_CYAN: RGB = [0.45, 0.85, 1.0];
const C_SILVER: RGB = [0.82, 0.88, 1.0];

function makePool(n: number): P[] {
  return Array.from({ length: n }, () => ({ active: false, life: 0, max: 1, x: 0, y: -100, z: 0, vx: 0, vy: 0, vz: 0, grav: 0, drag: 0, cr: 1, cg: 1, cb: 1 }));
}

export function Effects() {
  const rng = useMemo(() => makeRng(20261229), []);
  const starTex = useMemo(() => makeStarTexture(), []);
  const dustTex = useMemo(() => makeSoftCircleTexture(), []);

  const stars = useRef<P[]>(makePool(MAX_STARS));
  const dust = useRef<P[]>(makePool(MAX_DUST));
  const starCur = useRef(0);
  const dustCur = useRef(0);

  const rings = useRef<RingS[]>(Array.from({ length: RING_N }, () => ({ life: 0, max: 1, x: 0, y: BED_Y + 0.07, z: 0, r0: 0.5, r1: 1.2, cr: 1, cg: 0.85, cb: 0.4 })));
  const ringCur = useRef(0);
  const ringRefs = useRef<(THREE.Mesh | null)[]>(Array.from({ length: RING_N }, () => null));
  const ringGeo = useMemo(() => new THREE.RingGeometry(0.74, 1.0, 44), []);
  const ringMats = useMemo(
    () =>
      Array.from(
        { length: RING_N },
        () => new THREE.MeshBasicMaterial({ color: "#ffe36e", transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, blending: THREE.AdditiveBlending }),
      ),
    [],
  );

  const texts = useRef<TextS[]>(Array.from({ length: TEXT_N }, () => ({ life: 0, max: 1, x: 0, y: 0, z: 0, vy: 0 })));
  const textCur = useRef(0);
  const spriteRefs = useRef<(THREE.Sprite | null)[]>(Array.from({ length: TEXT_N }, () => null));
  const textMats = useMemo(
    () => Array.from({ length: TEXT_N }, () => new THREE.SpriteMaterial({ transparent: true, depthTest: false, toneMapped: false, opacity: 0 })),
    [],
  );

  const starGeo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(MAX_STARS * 3);
    const col = new Float32Array(MAX_STARS * 3);
    for (let i = 0; i < MAX_STARS; i++) pos[i * 3 + 1] = -100;
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    return g;
  }, []);
  const dustGeo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(MAX_DUST * 3);
    const col = new Float32Array(MAX_DUST * 3);
    for (let i = 0; i < MAX_DUST; i++) pos[i * 3 + 1] = -100;
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    return g;
  }, []);
  const starMat = useMemo(
    () => new THREE.PointsMaterial({ size: 0.34, map: starTex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, toneMapped: false }),
    [starTex],
  );
  const dustMat = useMemo(
    () => new THREE.PointsMaterial({ size: 0.64, map: dustTex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, toneMapped: false, opacity: 0.85 }),
    [dustTex],
  );

  // ---- spawn helpers -----------------------------------------------------
  const spawnStars = (x: number, y: number, z: number, n: number, col: RGB, speed = 3.2, grav = 8): void => {
    for (let i = 0; i < n; i++) {
      const p = stars.current[starCur.current++ % MAX_STARS];
      const a = rng() * Math.PI * 2;
      const sp = speed * (0.4 + rng() * 0.85);
      p.active = true;
      p.max = p.life = 0.42 + rng() * 0.36;
      p.x = x + Math.cos(a) * 0.1;
      p.y = y;
      p.z = z + Math.sin(a) * 0.1;
      p.vx = Math.cos(a) * sp * 0.8;
      p.vy = sp * (0.55 + rng() * 0.75);
      p.vz = Math.sin(a) * sp * 0.55;
      p.grav = grav;
      p.drag = 1.4;
      const v = 0.85 + rng() * 0.15;
      p.cr = col[0] * v;
      p.cg = col[1] * v;
      p.cb = col[2] * v;
    }
  };
  const spawnDust = (x: number, y: number, z: number, n: number, col: RGB, speed = 1.1): void => {
    for (let i = 0; i < n; i++) {
      const p = dust.current[dustCur.current++ % MAX_DUST];
      const a = rng() * Math.PI * 2;
      p.active = true;
      p.max = p.life = 0.38 + rng() * 0.3;
      p.x = x + Math.cos(a) * 0.18;
      p.y = y;
      p.z = z + Math.sin(a) * 0.18;
      p.vx = Math.cos(a) * speed * (0.4 + rng() * 0.7);
      p.vy = (0.7 + rng() * 0.9) * speed;
      p.vz = Math.sin(a) * speed * 0.6;
      p.grav = 1.6;
      p.drag = 2.2;
      const v = 0.7 + rng() * 0.3;
      p.cr = col[0] * v;
      p.cg = col[1] * v;
      p.cb = col[2] * v;
    }
  };
  const spawnRing = (x: number, z: number, col: RGB, r0: number, r1: number, life: number): void => {
    const r = rings.current[ringCur.current++ % RING_N];
    r.life = r.max = life;
    r.x = x;
    r.z = z;
    r.y = BED_Y + 0.07;
    r.r0 = r0;
    r.r1 = r1;
    r.cr = col[0];
    r.cg = col[1];
    r.cb = col[2];
  };
  const spawnText = (text: string, x: number, y: number, z: number, color: string, big = false): void => {
    const i = textCur.current++ % TEXT_N;
    const slot = texts.current[i];
    slot.life = slot.max = big ? 0.95 : 0.8;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.vy = big ? 1.35 : 1.15;
    const m = textMats[i];
    m.map = textTexture(text, color);
    m.opacity = 1;
    m.needsUpdate = true;
  };

  // ---- fx event handling -------------------------------------------------
  const handle = (ev: FxEvent): void => {
    const x = ev.x;
    const z = ev.z;
    switch (ev.kind) {
      case "pop": {
        spawnDust(x, BED_Y + 0.22, z, 5, ev.tone === "red" ? C_ORANGE : C_SOIL, 0.9);
        if (ev.tone === "red") spawnStars(x, BED_Y + 0.55, z, 4, C_RED, 1.6, 5);
        else if (ev.tone === "gold") spawnStars(x, BED_Y + 0.55, z, 6, C_GOLD, 1.9, 5);
        break;
      }
      case "bonk": {
        spawnStars(x, BED_Y + 0.75, z, 12, C_GOLD, 3.1);
        spawnStars(x, BED_Y + 0.75, z, 4, C_WHITE, 2.4);
        spawnDust(x, BED_Y + 0.25, z, 3, C_SOIL, 0.8);
        spawnRing(x, z, C_GOLD, 0.45, 1.2, 0.3);
        if (ev.text) spawnText(ev.text, x, BED_Y + 1.45, z, "#ffe36e");
        break;
      }
      case "clang": {
        spawnStars(x, BED_Y + 0.85, z, 9, C_SILVER, 3.6, 9);
        spawnStars(x, BED_Y + 0.85, z, 6, C_GOLD, 2.8);
        spawnRing(x, z, C_SILVER, 0.45, 1.05, 0.26);
        if (ev.text) spawnText(ev.text, x, BED_Y + 1.5, z, "#e8f0ff");
        break;
      }
      case "golden": {
        spawnStars(x, BED_Y + 0.8, z, 20, C_GOLD, 4.0, 7);
        spawnStars(x, BED_Y + 0.8, z, 8, C_WHITE, 3.2, 6);
        spawnRing(x, z, C_GOLD, 0.5, 1.9, 0.45);
        spawnRing(x, z, C_WHITE, 0.3, 1.2, 0.32);
        if (ev.text) spawnText(ev.text, x, BED_Y + 1.6, z, "#ffd75e", true);
        break;
      }
      case "bomb": {
        spawnStars(x, BED_Y + 0.55, z, 22, C_RED, 4.4, 8);
        spawnStars(x, BED_Y + 0.55, z, 12, C_ORANGE, 3.4, 7);
        spawnDust(x, BED_Y + 0.35, z, 14, C_SOIL, 1.9);
        spawnRing(x, z, C_RED, 0.5, 3.4, 0.5);
        spawnRing(x, z, C_ORANGE, 0.3, 2.2, 0.36);
        spawnText(i18n.t("fx.boom"), x, BED_Y + 1.6, z, "#ff8a6a", true);
        break;
      }
      case "defuse": {
        spawnDust(x, BED_Y + 0.5, z, 8, C_CYAN, 1.3);
        spawnStars(x, BED_Y + 0.55, z, 6, C_CYAN, 2.2, 3);
        spawnRing(x, z, C_CYAN, 0.35, 1.0, 0.3);
        spawnText(i18n.t("fx.defuse"), x, BED_Y + 1.3, z, "#a8ecff");
        break;
      }
      case "miss": {
        spawnDust(x, BED_Y + 0.2, z, 4, C_SOIL, 0.7);
        break;
      }
      case "escape": {
        spawnDust(x, BED_Y + 0.2, z, 6, C_SOIL, 0.9);
        break;
      }
      case "combo": {
        spawnRing(0, 0.25, C_GOLD, 0.8, 3.2, 0.4);
        spawnText(i18n.t("fx.combo", { mult: ev.n ?? 1 }), 0, 2.55, 0.9, "#ffe36e", true);
        break;
      }
      case "frenzy": {
        spawnRing(0, 0.25, C_GOLD, 0.6, 5.2, 0.7);
        spawnRing(0, 0.25, C_WHITE, 0.3, 3.6, 0.55);
        for (let i = 0; i < 26; i++) {
          const a = rng() * Math.PI * 2;
          spawnStars(Math.cos(a) * (0.6 + rng() * 2.4), BED_Y + 0.6 + rng() * 0.6, Math.sin(a) * (0.6 + rng() * 2.4), 1, i % 3 === 0 ? C_WHITE : C_GOLD, 3.2, 4);
        }
        spawnText(i18n.t("fx.frenzy"), 0, 2.75, 0.9, "#ffd75e", true);
        break;
      }
      case "frenzyEnd": {
        spawnDust(0, BED_Y + 0.4, 0.3, 10, C_GOLD, 1.6);
        break;
      }
      case "over": {
        if (ev.tone === "gold") {
          for (let i = 0; i < 42; i++) {
            spawnStars((rng() * 2 - 1) * 3.4, BED_Y + 0.8 + rng() * 2.6, (rng() * 2 - 1) * 3.2, 1, i % 4 === 0 ? C_WHITE : C_GOLD, 2.6, 4.5);
          }
          spawnRing(0, 0.2, C_GOLD, 0.6, 5.0, 0.8);
        }
        break;
      }
      default:
        break;
    }
  };

  // ---- per frame ---------------------------------------------------------
  const tmpColor = useMemo(() => new THREE.Color(), []);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    while (fxQueue.length) handle(fxQueue.shift()!);

    const sp = starGeo.getAttribute("position") as THREE.BufferAttribute;
    const sc = starGeo.getAttribute("color") as THREE.BufferAttribute;
    for (let i = 0; i < MAX_STARS; i++) {
      const p = stars.current[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        sp.setXYZ(i, 0, -100, 0);
        continue;
      }
      p.vy -= p.grav * dt;
      const d = Math.max(0, 1 - p.drag * dt);
      p.vx *= d;
      p.vz *= d;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const f = Math.min(1, p.life / (p.max * 0.6));
      sp.setXYZ(i, p.x, p.y, p.z);
      sc.setXYZ(i, p.cr * f, p.cg * f, p.cb * f);
    }
    sp.needsUpdate = true;
    sc.needsUpdate = true;

    const dp = dustGeo.getAttribute("position") as THREE.BufferAttribute;
    const dc = dustGeo.getAttribute("color") as THREE.BufferAttribute;
    for (let i = 0; i < MAX_DUST; i++) {
      const p = dust.current[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        dp.setXYZ(i, 0, -100, 0);
        continue;
      }
      p.vy -= p.grav * dt;
      const d = Math.max(0, 1 - p.drag * dt);
      p.vx *= d;
      p.vy *= d;
      p.vz *= d;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const f = Math.min(1, p.life / (p.max * 0.5)) * 0.7;
      dp.setXYZ(i, p.x, p.y, p.z);
      dc.setXYZ(i, p.cr * f, p.cg * f, p.cb * f);
    }
    dp.needsUpdate = true;
    dc.needsUpdate = true;

    for (let i = 0; i < RING_N; i++) {
      const r = rings.current[i];
      const mesh = ringRefs.current[i];
      if (!mesh) continue;
      if (r.life <= 0) {
        mesh.visible = false;
        continue;
      }
      r.life -= dt;
      const k = 1 - Math.max(0, r.life) / r.max;
      const rad = r.r0 + (r.r1 - r.r0) * (1 - Math.pow(1 - k, 2));
      mesh.visible = true;
      mesh.position.set(r.x, r.y, r.z);
      mesh.scale.setScalar(rad);
      const m = ringMats[i];
      tmpColor.setRGB(r.cr, r.cg, r.cb);
      m.color.copy(tmpColor);
      m.opacity = Math.pow(1 - k, 1.4) * 0.85;
    }

    for (let i = 0; i < TEXT_N; i++) {
      const t = texts.current[i];
      const sprite = spriteRefs.current[i];
      if (!sprite) continue;
      if (t.life <= 0) {
        sprite.visible = false;
        continue;
      }
      t.life -= dt;
      t.y += t.vy * dt;
      t.vy *= Math.max(0, 1 - 1.6 * dt);
      const k = 1 - Math.max(0, t.life) / t.max;
      const pop = k < 0.18 ? 0.7 + (k / 0.18) * 0.45 : 1.15 - Math.min(0.15, (k - 0.18) * 0.4);
      sprite.visible = true;
      sprite.position.set(t.x, t.y, t.z);
      sprite.scale.set(2.0 * pop, 0.625 * pop, 1);
      textMats[i].opacity = Math.min(1, (t.life / t.max) * 2.4);
    }
  });

  return (
    <>
      <points geometry={starGeo} material={starMat} frustumCulled={false} />
      <points geometry={dustGeo} material={dustMat} frustumCulled={false} />
      {Array.from({ length: RING_N }, (_, i) => (
        <mesh
          key={i}
          ref={(el) => {
            ringRefs.current[i] = el;
          }}
          geometry={ringGeo}
          material={ringMats[i]}
          rotation-x={-Math.PI / 2}
          visible={false}
          renderOrder={7}
        />
      ))}
      {Array.from({ length: TEXT_N }, (_, i) => (
        <sprite
          key={`t${i}`}
          ref={(el) => {
            spriteRefs.current[i] = el;
            if (el) {
              el.material = textMats[i];
              el.visible = false;
              el.renderOrder = 20;
            }
          }}
        />
      ))}
    </>
  );
}
