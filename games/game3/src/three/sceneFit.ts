/**
 * `Scene` 的纯算式与场景常量（spec §8 的 灯光 / 环境反射 / 场景 三行，brief Step 1）。
 *
 * 为什么单列一个模块（跟 `cameraFraming.ts` 同一个理由）：灯光与背景的**尺寸判据**——阴影相机罩不罩
 * 得住体积、背景球会不会被相机穿出去、边界盒到底是不是 `w×h×d`——都是画面上最难归因、却能在 node 里
 * 一行钉死的算术（`src/test/three/sceneFit.test.ts`）。GLSL 与 JSX 留在 `Scene.tsx`。
 *
 * **半径 `R` 只有一个来源**：`cameraFraming.computeFraming().radius`（= `0.5*hypot(w,h,d)*spread`，
 * 体积包围球半径，也正好是边界盒的半对角线 —— 盒子的八个角就落在包围球上）。这里一律**接收 R**
 * 而不是自己再抄一遍 hypot：同一条量写两处，改一处忘一处只是时间问题（评审给的合同 #1）。
 *
 * brief Step 1 写死的颜色与位置都住在下面：它们各有**第二个消费者**（阴影适配要用主光位置的长度、
 * 边界盒沿用轮廓光的那支蓝、环境面板复用主光与轮廓光的色温），在 JSX 里再抄一遍字面量就是那条漂移。
 * 反过来，只有一个消费者又纯属表现的数（各灯的 intensity、`shadow-mapSize`、`Environment` 的
 * `resolution`）留在 `Scene.tsx` 的 JSX 上，跟 brief 逐字对。
 */
import { BoxGeometry, EdgesGeometry } from "three";
import { BG_HEX } from "./gems";

/* ------------------------------------------------------------------ 灯光（brief Step 1 的字面量） */

/** 半球光的天色。 */
export const HEMI_SKY_HEX = "#6f8bb5";
/** 半球光的落地色（近黑，把宝石下沿压住，别让底部泛白发灰）。 */
export const HEMI_GROUND_HEX = "#12161c";
/** 主光色温。同一个值也是环境面板里那块顶光用的色温（见 `Scene.tsx` 的 `ENV_PANELS`）。 */
export const KEY_LIGHT_HEX = "#fff7ea";
/** 背面轮廓光的冷色。边界盒的 12 条棱共用这支蓝，**不往调色板里再添新色相**。 */
export const RIM_LIGHT_HEX = "#7fa6d8";

/** 主光位置（brief Step 1）。阴影相机的 near/far 以它的长度为原点，所以它只能住在这一个地方。 */
export const KEY_LIGHT_POS: [number, number, number] = [6, 10, 7];
/** 背面轮廓光位置（brief Step 1）。它不投影，只把宝石背面从深色背景里抠出来。 */
export const RIM_LIGHT_POS: [number, number, number] = [-6, -2, -7];

/** 主光到体积中心（原点）的距离 = `hypot(6,10,7)` = 13.6015。 */
export const KEY_LIGHT_DISTANCE = Math.hypot(...KEY_LIGHT_POS);

/* ------------------------------------------------------------------ 阴影相机适配 */

/**
 * 阴影相机的近裁剪面。要求是 `near <= KEY_LIGHT_DISTANCE - R`：一超过，最靠近灯的那一层宝石就落在
 * 近裁剪面之外，不进阴影图。合法区间的下确界出现在最大关卡拉满层间距时（7×7×6 @ 2.2）：
 * `13.6015 - 12.7334 = 0.8680`。
 *
 * three 的默认 0.5（`DirectionalLightShadow` 给 OrthographicCamera 的那组默认值）目前**还没**被这个
 * 最坏情形顶穿，但只剩 1.7 倍富余 —— 主光位置、最大层间距、最大关卡尺寸任一改动就会切掉外圈。
 * 取 0.1 把富余拉到 8.7 倍，而代价几乎是零：正交投影的深度是**线性**的（不像透视那样近端密远端疏），
 * [0.1, 26.6] 摊在 three 给阴影图用的 `UnsignedIntType` 深度纹理上（`WebGLShadowMap.js:254`，即 24 位）
 * 早已越过实际精度 —— 决定阴影质量的是**横向**分辨率（最大体积下 2·R·1.02 / 1024 ≈ 0.025 世界单位/纹素）。
 * 真正必须适配的是半宽：那张默认相机是 ±5，而 R 的范围是 0.87 – 12.73。
 */
export const SHADOW_NEAR = 0.1;

/**
 * 阴影框余量 2%。正交视锥是**正方形**，而包围球的投影是一个内切圆：不放大时两者只有四条边相切，
 * 切点附近的纹素取整会把最外一圈挤到框外。这是**保险不是刚需** —— 真正会投影的东西（宝石，最大轴向
 * extent 0.520，见 `Markers.tsx:52-53`）最远只到约 0.82 R，离框边还远；代价是分辨率掉 2%。
 * 谁把边界盒或粒子设成 caster，这 2% 才第一次真正干活。
 */
export const SHADOW_PAD = 1.02;

export interface ShadowFit {
  /** 正交视锥的半宽 = 半高（喂给 `shadow-camera-left/right/top/bottom` 的绝对值） */
  readonly extent: number;
  /** `shadow-camera-near` */
  readonly near: number;
  /** `shadow-camera-far` */
  readonly far: number;
}

/**
 * 按包围球半径 `R` 铺主光的阴影相机（主光位置固定为 `KEY_LIGHT_POS`，看向原点 = 体积中心）。
 *
 * 三条覆盖判据（都在测试里钉着，见 `src/test/three/sceneFit.test.ts`）：
 * 1. `extent >= R`：包围球朝任何方向投影都是半径 R 的圆盘，半宽取 R 就是紧适配，再乘 `SHADOW_PAD`；
 * 2. `near <= dist - R`：整个球都在近裁剪面**之前**；
 * 3. `far >= dist + R`：整个球都在远裁剪面**之内**。
 *
 * 调用方负责把 `spread` 夹进合法区间（同 `computeFraming` 的约定）：`R` 由 `clampSpread` 之后的层间距
 * 算出，恒为正，`near` 与 `extent` 才不会是 0 或负数。
 */
export function fitShadowCamera(radius: number): ShadowFit {
  const padded = radius * SHADOW_PAD;
  return { extent: padded, near: SHADOW_NEAR, far: KEY_LIGHT_DISTANCE + padded };
}

/* ------------------------------------------------------------------ 背景渐变球 */

/**
 * R3F 建相机时写死的远裁剪面（`PerspectiveCamera(75, 0, 0.1, 1000)`，`@react-three/fiber` 的
 * `events-e51d7528.esm.js:1611`）。`App.tsx` 只覆盖 `fov` 与 `position`（Task 15 的合同：不换相机
 * 实例），所以这里拿 1000 当预算。背景球的远侧不能被它裁掉。
 */
export const CAMERA_FAR = 1000;

/**
 * 背景渐变球的半径（`BackSide` + 两色竖直插值，brief Step 1）。它是**常量**：渐变按球面方向算，
 * 尺度只决定「包住机位」，跟体积大小无关，所以几何体全场一份、不随 dims/spread 重建。
 *
 * 三条边界夹出 240（都按最大合法体积 7×7×6 @ spread 2.2 算，测试里钉着）：
 * - 必须**包住最远的机位**：`maxDistance = R*5`（`cameraFraming.ts`）= 63.667，球小过它，滚轮拉到底
 *   相机就穿到球外，天空从画面里退场，露出 `<color attach="background">` 的纯色一块；
 * - 必须**留在 `CAMERA_FAR` 之内**：球面上最远的可见点在 `5R + r` 处 = 303.7；
 * - 也别大得没边：视锥剔除与深度尺度都按世界单位算。
 * 240 对下限 3.8 倍富余、对上限 3.3 倍富余，两头都不会被下一个关卡尺寸悄悄推翻。
 */
export const BG_SPHERE_RADIUS = 240;

/**
 * 渐变的地平端 = X-ray 淡出的混合终点（`gems.ts` 的 `BG_HEX`，也是 `--bg`）。淡到尽头的宝石就该化进
 * 这片天里，两边必须是同一个色 —— 所以这里**引用**而不是再写一次 hex。
 */
export const GRADIENT_BOTTOM_HEX = BG_HEX;

/**
 * 渐变的天顶端：从 `BG_HEX` 往半球天色 `#6f8bb5` 抬约 18% 的近似值（sRGB 下 (10,12,14) → (28,35,44)）。
 * 只服务于背景球，**不是宝石色**（spec §4 的六种才是），也不进 CSS —— CSS 侧要用就从这里导出，
 * 别在 `styles.css` 里手抄（那条账记在 Task 17 报告里，`--accent` 与 `.bar-fill` 已经先踩过）。
 */
export const GRADIENT_TOP_HEX = "#1c232c";

/* ------------------------------------------------------------------ 边界盒 */

/**
 * 边界盒：`EdgesGeometry(BoxGeometry(w,h,d))`，也就是 brief 的「12 条棱」。
 *
 * 尺寸进几何体、层间距进对象缩放（`Scene.tsx` 的 `BoundsBox` 每帧只改 `scale`）—— 缩放是**均匀**的，
 * 而盒子的棱框缩放前后是同一组线段，所以画面上就是 brief 写的 `BoxGeometry(w,h,d) * spread`，
 * 但滑杆与逐帧 lerp 一次都不会重建几何体。
 *
 * three 的 `EdgesGeometry` 按**四舍五入后的顶点坐标**去重（`EdgesGeometry.js:92-94`，`precisionPoints = 4`），
 * 所以 `BoxGeometry` 那 24 个面顶点（相邻面不共享 index）会并成同一个角，最终正好 12 条棱 = 24 个顶点，
 * 不会被同一条棱画两遍把 `opacity 0.12` 叠成 0.22。共面的面对角线由 `thresholdAngle` 默认 1° 剔掉。
 *
 * **所有权在调用方**：换关时上一份必须 `dispose()`（`Scene.tsx` 的 effect 清理）。源 `BoxGeometry`
 * 在这里当场 dispose：`EdgesGeometry` 已把顶点复制进自己的缓冲（`EdgesGeometry.js:165`），源的 GPU
 * 资源没有别的引用了；three 只在 `parameters` 里留着它的 JS 引用（同文件 :48-51），那是不到 1 KB 的
 * 顶点数组（BoxGeometry 恒为 24 个顶点），不再占 GPU。
 */
export function createBoundsEdges(w: number, h: number, d: number): EdgesGeometry {
  const box = new BoxGeometry(w, h, d);
  const edges = new EdgesGeometry(box);
  box.dispose();
  return edges;
}
