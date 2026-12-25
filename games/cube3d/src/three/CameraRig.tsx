/**
 * 轨道相机（spec §7.3 + §8 相机那行，brief Step 1）。
 *
 * 三件事：
 *
 * 1. **`makeDefault` 是接口，不是装饰。** drei 会把 controls 实例 `set({ controls })` 进 R3F 的 store，
 *    而 `<Picker/>` 正是用 `useThree((s) => s.controls)` 拿它、在拖宝石时置 `enabled = false`
 *    （Task 14 的接缝，spec §7.2 第 1 行）。漏了 `makeDefault`，Picker 那边读到的永远是 null，
 *    它的 null 守卫会**静默**跳过禁用 —— 拖一颗宝石会变成转镜头，而画面上没有任何报错。
 *    稳定态下要成立的不变式是「**OrbitControls 从没看见过一次 `enabled === true` 时的 `pointerdown`**」
 *    （R3F 的 DOM 监听先注册 → Picker 先跑 → OrbitControls 的 `onPointerDown` 在入口就早退，连
 *    document 级 `pointermove` 都不会挂）。别拿「它的 `onPointerMove` 也查 `enabled`」当护身符：
 *    `Picker.dragStep` 一提交交换就 `endSession` 把 controls 重新启用，那时手指还按着还在动，
 *    当初真进了 `ROTATE` 的话，交换之后剩下那段拖拽就会去转镜头。
 * 2. **构图半径 `R = 0.5*hypot(w,h,d)*spread`**：轨道夹取区间与初始机位都由它推（算式在
 *    `cameraFraming.ts`，那边有单测）。`spread` 变了只换夹取区间，**不**拽相机。
 * 3. **`viewNonce` 是复位信号**（`V` 键 → `store.resetView()`，Task 11 就有的 action）；换关（`dims`
 *    引用一变）同样重铺机位，否则第 2 关的 5×5×5 会继续沿用第 1 关 4×4×4 的机位。
 *
 * 本组件不订阅 `shown` / `phase`，也不挂 `useFrame`：镜头的事全在事件与 effect 里。
 */
import { useEffect } from "react";
import { OrbitControls } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { clampSpread, useGame } from "../state/store";
import { computeFraming } from "./cameraFraming";

/**
 * OrbitControls 上我们只碰这两样。R3F 把 `state.controls` 标成裸 `THREE.EventDispatcher`（drei 也没有
 * 导出实例类型），所以只能像 `Picker` 的 `Switchable` 那样窄化一次，不去 import 传递依赖 `three-stdlib`。
 */
interface RigControls {
  target: { set(x: number, y: number, z: number): void };
  update(): void;
}

export function CameraRig() {
  // dims 只在换关时换引用；spread 只挪夹取区间；viewNonce 是复位的唯一信号
  const dims = useGame((s) => s.dims);
  const spread = useGame((s) => s.spread);
  const viewNonce = useGame((s) => s.viewNonce);
  const camera = useThree((s) => s.camera);
  // makeDefault 注册进来的一份（drei 在 passive effect 里 set 的）。它一出现就得把机位补上，所以进依赖。
  const controls = useThree((s) => s.controls);

  // 读取端也要 clamp（本仓库的规矩，同 GemField.tsx:139-140 / Markers 的逐帧读取）：
  // 下面那条复位 effect 读的是 clampSpread(getState().spread)，两边必须同源，否则 props 上的区间与
  // 复位用的半径会漂开（`setState({ spread })` 绕过 setSpread 时只有这里会漏）。
  const framing = computeFraming(dims.w, dims.h, dims.d, clampSpread(spread));

  useEffect(() => {
    // 只有 viewNonce（V 复位）、dims（换关）、controls 注册这三件事会重铺机位；改层间距不会。
    // spread 现取而不走闭包：本 effect 不在 spread 变化时重跑，闭包有可能停在更早那次渲染的值上。
    const sp = clampSpread(useGame.getState().spread);
    const { position } = computeFraming(dims.w, dims.h, dims.d, sp);
    camera.position.set(position[0], position[1], position[2]);
    const c = controls as unknown as RigControls | null;
    if (c !== null) {
      c.target.set(0, 0, 0); // 轨道中心就是体积中心（enablePan 已关，除复位外没人挪得动它）
      c.update(); // 让 controls 按新机位重算球坐标，并把距离夹回 [minDistance, maxDistance]
    } else {
      camera.lookAt(0, 0, 0); // 首帧 controls 还没注册，先把朝向摆正，别对着虚空渲染一帧
    }
  }, [viewNonce, dims, controls, camera]);

  return (
    <OrbitControls
      makeDefault
      enableDamping
      dampingFactor={0.08}
      enablePan={false} // 棋盘游戏里平移会让人迷路（spec §7.3）
      rotateSpeed={0.85}
      zoomSpeed={0.8}
      minPolarAngle={0.12 * Math.PI}
      maxPolarAngle={0.88 * Math.PI}
      minDistance={framing.minDistance}
      maxDistance={framing.maxDistance}
    />
  );
}
