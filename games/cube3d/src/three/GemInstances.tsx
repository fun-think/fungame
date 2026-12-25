/**
 * 一个宝石类型 = 一个 `InstancedMesh`（spec §8：全场 6 个 draw call）。
 *
 * 本组件只做一件事：每帧把父组件维护的**当前**位置 / 颜色 / 缩放三张数组刷进 GPU，
 * 不参与任何规则、也不拥有动画（动画在 `GemField` 的 lerp 里）。
 *
 * 槽位号就是格号，即 `instanceId === cell`（见 `GemField` 文件头）：`positions` / `colors` 是 6 个
 * mesh **共用**的按格索引数组（同一格只可能有一种宝石可见，位置与颜色自然共用），而 `scales` 按
 * **kind 分段**（`scales[kind * capacity + cell]`）—— 只有本类型的槽位是 1，其余槽位是 0，
 * 于是这个 mesh 只画属于自己的那些宝石，而不是在每一格上叠一份自己。
 * 缩到 0 的 instance 在 three 的射线检测里退化成一个点，命不出交点；真被擦到，反查出来的也还是那个
 * 真实格 —— Picker 只要求那一格非空（`collectHits`），不按 kind 严拒，理由写在那儿。
 */
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { useRef } from "react";
import { Color, InstancedMesh, Matrix4, Quaternion, Vector3 } from "three";
import { GEM_KINDS } from "./gems";

/**
 * 挂在宝石 mesh 上的 R3F 指针处理器（Task 14 的 `Picker` 提供，见 `GemField` 的 `GemEventsContext`）。
 *
 * 为什么非得挂在这里：R3F 只把**挂了处理器**（或祖先挂了处理器）的对象送进射线，`event.intersections`
 * 也只在这种事件里给 —— 没有这几个 prop，Picker 连一次命中都拿不到（spec §7.2 要的是「按距离排序的全部命中格」）。
 * 默认 undefined = 不接事件，宝石场仍然可以纯渲染（不挂 Picker 的场合）。
 */
export interface GemEvents {
  onPointerMove?: (e: ThreeEvent<PointerEvent>) => void;
  onPointerDown?: (e: ThreeEvent<PointerEvent>) => void;
  onPointerUp?: (e: ThreeEvent<PointerEvent>) => void;
  onPointerOut?: (e: ThreeEvent<PointerEvent>) => void;
}

export interface GemInstancesProps extends GemEvents {
  kind: number;
  /** 当前世界坐标，长度 = capacity * 3，按格索引 */
  positions: Float32Array;
  /** 当前颜色（three 的工作色空间，线性），长度 = capacity * 3，按格索引 */
  colors: Float32Array;
  /** 当前缩放，长度 = capacity * GEM_KINDS.length，按 kind 分段；本组件只读 `kind * capacity` 那一段。0 = 本类空槽位 */
  scales: Float32Array;
  /** 本 kind 的实例容量 = `size(shown)`，不随内容增减（brief：6 × 7 × 7 × 6 = 2058 封顶） */
  capacity: number;
}

// useFrame 里复用的临时对象：每帧 6 × capacity 次写入，一次都不该 new。
// 模块级即可 —— 回调不重入，6 个 mesh 先后各用各的。
const MAT = new Matrix4();
const QUAT = new Quaternion(); // 恒等单位四元数：宝石只有位移与缩放，朝向由几何体自带
const POS = new Vector3();
const SCL = new Vector3();
const COL = new Color();

export function GemInstances({
  kind,
  positions,
  colors,
  scales,
  capacity,
  onPointerMove,
  onPointerDown,
  onPointerUp,
  onPointerOut,
}: GemInstancesProps) {
  const meshRef = useRef<InstancedMesh>(null);
  const gem = GEM_KINDS[kind] ?? GEM_KINDS[0];

  useFrame(() => {
    const mesh = meshRef.current;
    if (mesh === null) return;
    const base = kind * capacity; // scales 按 kind 分段，本 mesh 只认自己那一段
    for (let i = 0; i < capacity; i++) {
      const o = i * 3;
      const s = scales[base + i];
      POS.set(positions[o], positions[o + 1], positions[o + 2]);
      SCL.set(s, s, s);
      mesh.setMatrixAt(i, MAT.compose(POS, QUAT, SCL));
      // setRGB 走的就是工作色空间（父组件存的已是线性值），不要再做一次 sRGB 转换
      COL.setRGB(colors[o], colors[o + 1], colors[o + 2]);
      mesh.setColorAt(i, COL);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor !== null) mesh.instanceColor.needsUpdate = true;
    // instance 矩阵每帧都变，而 three 只在 boundingSphere 为 null 时才算它。留着旧的会让
    // Task 14 的射线在拉大 spread 之后漏掉外圈宝石，所以主动作废（射线检测时按需重算）。
    mesh.boundingSphere = null;
  });

  return (
    // args 变化 → R3F 重建 InstancedMesh 并把子节点重新挂上去（只在换关卡时发生一次）。
    // frustumCulled 关掉：instance 矩阵每帧在变，而 three 只在 boundingSphere 为 null 时才算它，
    // 拿旧的球做视锥剔除会让拉大后的体积整块被剔掉。
    // 指针处理器原样透传（Picker 提供，见 GemEvents）：undefined 时等于没挂，R3F 也不会为它求交。
    <instancedMesh
      ref={meshRef}
      args={[undefined, undefined, capacity]}
      frustumCulled={false}
      onPointerMove={onPointerMove}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerOut={onPointerOut}
    >
      {/* 几何体归 gems.ts 所有。R3F 本来就不断 dispose `primitive`，这里显式写死 dispose={null}，
          免得将来有人把它换成 R3F 自建自毁的 <boxGeometry args={…} /> 形式，把另外 5 个 mesh 的几何体一起带走。 */}
      <primitive object={gem.geometry} attach="geometry" dispose={null} />
      {/* 保持不透明：X-ray 只改 instanceColor，深度永远正确，没有半透明排序穿帮（spec §8） */}
      <meshStandardMaterial flatShading roughness={0.35} metalness={0.05} />
    </instancedMesh>
  );
}
