/**
 * 体积渲染的宿主：把 store 里的 `shown` 声明式地铺成 6 个 `InstancedMesh`（每类一个）。
 *
 * 三条规矩（spec §7.4）：
 * - **不写时间轴、不写动画队列**：每帧只做一件事 —— 把「当前」朝「目标」lerp 一下，收敛率固定。
 * - 棋盘一律不可变替换，所以 `shown` 的引用变化就是「目标变了」的唯一信号。
 * - 渲染层永不推进规则：内部交接态（`rng` / `pending*`）一律不读，也绝不在 `useFrame` 里 `setState`。
 *
 * **槽位号 = 格号**：每个 kind 的 mesh 都有 `size(shown)` 个槽位，槽位 `i` 就是格 `i`，于是 6 个 mesh
 * 共用同一套按格索引的位置 / 颜色数组（本组件持有、逐帧就地改写）。但**缩放必须逐 kind 分开**
 * （`scale[kind * capacity + cell]`，见 `gemTargets.Field`）：只有 `types[cell] === kind` 的槽位收敛到
 * 1，其余收敛到 0 —— 这一条判定就是「每种形状只画自己的宝石」的实现点，漏掉它 6 个 mesh 会在同一格
 * 上叠出 6 种形状。不属于本类的槽位缩到 0 后在 three 的射线里退化成点，命不出交点，所以拉大 `spread`
 * 后射线能穿过缝隙直接打到内部格（spec §4）。
 *
 * 目标算式（单位坐标 / 逐 kind 的 scale 档位 / 淡出色）都在 `gemTargets.ts`，那边能在 node 里直接断言。
 */
import { createContext, useContext, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type { Board } from "../game/board";
import type { Spawn } from "../game/refill";
import { clampSpread, useGame } from "../state/store";
import { GemInstances, type GemEvents } from "./GemInstances";
import { GEM_KINDS } from "./gems";
import {
  KIND_COUNT,
  buildGeom,
  buildTint,
  cellOf,
  clearCellTable,
  createField,
  lerpK,
  rebuildCellTable,
  type Field,
} from "./gemTargets";

const NO_SPAWNS: readonly Spawn[] = [];

/**
 * Picker → 宝石 mesh 的接缝：`<Picker>` 当 Provider（App 里写成 `<Picker><GemField/></Picker>`），
 * 本组件把收到的处理器转交给 6 个 `GemInstances`。
 *
 * 为什么走 context 而不是 props：事件必须挂在**拥有这些 mesh 的组件**上，而处理器是 Picker 的内部
 * 状态（一组 ref + 实时 store 读取）。用 props 往下传就得让 App 先调用 Picker 的钩子再把结果透传，
 * 等于把 Picker 的实现细节抬进 App 与 GemField 的签名里。Provider 给的是一生只造一次的稳定对象
 * （见 Picker 的 useMemo），所以这里 useContext 不会带来额外的重渲染。
 */
export const GemEventsContext = createContext<GemEvents | null>(null);

/** 没挂 Picker 时的空处理器（`{...null}` 在 JSX 里不合法，也不能每次都新造一个对象）。 */
const NO_EVENTS: GemEvents = {};

/**
 * instance ↔ cell 的唯一反查入口（Picker 用它把射线命中翻成格索引）。
 *
 * 直接返回 `gemTargets.cellOf` —— 模块级函数，引用天然恒定，Picker（Task 14）每帧拿到的是同一个，
 * 不会因为重渲染重绑事件。表本身由下面的 effect 维护（建 / 卸）。
 * 拿到 cell 后要不要再验 `useGame.getState().shown.types[cell] === kind` 由调用方决定 —— 别的 kind
 * 的槽位缩到 0 命不出交点，但「只认真的是这一类的格」的场合（选中框、拖拽候选）这条校验有用。
 */
export function useGemIndex(): (kind: number, instanceId: number) => number {
  return cellOf;
}

export function GemField() {
  // 事件处理器来自 Picker（没有 Picker 就是 null → 纯渲染，不接事件）
  const events = useContext(GemEventsContext);
  const shown = useGame((s) => s.shown);
  const resolution = useGame((s) => s.resolution);
  const layerIndex = useGame((s) => s.layerIndex);
  const phase = useGame((s) => s.phase);
  const fadeMap = useGame((s) => s.fadeMap);
  const hovered = useGame((s) => s.hovered);

  const geom = useMemo(
    () => buildGeom(shown, resolution?.layers[layerIndex]?.spawns ?? NO_SPAWNS),
    [shown, resolution, layerIndex],
  );
  const tint = useMemo(() => buildTint(shown, fadeMap, hovered), [shown, fadeMap, hovered]);

  // 目标要逐帧读，但不能为它重渲染 —— 订阅只负责「变了就重算 memo」，逐帧的值走 ref。
  const geomRef = useRef(geom);
  geomRef.current = geom;
  const tintRef = useRef(tint);
  tintRef.current = tint;

  const spreadRef = useRef(Number.NaN); // 当前层间距（向 store 的 spread 收敛）
  const seededRef = useRef<Board | null>(null); // 已按哪块棋盘补过种，防同一块盘重播下落

  // 渲染期惰性创建 / 换容量：三张数组必须在**首次渲染**就当 props 传出去，放到 effect 里就来不及了。
  // 容量只随 dims 变（换关卡），不做增量扩容（6 × 7 × 7 × 6 = 2058 个实例封顶）。
  const fieldRef = useRef<Field | null>(null);
  if (fieldRef.current === null || fieldRef.current.capacity !== geom.capacity) {
    // 全新数组（开局 / 换关卡）：位置当场铺到目标，不做「从原点飞出来」的入场；颜色也对齐目标，
    // 缩放留在 0，让整块体积随首个 useFrame 一起长开。铺好才挂上 ref，别让 useFrame 读到半成品。
    const f = createField(geom.capacity);
    // 层间距与数组同期定标，并且同样过 clampSpread：这样 useFrame 里永远读不到 NaN，也永远读不到
    // 界外值（NaN / 界外值一旦进 lerp，就再也洗不掉了 —— 控制台里手滑打错一个数就足以毁掉整盘位置）。
    if (Number.isNaN(spreadRef.current)) spreadRef.current = clampSpread(useGame.getState().spread);
    const sp = spreadRef.current;
    for (let j = 0; j < geom.capacity * 3; j++) {
      f.pos[j] = geom.unit[j] * sp;
      f.color[j] = tint[j];
    }
    fieldRef.current = f;
  }
  const field = fieldRef.current;

  useLayoutEffect(() => {
    rebuildCellTable(geom.capacity);
    return clearCellTable; // 卸载后 cellOf 一律 -1，不让 HMR / 换关流程拿旧盘的表翻译新命中
  }, [geom.capacity]); // 恒等表只依赖容量；若将来改成紧凑排布，键就得换回 shown 引用

  // 补块的起点抬到 spawnY（虚拟层高，可以高于盘顶），落进盘内靠同一条 lerp 自然收敛，
  // 不需要额外的动画代码。只在连锁进行中做：`resolution` 在连锁结束后仍留着最后一层，
  // 不拿 phase 拦住的话，收尾那次重渲染会把已经落定的宝石再抬上去掉第二遍。
  useLayoutEffect(() => {
    const f = fieldRef.current;
    if (f === null || phase !== "resolving" || seededRef.current === shown) return;
    seededRef.current = shown;
    const sp = spreadRef.current;
    const n = f.capacity;
    for (let j = 0; j < geom.spawnCount; j++) {
      const cell = geom.spawnCells[j];
      f.pos[cell * 3 + 1] = geom.spawnYUnit[j] * sp; // 只改 Y，x/z 仍在自己那一柱
      for (let k = 0; k < KIND_COUNT; k++) f.scale[k * n + cell] = 0; // 六个 kind 一起归零，随下落长出来
    }
  }, [geom, phase, shown]);

  useFrame((_, dt) => {
    const f = fieldRef.current;
    if (f === null) return;
    const { unit, scaleTgt } = geomRef.current;
    const tintNow = tintRef.current;
    const k = lerpK(dt);
    const n = f.capacity;

    // 层间距朝 store 的目标收敛：滑杆一动，体积平滑拉开、块间出现真实缝隙。
    // 读取端也要 clamp：store 只在写入端（setSpread）夹，`useGame.setState({ spread })` 绕过它。
    const sp = spreadRef.current + (clampSpread(useGame.getState().spread) - spreadRef.current) * k;
    spreadRef.current = sp;

    for (let i = 0; i < n; i++) {
      const o = i * 3;
      f.pos[o] += (unit[o] * sp - f.pos[o]) * k;
      f.pos[o + 1] += (unit[o + 1] * sp - f.pos[o + 1]) * k;
      f.pos[o + 2] += (unit[o + 2] * sp - f.pos[o + 2]) * k;
      f.color[o] += (tintNow[o] - f.color[o]) * k;
      f.color[o + 1] += (tintNow[o + 1] - f.color[o + 1]) * k;
      f.color[o + 2] += (tintNow[o + 2] - f.color[o + 2]) * k;
    }
    // scale 按 kind 分段，所以整段平推（与上面按格的循环各走各的连续内存）
    for (let j = 0; j < n * KIND_COUNT; j++) f.scale[j] += (scaleTgt[j] - f.scale[j]) * k;
  }, -1); // 负优先级：先于子组件默认优先级 0 的上传跑完（只有 >0 才会让 R3F 交出自动渲染）

  return (
    <>
      {GEM_KINDS.map((_, kind) => (
        <GemInstances
          key={kind}
          kind={kind}
          capacity={geom.capacity}
          positions={field.pos}
          colors={field.color}
          scales={field.scale}
          {...(events ?? NO_EVENTS)}
        />
      ))}
    </>
  );
}
