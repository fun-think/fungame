/** 2.5D 粒子特效：金币 / 踩怪 / 碎砖 / 变大 / 过关彩带 / 漂浮分数文字。事件来自引擎 fx 队列。 */
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { FxEvent } from "../game/engine";
import { i18n } from "../game/i18n";
import { getEngine } from "../game/session";
import { makeStarTexture } from "./canvasTextures";

const MAX_P = 700;
const RING_COUNT = 8;
const TEXT_COUNT = 8;

interface Particle {
  active: boolean;
  life: number;
  max: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  g: number;
  drag: number;
  r: number;
  gr: number;
  b: number;
  wobble: number;
}

interface RingState {
  life: number;
  max: number;
  scale: number;
  x: number;
  y: number;
}

interface TextState {
  life: number;
  max: number;
  x: number;
  y: number;
  sprite: THREE.Sprite | null;
}

const FONT_STACK = "'Arial Black', 'PingFang SC', 'Microsoft YaHei', system-ui, sans-serif";

/** 按画布宽度自适应字号：英文文案更长时不至于被裁切 */
function fitFont(ctx: CanvasRenderingContext2D, text: string, size: number, maxWidth: number): void {
  ctx.font = `900 ${size}px ${FONT_STACK}`;
  const width = ctx.measureText(text).width;
  if (width > maxWidth) {
    ctx.font = `900 ${Math.max(26, Math.floor((size * maxWidth) / width))}px ${FONT_STACK}`;
  }
}

const textCache = new Map<string, THREE.CanvasTexture>();
function textTexture(text: string, color: string): THREE.CanvasTexture {
  const key = text + "|" + color;
  const hit = textCache.get(key);
  if (hit) return hit;
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext("2d")!;
  fitFont(ctx, text, 78, 224);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineWidth = 18;
  ctx.strokeStyle = "rgba(30,18,6,0.9)";
  ctx.strokeText(text, 128, 66);
  ctx.fillStyle = color;
  ctx.fillText(text, 128, 66);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  textCache.set(key, t);
  return t;
}

const TONE_COLOR: Record<string, string> = { gold: "#ffe36e", red: "#ff8f80", cyan: "#8fe8ff" };

export function Effects() {
  const points = useRef<THREE.Points>(null);
  const ringRefs = useRef<(THREE.Mesh | null)[]>([]);
  const rings = useRef<RingState[]>(Array.from({ length: RING_COUNT }, () => ({ life: 0, max: 1, scale: 1, x: 0, y: 0 })));
  const ringMats = useMemo(
    () =>
      Array.from({ length: RING_COUNT }, () => new THREE.MeshBasicMaterial({ color: "#ffe36e", transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })),
    [],
  );
  const ringGeo = useMemo(() => new THREE.RingGeometry(0.78, 1.0, 36), []);
  const starTex = useMemo(() => makeStarTexture(), []);
  const pointsMat = useMemo(
    () =>
      new THREE.PointsMaterial({
        size: 0.24,
        map: starTex,
        vertexColors: true,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        sizeAttenuation: true,
        toneMapped: false,
      }),
    [starTex],
  );
  const texts = useRef<TextState[]>(Array.from({ length: TEXT_COUNT }, () => ({ life: 0, max: 1, x: 0, y: 0, sprite: null })));
  const textCursor = useRef(0);

  const geom = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(MAX_P * 3);
    const col = new Float32Array(MAX_P * 3);
    for (let i = 0; i < MAX_P; i++) pos[i * 3 + 1] = -100;
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    return g;
  }, []);

  const pool = useRef<Particle[]>(
    Array.from({ length: MAX_P }, () => ({ active: false, life: 0, max: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, g: 0, drag: 0, r: 1, gr: 1, b: 1, wobble: 0 })),
  );
  const cursor = useRef(0);
  const ringCursor = useRef(0);

  useEffect(
    () => () => {
      geom.dispose();
      ringGeo.dispose();
      ringMats.forEach((m) => m.dispose());
      pointsMat.dispose();
      starTex.dispose();
      for (const t of textCache.values()) t.dispose();
      textCache.clear();
    },
    [geom, ringGeo, ringMats, pointsMat, starTex],
  );

  const spawn = (p: Partial<Particle>): void => {
    const i = cursor.current;
    cursor.current = (cursor.current + 1) % MAX_P;
    Object.assign(pool.current[i], {
      active: true, life: 0, max: 0.7, x: 0, y: 0, z: 0.3, vx: 0, vy: 0, vz: 0, g: 9, drag: 1.2, r: 1, gr: 0.9, b: 0.5, wobble: 0,
      ...p,
    });
  };

  const ring = (x: number, y: number, color: string, scale: number, max: number): void => {
    const i = ringCursor.current;
    ringCursor.current = (ringCursor.current + 1) % RING_COUNT;
    const r = rings.current[i];
    r.life = max;
    r.max = max;
    r.scale = scale;
    r.x = x;
    r.y = y;
    ringMats[i].color.set(color);
  };

  const showText = (text: string, x: number, y: number, color: string): void => {
    const slot = textCursor.current;
    textCursor.current = (textCursor.current + 1) % TEXT_COUNT;
    const t = texts.current[slot];
    const sprite = t.sprite;
    if (!sprite) return;
    const mat = sprite.material as THREE.SpriteMaterial;
    mat.map = textTexture(text, color);
    mat.needsUpdate = true;
    t.life = 0.95;
    t.max = 0.95;
    t.x = x;
    t.y = y;
    sprite.position.set(x, y, 0.8);
    sprite.visible = true;
  };

  const burst = (ev: FxEvent): void => {
    const { x, y } = ev;
    switch (ev.kind) {
      case "coin":
        ring(x, y, "#ffe36e", 0.7, 0.35);
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2;
          spawn({ x, y, vx: Math.cos(a) * 2.2, vy: Math.sin(a) * 2.2 + 1.2, g: 5, drag: 2.2, max: 0.42, r: 1, gr: 0.85, b: 0.3 });
        }
        break;
      case "stomp": {
        ring(x, y, "#fff3c4", 1.1, 0.3);
        for (let i = 0; i < 12; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 1.5 + Math.random() * 2.6;
          spawn({ x, y, vx: Math.cos(a) * sp, vy: Math.abs(Math.sin(a)) * sp + 1.2, g: 7, drag: 1.8, max: 0.45 + Math.random() * 0.25, r: 1, gr: 0.88, b: 0.45 });
        }
        break;
      }
      case "bump":
        for (let i = 0; i < 6; i++) {
          spawn({
            x: x + (Math.random() - 0.5) * 0.6, y: y - 0.1, vx: (Math.random() - 0.5) * 1.6, vy: 1 + Math.random() * 1.6,
            g: 5, drag: 2, max: 0.35, r: 0.95, gr: 0.9, b: 0.75,
          });
        }
        break;
      case "break": {
        const n = ev.n ?? 10;
        ring(x, y, "#ffd9a0", 0.9, 0.3);
        for (let i = 0; i < n * 2; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 2 + Math.random() * 3.2;
          spawn({
            x: x + (Math.random() - 0.5) * 0.6, y: y + (Math.random() - 0.5) * 0.6, vx: Math.cos(a) * sp, vy: Math.abs(Math.sin(a)) * sp + 2.2,
            g: 14, drag: 0.4, max: 0.7 + Math.random() * 0.3, r: 0.95, gr: 0.48, b: 0.24, wobble: 6 + Math.random() * 6,
          });
        }
        break;
      }
      case "powerup":
        ring(x, y, ev.tone === "gold" ? "#ffe36e" : "#ff9d6e", 2.2, 0.55);
        ring(x, y, "#ffffff", 1.2, 0.4);
        for (let i = 0; i < 22; i++) {
          const a = (i / 22) * Math.PI * 2;
          const sp = 2 + Math.random() * 3;
          spawn({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp + 1.5, g: 4, drag: 1.8, max: 0.6 + Math.random() * 0.35, r: 1, gr: 0.85, b: 0.4 });
        }
        break;
      case "kick": {
        const dir = ev.dir ?? 1;
        ring(x, y, "#bfe9ff", 0.8, 0.28);
        for (let i = 0; i < 10; i++) {
          spawn({ x, y, vx: dir * (1.5 + Math.random() * 3), vy: (Math.random() - 0.3) * 2.6, g: 5, drag: 1.6, max: 0.4, r: 0.75, gr: 0.92, b: 1 });
        }
        break;
      }
      case "hurt":
      case "die":
        ring(x, y, "#ff7a6e", 1.6, 0.45);
        for (let i = 0; i < 14; i++) {
          const a = Math.random() * Math.PI * 2;
          spawn({ x, y, vx: Math.cos(a) * (1.5 + Math.random() * 2.5), vy: Math.abs(Math.sin(a)) * 3 + 0.5, g: 7, drag: 1.5, max: 0.5, r: 1, gr: 0.42, b: 0.34 });
        }
        break;
      case "spring":
        ring(x, y, ev.big ? "#9df0ff" : "#e7f7ff", ev.big ? 1.2 : 0.5, ev.big ? 0.4 : 0.22);
        if (ev.big) {
          for (let i = 0; i < 8; i++) spawn({ x: x + (Math.random() - 0.5) * 0.6, y, vx: (Math.random() - 0.5) * 1.2, vy: 2 + Math.random() * 2.4, g: 3, drag: 1.6, max: 0.45, r: 0.8, gr: 0.96, b: 1 });
        }
        break;
      case "flag": {
        ring(x, y, "#ffe36e", 3, 0.7);
        ring(x, y, "#ff7a6e", 2, 0.5);
        const colors: [number, number, number][] = [[1, 0.85, 0.35], [0.95, 0.32, 0.28], [1, 0.96, 0.86], [0.45, 0.9, 0.65], [0.5, 0.85, 1], [1, 0.55, 0.75]];
        for (let i = 0; i < 90; i++) {
          const c = colors[i % colors.length];
          const a = Math.random() * Math.PI * 2;
          spawn({
            x: x + (Math.random() - 0.5) * 1.2, y: y - Math.random() * 1.0, vx: Math.cos(a) * (2 + Math.random() * 4), vy: 5 + Math.random() * 5,
            g: 6.5, drag: 0.9, max: 1.8 + Math.random() * 1.2, r: c[0], gr: c[1], b: c[2], wobble: 4 + Math.random() * 5, z: 0.2 + Math.random() * 0.6,
          });
        }
        break;
      }
      case "checkpoint":
        ring(x, y + 0.2, "#8fe8ff", 1.8, 0.5);
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * Math.PI * 2;
          spawn({ x, y: y + 1.2, vx: Math.cos(a) * 1.6, vy: 1.5 + Math.sin(a) * 1.2, g: 2.5, drag: 1.6, max: 0.6, r: 0.55, gr: 0.9, b: 1 });
        }
        break;
      case "oneup":
        ring(x, y, "#6cf08e", 1.4, 0.45);
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * Math.PI * 2;
          spawn({ x, y, vx: Math.cos(a) * 2.4, vy: Math.sin(a) * 2.4 + 1.5, g: 4, drag: 1.8, max: 0.6, r: 0.45, gr: 1, b: 0.55 });
        }
        break;
      case "pop":
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2;
          spawn({ x, y, vx: Math.cos(a) * 2, vy: Math.sin(a) * 2 + 1, g: 4, drag: 2, max: 0.35, r: 1, gr: 0.97, b: 0.85 });
        }
        break;
      case "text":
        showText(ev.textKey ? i18n.t(ev.textKey) : ev.text ?? "", x, y, TONE_COLOR[ev.tone ?? "gold"] ?? "#ffe36e");
        break;
    }
  };

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const e = getEngine();
    if (e) {
      for (const ev of e.drainFx()) burst(ev);
    }

    // particles
    const pos = geom.getAttribute("position") as THREE.BufferAttribute;
    const col = geom.getAttribute("color") as THREE.BufferAttribute;
    const pa = pos.array as Float32Array;
    const ca = col.array as Float32Array;
    const pl = pool.current;
    for (let i = 0; i < MAX_P; i++) {
      const p = pl[i];
      if (!p.active) {
        pa[i * 3 + 1] = -100;
        continue;
      }
      p.life += dt;
      if (p.life >= p.max) {
        p.active = false;
        pa[i * 3 + 1] = -100;
        continue;
      }
      p.vy -= p.g * dt;
      const d = Math.exp(-p.drag * dt);
      p.vx *= d;
      p.vz *= d;
      if (p.wobble) p.vx += Math.sin(p.life * p.wobble + i) * 0.6 * dt * 10;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const k = 1 - p.life / p.max;
      const fade = Math.min(1, k * 2.6);
      pa[i * 3] = p.x;
      pa[i * 3 + 1] = p.y;
      pa[i * 3 + 2] = p.z;
      ca[i * 3] = p.r * fade;
      ca[i * 3 + 1] = p.gr * fade;
      ca[i * 3 + 2] = p.b * fade;
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;

    // rings
    for (let i = 0; i < RING_COUNT; i++) {
      const r = rings.current[i];
      const mesh = ringRefs.current[i];
      if (!mesh) continue;
      if (r.life > 0) {
        r.life = Math.max(0, r.life - dt);
        const t = 1 - r.life / r.max;
        const s = 0.1 + r.scale * (1 - Math.pow(1 - t, 2.4));
        mesh.position.set(r.x, r.y, 0.35);
        mesh.scale.set(s, s, 1);
        ringMats[i].opacity = Math.max(0, (1 - t) * 0.85);
        mesh.visible = true;
      } else if (mesh.visible) {
        mesh.visible = false;
      }
    }

    // text sprites
    for (const t of texts.current) {
      const sp = t.sprite;
      if (!sp) continue;
      if (t.life > 0) {
        t.life = Math.max(0, t.life - dt);
        const k = t.life / t.max;
        sp.position.set(t.x, t.y + (1 - k) * 1.1, 0.8);
        const sc = 0.85 + (1 - k) * 0.25;
        sp.scale.set(sc, sc * 0.5, 1);
        (sp.material as THREE.SpriteMaterial).opacity = Math.min(1, k * 2.4);
      } else if (sp.visible) {
        sp.visible = false;
      }
    }
  });

  return (
    <group>
      <points ref={points} geometry={geom} material={pointsMat} frustumCulled={false} />
      {ringMats.map((mat, i) => (
        <mesh
          key={i}
          ref={(m) => {
            ringRefs.current[i] = m;
          }}
          geometry={ringGeo}
          material={mat}
          visible={false}
          renderOrder={3}
        />
      ))}
      {Array.from({ length: TEXT_COUNT }, (_, i) => (
        <sprite
          key={i}
          ref={(sp) => {
            if (sp) texts.current[i].sprite = sp as THREE.Sprite;
          }}
          visible={false}
        >
          <spriteMaterial transparent depthWrite={false} toneMapped={false} />
        </sprite>
      ))}
    </group>
  );
}
