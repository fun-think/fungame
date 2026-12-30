/** 珍宝棋子渲染：按格池化管理 GLB 克隆，逐帧直接读取引擎 / 会话状态驱动动画 */
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { BLOCKED_TTL, CELL, RELICS, cellToWorldX, cellToWorldZ } from "../game/constants";
import { clearPointerHover, hoveredCell, setPointerHover } from "../game/hover";
import { mulberry32, makeBoard, type Board } from "../game/path";
import { getEngine, pickCell } from "../game/session";
import { useGameStore } from "../game/store";
import { useRelicAssets, type RelicAssets } from "./assets";
import { ringTexture } from "./canvasTextures";
import { LOW_QUALITY, RING_Y, TILE_BASE_Y } from "./layout";

const MAX_COLS = 12;
const MAX_ROWS = 8;
/** 透明拾取平面高度：棋子中段（与 App 的 cellScreen 投影保持同一高度）。 */
const PICK_Y = 0.5;
/** 窄身珍宝（玉玺 / 算盘等）在格内略微放大，视觉体量更均衡。 */
const KIND_SCALE = [1.0, 1.08, 1.05, 1.05, 1.06, 1.1, 1.3, 1.06, 1.25, 1.08];

const POP_DUR = 0.44;
const SPAWN_DUR = 0.5;
const SWAP_DUR = 0.4;

export const MENU_COLS = 8;
export const MENU_ROWS = 6;
/** 主菜单背后的展示棋盘（固定种子，十种珍宝全部出现）。 */
export const MENU_BOARD: Board = makeBoard(MENU_ROWS, MENU_COLS, 10, mulberry32(8801));

type RingMode = "none" | "hover" | "selected" | "hint" | "blocked";
type PhaseState = "gone" | "idle" | "pop";

interface Entry {
  r: number;
  c: number;
  holder: THREE.Group;
  tile: THREE.Group;
  ring: THREE.Mesh;
  model: THREE.Group | null;
  modelKind: number;
  kind: number;
  occupied: boolean;
  phase: PhaseState;
  popT: number;
  bornAt: number;
  delay: number;
  swapT: number;
  ringMode: RingMode;
  popYaw: number;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const u = t - 1;
  return 1 + c3 * u * u * u + c1 * u * u;
}

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

export function TileField() {
  const assets = useRelicAssets();
  const rootRef = useRef<THREE.Group>(null);

  const entriesRef = useRef<(Entry | null)[]>(new Array(MAX_ROWS * MAX_COLS).fill(null));
  const entries = entriesRef.current;
  const sourceRef = useRef<unknown>(undefined);
  const layoutRef = useRef(-1);
  const nowRef = useRef(0);

  const shared = useMemo(() => {
    const ringGeo = new THREE.PlaneGeometry(1.0, 1.0);
    const ringTex = ringTexture();
    const mk = (color: string, opacity: number, hdr = 1.6) =>
      new THREE.MeshBasicMaterial({
        map: ringTex,
        color: new THREE.Color(color).multiplyScalar(hdr),
        transparent: true,
        opacity,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
        side: THREE.DoubleSide,
      });
    const ringMats: Record<Exclude<RingMode, "none">, THREE.MeshBasicMaterial> = {
      hover: mk("#fff0c8", 0.5, 1.1),
      selected: mk("#ffd166", 1.0, 2.2),
      hint: mk("#66ecff", 0.95, 1.9),
      blocked: mk("#ff6a57", 0.95, 1.9),
    };
    return { ringGeo, ringMats };
  }, []);

  const assetsRef = useRef<RelicAssets>(assets);
  assetsRef.current = assets;

  const attachModel = (entry: Entry, kind: number) => {
    const template = assetsRef.current.relics[Math.max(0, Math.min(RELICS.length - 1, kind))];
    if (!template) return;
    if (entry.model) entry.tile.remove(entry.model);
    const model = template.clone(true);
    model.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.castShadow = !LOW_QUALITY;
        o.receiveShadow = true;
      }
    });
    model.scale.setScalar(KIND_SCALE[kind] ?? 1);
    entry.model = model;
    entry.modelKind = kind;
    entry.tile.add(model);
  };

  useFrame((state, rawDelta) => {
    const root = rootRef.current;
    if (!root) return;
    const now = state.clock.elapsedTime;
    const dt = Math.min(rawDelta, 0.05);
    nowRef.current = now;

    const store = useGameStore.getState();
    const engine = getEngine();
    const menu = store.phase === "menu" || !engine;
    const cols = menu ? MENU_COLS : engine!.cols;
    const rows = menu ? MENU_ROWS : engine!.rows;

    // 换层 / 重开 / 菜单 ↔ 对局：清空所有占位（保留对象池，重新入场）
    const source: unknown = menu ? "menu" : engine;
    const layout = menu ? -1 : engine!.layoutVersion;
    if (sourceRef.current !== source || layoutRef.current !== layout) {
      sourceRef.current = source;
      layoutRef.current = layout;
      for (const e of entries) {
        if (!e) continue;
        e.phase = "gone";
        e.occupied = false;
        e.popT = 0;
        e.swapT = 0;
        e.ringMode = "none";
        e.holder.visible = false;
      }
    }

    const board: Board | null = menu ? MENU_BOARD : engine!.board;

    // 1) 同步逻辑棋盘 → 对象池
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const kind = board![r][c];
        const idx = r * MAX_COLS + c;
        let e = entries[idx];
        if (kind < 0) {
          if (e && e.occupied) {
            e.occupied = false;
            e.phase = "pop";
            e.popT = 0;
            e.popYaw = 0;
            e.ringMode = "none";
          }
          continue;
        }
        if (!e) {
          const holder = new THREE.Group();
          holder.position.set(cellToWorldX(c, cols), TILE_BASE_Y, cellToWorldZ(r, rows));
          const ring = new THREE.Mesh(shared.ringGeo, shared.ringMats.hover);
          ring.rotation.x = -Math.PI / 2;
          ring.position.y = RING_Y - TILE_BASE_Y;
          ring.visible = false;
          ring.renderOrder = 3;
          holder.add(ring);
          const tile = new THREE.Group();
          holder.add(tile);
          root.add(holder);
          e = {
            r,
            c,
            holder,
            tile,
            ring,
            model: null,
            modelKind: -1,
            kind,
            occupied: true,
            phase: "idle",
            popT: 0,
            bornAt: now,
            delay: (r + c) * 0.02 + (idx % 5) * 0.014,
            swapT: 0,
            ringMode: "none",
            popYaw: 0,
          };
          entries[idx] = e;
          attachModel(e, kind);
          e.holder.visible = true;
        } else if (!e.occupied) {
          e.occupied = true;
          e.kind = kind;
          e.phase = "idle";
          e.popT = 0;
          e.swapT = 0;
          e.ringMode = "none";
          e.bornAt = now;
          e.delay = (r + c) * 0.02 + (idx % 5) * 0.014;
          if (e.modelKind !== kind) attachModel(e, kind);
          e.holder.visible = true;
        } else if (e.kind !== kind) {
          // 洗牌后同一格换了珍宝：翻转换牌
          e.kind = kind;
          attachModel(e, kind);
          e.swapT = SWAP_DUR;
        }
      }
    }

    // 2) 交互状态（仅对局进行时可悬停 / 选中 / 提示）
    const playing = !menu && store.phase === "playing" && engine!.intermission <= 0;
    const hover = playing ? hoveredCell(rows, cols) : null;
    const sel = playing ? engine!.selected : null;
    const hint = playing ? engine!.hintState : null;
    const blocked = playing ? engine!.blocked : null;
    const baseY = menu ? 0 : 0.008;

    // 3) 逐帧动画
    for (const e of entries) {
      if (!e) continue;
      if (e.phase === "gone") {
        e.holder.visible = false;
        continue;
      }
      const bx = cellToWorldX(e.c, cols);
      const bz = cellToWorldZ(e.r, rows);
      e.holder.position.z = bz;
      e.holder.rotation.set(0, 0, 0);
      e.holder.visible = true;

      if (e.phase === "pop") {
        e.popT += dt;
        const t = Math.min(1, e.popT / POP_DUR);
        if (t >= 1) {
          e.phase = "gone";
          e.holder.visible = false;
          continue;
        }
        e.ring.visible = false;
        e.holder.position.x = bx;
        e.tile.visible = true;
        const rise = 0.95 * easeOutCubic(t);
        const grow = 1 + 0.32 * smoothstep(0, 0.35, t);
        const shrink = 1 - smoothstep(0.38, 1, t);
        const s = Math.max(0.001, grow * shrink);
        e.popYaw += dt * 10;
        e.tile.position.set(0, rise, 0);
        e.tile.rotation.set(0, e.popYaw, 0.12 * t);
        e.tile.scale.setScalar(s);
        continue;
      }

      // idle
      const tSpawn = now - e.bornAt - e.delay;
      const spawnU = Math.max(0, Math.min(1, tSpawn / SPAWN_DUR));
      e.tile.visible = spawnU > 0;
      let x = bx;
      let lift = 0;
      let scale = 1;
      let yaw = 0;
      let roll = 0;
      let ringMode: RingMode = "none";
      let ringScale = 1;
      let ringYaw = 0;

      if (menu) {
        // 菜单展示：轻微呼吸与左右摇摆
        lift = 0.015 * Math.sin(now * 1.2 + e.r * 0.7 + e.c * 0.55);
        yaw = Math.sin(now * 0.7 + e.r * 0.5 + e.c * 0.38) * 0.16;
      } else if (blocked && ((blocked.a.r === e.r && blocked.a.c === e.c) || (blocked.b.r === e.r && blocked.b.c === e.c))) {
        const k = Math.max(0, Math.min(1, blocked.ttl / BLOCKED_TTL));
        const env = Math.sin(k * Math.PI);
        x += Math.sin(now * 74) * 0.085 * env;
        roll = Math.sin(now * 62) * 0.13 * env;
        lift = 0.05 * env;
        ringMode = "blocked";
        ringScale = 1.0 + 0.04 * Math.sin(now * 20);
      } else if (sel && sel.r === e.r && sel.c === e.c) {
        lift = 0.34 + Math.sin(now * 3.4) * 0.035;
        scale = 1.12;
        yaw = now * 1.7 + e.r * 1.3 + e.c * 0.9;
        ringMode = "selected";
        ringScale = 1.02 + 0.05 * Math.sin(now * 6);
        ringYaw = now * 1.1;
      } else if (hint && ((hint.a.r === e.r && hint.a.c === e.c) || (hint.b.r === e.r && hint.b.c === e.c))) {
        lift = 0.19 + Math.sin(now * 8.5) * 0.05;
        scale = 1.075;
        yaw = Math.sin(now * 3.2) * 0.25;
        ringMode = "hint";
        ringScale = 0.98 + 0.07 * Math.sin(now * 9.5);
        ringYaw = -now * 0.9;
      } else if (hover && hover.r === e.r && hover.c === e.c && engine!.board[e.r][e.c] >= 0) {
        lift = 0.09;
        scale = 1.055;
        ringMode = "hover";
        ringScale = 0.94;
        ringYaw = now * 0.35;
      }

      // 洗牌翻转
      let swapHop = 0;
      if (e.swapT > 0) {
        e.swapT = Math.max(0, e.swapT - dt);
        const u = 1 - e.swapT / SWAP_DUR;
        yaw += (1 - easeOutCubic(u)) * Math.PI * 2;
        swapHop = Math.sin(u * Math.PI) * 0.3;
        ringMode = "none";
      }

      // 入场：从上方掉落 + 展开回弹
      const drop = (1 - easeOutCubic(spawnU)) * 1.8;
      const spawnScale = spawnU < 1 ? Math.max(0.001, easeOutBack(spawnU)) : 1;
      const bob = baseY * Math.sin(now * 1.5 + e.r * 1.9 + e.c * 2.7);

      e.holder.position.x = x;
      e.tile.position.set(0, lift + swapHop + drop + bob, 0);
      e.tile.rotation.set(0, yaw - (1 - spawnU) * Math.PI * 0.85, roll);
      e.tile.scale.setScalar(Math.max(0.001, scale * spawnScale));

      // 光环
      const showRing = ringMode !== "none" && spawnU >= 1 && e.swapT <= 0;
      e.ring.visible = showRing;
      if (showRing && ringMode !== "none") {
        e.ring.material = shared.ringMats[ringMode];
        e.ring.scale.setScalar(ringScale);
        e.ring.rotation.z = ringYaw;
        e.ring.position.x = x - bx;
      }
      e.ringMode = ringMode;
    }
  });

  // 透明拾取平面（棋盘上方）：悬停 → 高亮；按下 → 选中 / 消除
  const cellFromPoint = (px: number, pz: number): { r: number; c: number } | null => {
    const s = useGameStore.getState();
    if (s.phase !== "playing") return null;
    const { cols, rows } = s;
    const c = Math.round(px / CELL + (cols - 1) / 2);
    const r = Math.round(pz / CELL + (rows - 1) / 2);
    if (c < 0 || c >= cols || r < 0 || r >= rows) return null;
    return { r, c };
  };

  const onMove = (ev: ThreeEvent<PointerEvent>) => {
    const s = useGameStore.getState();
    if (s.phase !== "playing") return;
    const cell = cellFromPoint(ev.point.x, ev.point.z);
    if (cell) setPointerHover(cell.r, cell.c);
    else clearPointerHover();
  };

  const onDown = (ev: ThreeEvent<PointerEvent>) => {
    const s = useGameStore.getState();
    if (s.phase !== "playing") return;
    if (ev.button !== 0 && ev.pointerType === "mouse") return;
    ev.stopPropagation();
    const cell = cellFromPoint(ev.point.x, ev.point.z);
    if (!cell) {
      // 点棋盘外：取消选中
      const engine = getEngine();
      if (engine?.selected) pickCell(-1, -1);
      return;
    }
    setPointerHover(cell.r, cell.c);
    pickCell(cell.r, cell.c);
  };

  const onLeave = () => {
    clearPointerHover();
  };

  return (
    <group>
      <group ref={rootRef} />
      <PointerPlane onMove={onMove} onDown={onDown} onLeave={onLeave} />
    </group>
  );
}

/** 独立的拾取平面组件：尺寸随当前棋盘（对局时由 store 提供，菜单时展示盘尺寸）变化。 */
function PointerPlane({
  onMove,
  onDown,
  onLeave,
}: {
  onMove: (e: ThreeEvent<PointerEvent>) => void;
  onDown: (e: ThreeEvent<PointerEvent>) => void;
  onLeave: () => void;
}) {
  const phase = useGameStore((s) => s.phase);
  const scols = useGameStore((s) => s.cols);
  const srows = useGameStore((s) => s.rows);
  const c = phase === "menu" ? MENU_COLS : scols;
  const r = phase === "menu" ? MENU_ROWS : srows;
  return (
    <mesh
      position={[0, PICK_Y, 0]}
      rotation-x={-Math.PI / 2}
      onPointerMove={onMove}
      onPointerDown={onDown}
      onPointerLeave={onLeave}
    >
      <planeGeometry args={[c * CELL, r * CELL]} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} />
    </mesh>
  );
}
