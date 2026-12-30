import { useEffect, useLayoutEffect, useRef, useState } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import type { LevelItem } from "../game/rooms";
import { trayScale, traySlotPosition } from "../game/layout";
import { ItemModel } from "./items/ItemModels";

export type ItemMode = "board" | "tray" | "pop";

export interface ItemViewProps {
  item: LevelItem;
  mode: ItemMode;
  /** tray / pop 模式下所在的托盘槽位 */
  trayIndex: number;
  /** 是否可被拾取（没被压住且仍在场） */
  accessible: boolean;
  /** 被压住提示高亮 */
  hinted: boolean;
  /** 点到被压住的物品时触发抖动（nonce 变化即触发） */
  pulseNonce: number;
  onPick: (id: string) => void;
  onPopDone: (id: string) => void;
}

interface Target {
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
  scale: number;
  mode: ItemMode;
}

const FLY_PICK_DURATION = 0.4;
const FLY_CLEAR_DURATION = 0.36;
const POP_DURATION = 0.42;
const SLIDE_DURATION = 0.2;

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function easeInCubic(t: number): number {
  return t * t * t;
}

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function computeTarget(item: LevelItem, mode: ItemMode, trayIndex: number): Target {
  if (mode === "board") {
    const pos = new THREE.Vector3(item.x, item.y, item.z);
    const quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, item.rotY, 0));
    return { pos, quat, scale: 1, mode };
  }
  const [x, y, z] = traySlotPosition(trayIndex);
  return { pos: new THREE.Vector3(x, y, z), quat: new THREE.Quaternion(), scale: trayScale(item.kind), mode };
}

export function ItemView({
  item,
  mode,
  trayIndex,
  accessible,
  hinted,
  pulseNonce,
  onPick,
  onPopDone,
}: ItemViewProps) {
  const groupRef = useRef<THREE.Group>(null);
  const innerRef = useRef<THREE.Group>(null);
  const gl = useThree((state) => state.gl);

  const [hovered, setHovered] = useState(false);

  const cur = useRef({
    pos: new THREE.Vector3(),
    quat: new THREE.Quaternion(),
    scale: 1,
    initialized: false,
  });
  const tween = useRef({
    fromPos: new THREE.Vector3(),
    toPos: new THREE.Vector3(),
    fromQuat: new THREE.Quaternion(),
    toQuat: new THREE.Quaternion(),
    fromScale: 1,
    toScale: 1,
    t: 1,
    dur: 0.3,
    arc: 0,
  });
  const prevTarget = useRef<Target | null>(null);
  const pop = useRef({ active: false, t: 0, done: false });
  const hoverAnim = useRef({ lift: 0, scale: 1 });
  const hintAnim = useRef(0);
  const shake = useRef({ active: false, start: 0 });

  const dimmed = mode === "board" && !accessible;

  // 布局效果：计算目标变换并配置补间
  useLayoutEffect(() => {
    const c = cur.current;
    const t = tween.current;
    const target = computeTarget(item, mode, trayIndex);
    const prev = prevTarget.current;

    if (!prev || !c.initialized) {
      c.pos.copy(target.pos);
      c.quat.copy(target.quat);
      c.scale = target.scale;
      c.initialized = true;
      t.fromPos.copy(target.pos);
      t.toPos.copy(target.pos);
      t.fromQuat.copy(target.quat);
      t.toQuat.copy(target.quat);
      t.fromScale = target.scale;
      t.toScale = target.scale;
      t.t = 1;
      t.dur = 0.001;
      t.arc = 0;
      if (mode === "pop") {
        pop.current.active = true;
        pop.current.t = 0;
        pop.current.done = false;
      }
    } else {
      const moved =
        !prev.pos.equals(target.pos) || !prev.quat.equals(target.quat) || prev.scale !== target.scale;
      const modeChanged = prev.mode !== mode;
      if (moved || modeChanged) {
        const distance = prev.pos.distanceTo(target.pos);
        let dur = 0.22;
        let arc = 0;
        if (mode === "tray") {
          if (prev.mode === "board") {
            dur = FLY_PICK_DURATION;
            arc = 1.7;
          } else {
            dur = distance > 0.01 ? SLIDE_DURATION : 0.001;
          }
        } else if (mode === "pop") {
          if (prev.mode === "board") {
            dur = FLY_CLEAR_DURATION;
            arc = distance > 0.6 ? 1.6 : 0;
          } else {
            dur = 0.001;
          }
          pop.current.active = true;
          pop.current.t = 0;
          pop.current.done = false;
        } else {
          dur = 0.2;
        }
        t.fromPos.copy(c.pos);
        t.fromQuat.copy(c.quat);
        t.fromScale = c.scale;
        t.toPos.copy(target.pos);
        t.toQuat.copy(target.quat);
        t.toScale = target.scale;
        t.t = 0;
        t.dur = dur;
        t.arc = arc;
      }
    }
    prevTarget.current = target;
  }, [item, mode, trayIndex]);

  // 被压住时变暗（保留原色缓存，解除后恢复）
  useEffect(() => {
    const root = innerRef.current;
    if (!root) return;
    root.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      const material = mesh.material as THREE.MeshStandardMaterial | THREE.MeshStandardMaterial[] | undefined;
      const list = Array.isArray(material) ? material : material ? [material] : [];
      for (const mat of list) {
        if (!mat || !mat.color) continue;
        const data = mesh.userData as { origColor?: THREE.Color };
        if (!data.origColor) data.origColor = mat.color.clone();
        const orig = data.origColor;
        if (dimmed) {
          const gray = orig.r * 0.3 + orig.g * 0.59 + orig.b * 0.11;
          mat.color.setRGB(
            orig.r * 0.24 + gray * 0.22,
            orig.g * 0.24 + gray * 0.23,
            orig.b * 0.3 + gray * 0.27,
          );
        } else {
          mat.color.copy(orig);
        }
      }
    });
  }, [dimmed, item.kind]);

  // 被点但不可拿取：触发抖动
  useEffect(() => {
    if (pulseNonce > 0) {
      shake.current.active = true;
      shake.current.start = performance.now();
    }
  }, [pulseNonce]);

  // 悬停时的鼠标指针
  useEffect(() => {
    gl.domElement.style.cursor = hovered && mode === "board" && accessible ? "pointer" : "";
  }, [hovered, mode, accessible, gl]);

  useEffect(() => {
    return () => {
      gl.domElement.style.cursor = "";
    };
  }, [gl]);

  useFrame((_, delta) => {
    const group = groupRef.current;
    if (!group) return;
    const dt = Math.min(delta, 0.05);
    const c = cur.current;
    const t = tween.current;

    // 位置 / 朝向 / 缩放补间
    if (t.t < 1) {
      t.t = Math.min(1, t.t + dt / Math.max(t.dur, 0.001));
      const e = easeOutCubic(t.t);
      c.pos.lerpVectors(t.fromPos, t.toPos, e);
      if (t.arc > 0) c.pos.y += t.arc * Math.sin(Math.PI * e) * 0.85;
      c.quat.slerpQuaternions(t.fromQuat, t.toQuat, e);
      const scaleEase = t.arc > 0 ? easeOutBack(t.t) : e;
      c.scale = t.fromScale + (t.toScale - t.fromScale) * scaleEase;
      if (t.t >= 1) {
        c.pos.copy(t.toPos);
        c.quat.copy(t.toQuat);
        c.scale = t.toScale;
      }
    }

    // 消除时的膨胀-消散
    let popScale = 1;
    let popY = 0;
    let popSpin = 0;
    const popState = pop.current;
    if (mode === "pop" && popState.active && !popState.done) {
      if (t.t >= 1) {
        popState.t += dt / POP_DURATION;
        const p = Math.min(1, popState.t);
        const swell = 1 + 0.34 * easeOutCubic(Math.min(1, p / 0.3));
        const vanish = p < 0.42 ? 1 : Math.max(0, 1 - easeInCubic((p - 0.42) / 0.58));
        popScale = swell * vanish;
        popY = 0.6 * easeOutCubic(p);
        popSpin = p * 3.4;
        if (p >= 1) {
          popState.done = true;
          popScale = 0;
          onPopDone(item.id);
        }
      }
    }

    group.position.copy(c.pos);
    group.position.y += popY;
    group.quaternion.copy(c.quat);
    if (popSpin !== 0) group.rotateY(popSpin);
    group.scale.setScalar(c.scale * popScale);

    // 内层：悬停抬起、提示高亮、被点抖动
    const inner = innerRef.current;
    if (!inner) return;
    const canHover = hovered && accessible && mode === "board";
    hoverAnim.current.lift = THREE.MathUtils.damp(hoverAnim.current.lift, canHover ? 1 : 0, 14, dt);
    hoverAnim.current.scale = THREE.MathUtils.damp(hoverAnim.current.scale, canHover ? 1.07 : 1, 14, dt);
    hintAnim.current = THREE.MathUtils.damp(hintAnim.current, hinted ? 1 : 0, 12, dt);

    let shakeX = 0;
    if (shake.current.active) {
      const elapsed = (performance.now() - shake.current.start) / 1000;
      if (elapsed > 0.34) {
        shake.current.active = false;
      } else {
        shakeX = Math.sin(elapsed * 46) * 0.055 * (1 - elapsed / 0.34);
      }
    }

    inner.position.set(shakeX, hoverAnim.current.lift * 0.09 + hintAnim.current * 0.09, 0);
    inner.scale.setScalar(hoverAnim.current.scale * (1 + hintAnim.current * 0.05));
  });

  const interactive = mode === "board";

  return (
    <group
      ref={groupRef}
      onClick={
        interactive
          ? (event) => {
              event.stopPropagation();
              onPick(item.id);
            }
          : undefined
      }
      onPointerOver={
        interactive
          ? (event) => {
              event.stopPropagation();
              setHovered(true);
            }
          : undefined
      }
      onPointerOut={interactive ? () => setHovered(false) : undefined}
    >
      <group ref={innerRef}>
        <ItemModel kind={item.kind} />
      </group>
    </group>
  );
}
