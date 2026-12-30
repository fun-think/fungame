/** 连线光带：消费 session.pathQueue 的消除 / 提示事件，把 ≤ 2 次转弯的格路径变成 */
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { paddedToWorldX, paddedToWorldZ } from "../game/constants";
import type { GridPoint } from "../game/path";
import { pathQueue } from "../game/session";
import { useGameStore } from "../game/store";
import { flowTexture } from "./canvasTextures";
import { HINT_Y, PATH_Y } from "./layout";

const SLOTS = 6;
const MATCH_LIFE = 0.8;
const HINT_LIFE = 1.95;
const MAX_ORBS = 4;

interface Slot {
  group: THREE.Group;
  core: THREE.Mesh;
  glow: THREE.Mesh;
  orbs: THREE.Mesh[];
  coreMat: THREE.MeshBasicMaterial;
  glowMat: THREE.MeshBasicMaterial;
  orbMat: THREE.MeshBasicMaterial;
  flow: THREE.Texture;
  active: boolean;
  bornAt: number;
  life: number;
  kind: "match" | "hint";
}

function buildRoundedPoints(path: GridPoint[], cols: number, rows: number, radius = 0.27): { pts: THREE.Vector3[]; length: number } {
  const raw = path.map((p) => new THREE.Vector3(paddedToWorldX(p.c, cols), 0, paddedToWorldZ(p.r, rows)));
  const out: THREE.Vector3[] = [];
  const pushLine = (a: THREE.Vector3, b: THREE.Vector3) => {
    const len = a.distanceTo(b);
    const n = Math.max(1, Math.ceil(len / 0.35));
    for (let i = 1; i <= n; i++) out.push(a.clone().lerp(b, i / n));
  };
  let length = 0;
  out.push(raw[0].clone());
  for (let i = 1; i < raw.length - 1; i++) {
    const prev = raw[i - 1];
    const cur = raw[i];
    const next = raw[i + 1];
    const d1 = cur.clone().sub(prev);
    const l1 = d1.length();
    d1.normalize();
    const d2 = next.clone().sub(cur);
    const l2 = d2.length();
    d2.normalize();
    const r = Math.min(radius, l1 * 0.42, l2 * 0.42);
    const a = cur.clone().addScaledVector(d1, -r);
    const b = cur.clone().addScaledVector(d2, r);
    pushLine(out[out.length - 1], a);
    for (let k = 1; k <= 6; k++) {
      const t = k / 6;
      const p = a.clone().multiplyScalar((1 - t) * (1 - t)).addScaledVector(cur, 2 * (1 - t) * t).addScaledVector(b, t * t);
      out.push(p);
    }
  }
  pushLine(out[out.length - 1], raw[raw.length - 1]);
  for (let i = 1; i < out.length; i++) length += out[i].distanceTo(out[i - 1]);
  return { pts: out, length };
}

export function PathRibbon() {
  const rootRef = useRef<THREE.Group>(null);
  const slotsRef = useRef<Slot[]>([]);
  const cursorRef = useRef(0);
  const layoutRef = useRef(-1);

  const shared = useMemo(() => {
    const orbGeo = new THREE.IcosahedronGeometry(0.085, 1);
    return { orbGeo };
  }, []);

  const ensureSlots = (root: THREE.Group): Slot[] => {
    if (slotsRef.current.length) return slotsRef.current;
    const list: Slot[] = [];
    const baseTex = flowTexture();
    for (let i = 0; i < SLOTS; i++) {
      const group = new THREE.Group();
      group.visible = false;
      const flow = baseTex.clone();
      flow.wrapS = THREE.RepeatWrapping;
      flow.wrapT = THREE.ClampToEdgeWrapping;
      flow.needsUpdate = true;
      const coreMat = new THREE.MeshBasicMaterial({
        map: flow,
        color: new THREE.Color(2.5, 1.85, 0.75),
        transparent: true,
        opacity: 1,
        depthWrite: false,
        toneMapped: false,
      });
      const glowMat = new THREE.MeshBasicMaterial({
        map: flow,
        color: new THREE.Color(1.3, 0.85, 0.3),
        transparent: true,
        opacity: 0.36,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      });
      const orbMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(2.4, 1.8, 0.7),
        transparent: true,
        opacity: 1,
        depthWrite: false,
        toneMapped: false,
      });
      const core = new THREE.Mesh(new THREE.BufferGeometry(), coreMat);
      const glow = new THREE.Mesh(new THREE.BufferGeometry(), glowMat);
      core.frustumCulled = false;
      glow.frustumCulled = false;
      core.renderOrder = 5;
      glow.renderOrder = 4;
      group.add(glow, core);
      const orbs: THREE.Mesh[] = [];
      for (let k = 0; k < MAX_ORBS; k++) {
        const orb = new THREE.Mesh(shared.orbGeo, orbMat);
        orb.visible = false;
        orb.renderOrder = 6;
        group.add(orb);
        orbs.push(orb);
      }
      root.add(group);
      list.push({
        group,
        core,
        glow,
        orbs,
        coreMat,
        glowMat,
        orbMat,
        flow,
        active: false,
        bornAt: 0,
        life: MATCH_LIFE,
        kind: "match",
      });
    }
    slotsRef.current = list;
    return list;
  };

  useFrame((state, rawDelta) => {
    const root = rootRef.current;
    if (!root) return;
    const slots = ensureSlots(root);
    const now = state.clock.elapsedTime;
    const dt = Math.min(rawDelta, 0.05);
    const store = useGameStore.getState();
    const { cols, rows } = store;

    // 换层 / 重开：清空上一关残留的连线光带
    if (layoutRef.current !== store.layoutVersion) {
      layoutRef.current = store.layoutVersion;
      pathQueue.length = 0;
      for (const slot of slots) {
        slot.active = false;
        slot.group.visible = false;
      }
    }

    // 消费新的连线事件
    while (pathQueue.length) {
      const ev = pathQueue.shift()!;
      let path = ev.path;
      // 极端情况下（切层瞬间）路径坐标超出当前棋盘：跳过
      const maxR = path.reduce((m, p) => Math.max(m, p.r), 0);
      const maxC = path.reduce((m, p) => Math.max(m, p.c), 0);
      if (maxR > rows + 1 || maxC > cols + 1) {
        path = [];
      }
      if (!path.length) continue;
      const slot = slots[cursorRef.current % SLOTS];
      cursorRef.current += 1;
      const isHint = ev.type === "hint";
      const y = isHint ? HINT_Y : PATH_Y;
      const { pts, length } = buildRoundedPoints(path, cols, rows, isHint ? 0.24 : 0.28);
      const worldPts = pts.map((p) => new THREE.Vector3(p.x, y, p.z));
      const curve = new THREE.CatmullRomCurve3(worldPts, false, "centripetal", 0.5);
      const segments = Math.max(32, Math.round(length * 14));
      slot.core.geometry.dispose();
      slot.glow.geometry.dispose();
      slot.core.geometry = new THREE.TubeGeometry(curve, segments, isHint ? 0.05 : 0.064, 7, false);
      slot.glow.geometry = new THREE.TubeGeometry(curve, segments, isHint ? 0.125 : 0.168, 8, false);
      slot.flow.repeat.set(Math.max(1, length * 0.42), 1);
      slot.flow.offset.set(0, 0);
      if (isHint) {
        slot.coreMat.color.setRGB(0.42, 1.85, 2.5);
        slot.glowMat.color.setRGB(0.13, 0.85, 1.32);
        slot.orbMat.color.setRGB(0.45, 1.95, 2.5);
      } else {
        slot.coreMat.color.setRGB(2.65, 1.78, 0.55);
        slot.glowMat.color.setRGB(1.35, 0.78, 0.22);
        slot.orbMat.color.setRGB(2.45, 1.65, 0.55);
      }
      // 拐点与两端光珠
      let oi = 0;
      for (let i = 0; i < path.length && oi < MAX_ORBS; i++) {
        const orb = slot.orbs[oi++];
        orb.visible = true;
        orb.position.set(paddedToWorldX(path[i].c, cols), y, paddedToWorldZ(path[i].r, rows));
        orb.scale.setScalar(i === 0 || i === path.length - 1 ? 1.25 : 0.95);
      }
      for (; oi < MAX_ORBS; oi++) slot.orbs[oi].visible = false;
      slot.active = true;
      slot.bornAt = now;
      slot.life = isHint ? HINT_LIFE : MATCH_LIFE;
      slot.kind = ev.type;
      slot.group.visible = true;
    }

    // 动画：流光移动、淡入淡出、光珠脉冲
    for (const slot of slots) {
      if (!slot.active) {
        slot.group.visible = false;
        continue;
      }
      const age = now - slot.bornAt;
      if (age >= slot.life) {
        slot.active = false;
        slot.group.visible = false;
        continue;
      }
      const t = age / slot.life;
      const fadeIn = Math.min(1, age / 0.06);
      const fadeOut = 1 - Math.max(0, Math.min(1, (t - 0.55) / 0.45));
      const alpha = fadeIn * fadeOut;
      slot.coreMat.opacity = alpha;
      slot.glowMat.opacity = (slot.kind === "hint" ? 0.32 : 0.4) * alpha * (0.86 + 0.14 * Math.sin(now * 16));
      slot.orbMat.opacity = alpha;
      slot.flow.offset.x -= dt * (slot.kind === "hint" ? 0.7 : 1.3);
      const pulse = 1 + 0.08 * Math.sin(now * 15);
      slot.glow.scale.set(pulse, 1, pulse);
      for (const orb of slot.orbs) {
        if (!orb.visible) continue;
        orb.rotation.y += dt * 2.4;
        orb.rotation.x += dt * 1.1;
      }
      if (slot.kind === "hint") {
        slot.group.position.y = Math.sin(now * 6) * 0.02;
      }
    }
  });

  return <group ref={rootRef} />;
}
