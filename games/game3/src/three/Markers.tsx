/**
 * 选中 / 悬停 / 成线预览 / 提示 / 线爆块轴向的 overlay（spec §8「高亮 / 选中 / 预览」那行 +
 * §5.8 线爆块，brief Step 2 / Task 21 Step 5）。四个标记，
 * 全都不参与规则、也不拥有状态 —— 它们只是把 store 里已经算好的格号画出来。
 *
 * 1. **描边框**：`hovered ?? selected` 那一格，`depthTest: false` + 高 `renderOrder` + 放大 1.12×，
 *    几何体是**12 根细条拼的框**（`markerFrame.ts`）而不是实心盒。`?? selected` 是**主力判据不是保险**：
 *    Task 14 的捕获收放让每次手势结束时 hover 都被清掉，指针停住不动时 `hovered` 就是 null，只写
 *    `hovered` 会让描边在停手那一刻消失。
 *    为什么不是盒：`BackSide` 那圈「边框」平时是靠深度测试把壳被宝石挡住的部分剔掉才成为边的，而
 *    `depthTest: false` 正是 spec 为了「体积正中央也看得见」把深度测试关掉的 —— 两者同时成立时只能得到
 *    一整块等透明度实心剪影，糊住的恰好是玩家正在端详的那一格（还跟 Task 13「悬停那格淡出必须为 0」
 *    对着干），`spread = 1.00` 时还会啃邻格。评审 I2 的裁定：保留 `depthTest: false` / `renderOrder` /
 *    一个 mesh / 一个缩放，只把几何体换成框。预览那两个仍是「稍大的外壳」（spec 要的就是外壳）。
 * 2. **成线预览外壳**：`previewCells` 每格一个加性混合外壳，玩家数得清这样换会成线的格。
 * 3. **提示呼吸**：`hint` 的两格（`hint.a` / `hint.b`）做 1.2s 正弦呼吸。
 * 4. **线爆块轴向**：`shown.special[i] !== LINE_NONE` 的每一格，沿**它自己记录的那根轴**画一条贯穿整个
 *    体积的细亮线（spec §5.8「沿它自己记录的轴向的整条直线」说的就是那条线要清掉什么，画出来即预告）。
 *    它同时是「点它会引爆」这条输入（`pickerLogic.tapAction` 的 `detonate` 支）的事先告示 ——
 *    `depthTest: false` 让被埋住的线爆块也照样看得见，玩家在下一次点它之前就有机会看见它。
 *
 * 四条纪律：
 *
 * - **稳态逐帧零分配**：模块级临时量（`MAT` / `POS` / `SCL` / 两块格号暂存数组）＋ 单位坐标缓存 ——
 *   每帧只做「单位坐标 × 当前层间距」的乘法与写矩阵；`posOf` 与新数组只出现在**格集合或棋盘变了**
 *   那一帧（指针移动 / 换盘是事件频率，不是 60Hz 频率）。
 * - **位置每帧重摆，不做「脏了才写」的闸门**：评审 I1 抓到的正是这类闸门 —— 描边从隐藏回到显示时
 *   `UnitCache` 判定「格没变」而层间距早已落定，位置就永远停在旧值上（0.1 × |unit| 每级层间距的偏移）。
 *   这里一个格 + 最多几格，重摆是几个矩阵乘法，比省下来那点上传值钱得多。**只有** `posOf` 留在事件频率。
 * - **长度变化不重建资源**：预览外壳是**一个 `InstancedMesh`**，`previewCells` 变长变短只改 `count`；
 *   几何体（外壳共用 `BOX`、描边用 `FRAME_GEOMETRY`，各自全场一份）与材质也各一份。
 * - **位置只来自 `shown`**：宝石就是照 `shown` 画的（`gemTargets.buildGeom`），标记取同一块盘的格心才不会
 *   在连锁途中描到偏心的位置。`dims` 只提供实例容量。层间距与 `GemField` 用同一条 `lerpK` 收敛，
 *   于是滑杆一动，标记跟宝石一起散开，不会先一步到位。
 */
import { useLayoutEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import {
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  Color,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  type InstancedMesh,
  Matrix4,
  type Mesh,
  Quaternion,
  Vector3,
} from "three";
import { CELL, LINE_NONE, axisLen, posOf, size, type Board } from "../game/board";
import { specialAxis } from "../game/special";
import { clampSpread, useGame } from "../state/store";
import { FRAME_GEOMETRY } from "./markerFrame";
import { lerpK } from "./gemTargets";
import { axisIndex, barAxisExtent, lightTintOf } from "./fxLogic";

/** 单位立方：两个外壳标记共用的唯一几何体。模块级建一次，组件里绝不 new（同 gems.ts 的规矩）。 */
const BOX = new BoxGeometry(1);

/**
 * 各宝石的**轴向半 extent**（读 `gems.ts` 的几何体参数算出来的，不是外径）：
 * 八面 0.520 > 环晶 0.435（只在环面内，Y 向只 0.135）> 圆晶 0.420 > 棱晶 0.391 > 方晶 0.380 > 锥晶 0.323。
 * **最大的是八面 0.520**（`OctahedronGeometry(0.52)` 的顶点就在三个轴上），两个标记的尺寸都按它验余量
 * （见下面两条常量）。这些数是从 `gems.ts` 的几何体参数算出来的，改动那边时记得回来对一遍。
 */

/** 描边框外边长（brief 定死 1.12×）：半边 0.56 对最大的宝石 0.520，余量 0.040 —— 框套在每颗宝石之外。 */
const OUTLINE_SCALE = 1.12;
/**
 * 预览外壳边长：比宝石大、比描边框小，于是「描边的那一格」和「将成线的那些格」层次分得开。
 * **余量只有 0.010**（半 0.53 对八面 0.520）：再往下降到 1.04 以下，外壳就会埋进最大的那颗宝石里。
 */
const PREVIEW_SCALE = 1.06;
/** 提示外壳的基准边长，呼吸时按正弦在这个值上下浮动（余量 0.55 - 0.520 = 0.030）。 */
const HINT_SCALE = 1.1;
const HINT_PERIOD = 1.2; // 呼吸周期（秒，brief Step 2）
const HINT_SWING = 0.1; // 呼吸幅度 ±10%
const TAU = Math.PI * 2;

/**
 * 四条标记材质都挂了 `toneMapped={false}`（Task 18 按裁定 1 补的那一行，Task 15 故意留给 bloom 的账）。
 * 诚实说明它现在**并不**让标记亮起来：composer 挂着时 `gl.toneMapping` 被强制成 NoToneMapping
 * （`@react-three/postprocessing` 的 `src/EffectComposer.tsx:336-342`），而场景是渲进**渲染目标**、
 * three 对渲染目标本来就不做色调映射（`three.module.js:7257-7265`）—— 两条里任意一条都让这个开关空转。
 * 留着它的理由是那条「composer 卸载时 guard 会把 ACES 还原回去」的路（`EffectComposer.tsx:337` 存的
 * `original`）：那时候细线框不该先被色调曲线压掉一层。
 *
 * 「亮起来」这件事要分成两拨说，别一概而论：
 * - **描边框 / 预览外壳 / 提示外壳**：材质色都是 LDR（分量 ≤1 ⇒ REC709 亮度必然 ≤1），它们本来就不该
 *   过曝，这条开关对它们只管曲线。
 * - **线爆块轴标**（Task 21 新加的那条）：它是**过门槛的**，靠的不是材质色而是 `instanceColor` ——
 *   `fxLogic.lightTintOf` 给出亮度恰为 1 的底色、再乘 `SPECIAL_GAIN = 1.25`。门槛量的是 REC709 加权和
 *   （0.2126R+0.7152G+0.0722B）而不是最大分量，所以「归一到亮度 1 再乘增益」这一步是必须的，
 *   推导链与 `ClearFx` 的光条同一条（见下面 `SPECIAL_GAIN` 那段与 `fxLogic.ts` 文件头）。
 */

/** 提示容量：一次提示就一对格。 */
const HINT_CAPACITY = 2;

/**
 * 四个标记的绘制次序（都在透明通道里，值大者后画；宝石是默认的 0，走不透明通道）。
 * 线爆块那条线压在预览外壳之上、提示之下：它标的是「这一格是个活的力量」，比一次性的预览常驻，
 * 但不该盖过「该走哪一步」的提示。`ClearFx` 的光条与碎片在 40 / 50，永远在这些标记之上。
 */
const PREVIEW_ORDER = 10;
const SPECIAL_ORDER = 15;
const HINT_ORDER = 20;
const OUTLINE_ORDER = 30;

/**
 * 线爆块轴标的**亮度**（REC709 相对亮度，不是分量倍数）：1.25。
 *
 * 它是这四个标记里唯一**要过 bloom 门槛**的一个，而且这是有意的 —— 另外三条说的是「你正指着哪格 /
 * 这样换会成线 / 该走这一步」，都是给眼睛读几何关系的细线；这一条说的是「这格里存了一次爆发」，
 * 与 `ClearFx` 的光条同一种语言。机制与 `ClearFx` 逐字同一条路（那个模块的文件头有完整推导链）：
 * `fxLogic.lightTintOf` 先把宝石色**归一到亮度恰为 1**（`fxLogic.ts:492-525`），再乘这个增益，
 * 于是「写进 instanceColor 的亮度 = 增益」对六种宝石色同时成立；门槛是
 * `smoothstep(1.0, 1.03, luminance(texel.rgb))`（`postprocessing/build/index.js:3486` 取亮度、`:3490` 算
 * mask，同 `fxLogic.ts:16-27` 引的那一条），1.25 在 1.0 之上 ⇒ 这条线会发光，且**分量 >1 而亮度 ≤1
 * 那种颜色在这里不算数**（`#4fa8ff` 线性化后亮度只有 0.369，不归一就永远够不着门槛）。
 *
 * 两个不能动的配套条件：
 * - 材质 `opacity` 必须是 1：加性混合下像素拿到的是 `dst + src·α`，α < 1 会把亮度一起乘下去，
 *   「增益就是亮度」这条等式当场作废（`ClearFx.tsx:261-266` 为同一件事写了同一段话）。
 * - 它**不做动画**（不呼吸、不抖）：常驻标记再动就是噪音，而且少了动画就等于少了
 *   `prefers-reduced-motion` 要管的东西 —— 减少动效时这条线原样在那儿，可读性不降级。
 */
const SPECIAL_GAIN = 1.25;
/**
 * 线爆块轴标的截面边长（世界单位）。**不**随层间距放大（跟 `fxLogic.BAR_THICKNESS` 同一个道理：
 * 拉大开的是格间距，不是线的粗细）。给 0.12 而不是直接复用光条的 0.16，是为了两件事在画面上分得开：
 * 光条只沿**成线那几格**拉伸、活 240 ms 就没了；这条沿**整根轴**贯穿体积、活到那颗线爆块被清掉为止。
 */
const SPECIAL_THICKNESS = 0.12;

// 逐帧复用的临时量：回调不重入，模块级即可（同 GemInstances / ClearFx 那两块 MAT/POS/SCL/COL）。
const MAT = new Matrix4();
const QUAT = new Quaternion(); // 标记只有位移与缩放，朝向由几何体自带
const POS = new Vector3();
const SCL = new Vector3();
const TINT = new Color(); // 线爆块轴标的取色临时量（亮度恰为 1 的底色 × SPECIAL_GAIN）
// 单格 / 双格角色的格号暂存数组：常驻，逐帧改写内容，所以传进 syncUnits 也不会新配数组。
const SINGLE: number[] = [0];
const PAIR: number[] = [0, 0];

/**
 * 「一批格 → 单位坐标」的缓存。单位坐标 = `posOf(b, cell, CELL)`（体积已居中、间距已归一），
 * 乘上当前的 spread 才是世界坐标 —— 和 `gemTargets.buildGeom` 的 `unit` 是同一个约定。
 * 缓存自己持有格号副本（`keys`），不引用外面的数组，所以传进来的可以是上面那两块常驻暂存。
 * 它**只**负责把 `posOf` 按在事件频率上，不负责「要不要重摆位置」（那条见文件头纪律第 2 条）。
 */
interface UnitCache {
  /** 这批单位坐标是按哪块棋盘算的（`shown` 一换就得重算） */
  shown: Board | null;
  /** 上次吃进去的格数（含被丢掉的越界格），与 `keys` 一起构成「要不要重算」的判据 */
  source: number;
  keys: Int32Array;
  /** 通过校验的格数 */
  count: number;
  units: Float32Array;
}

const newCache = (): UnitCache => ({
  shown: null,
  source: -1,
  keys: new Int32Array(4),
  count: 0,
  units: new Float32Array(12),
});

function sameKeys(keys: Int32Array, cells: readonly number[], n: number): boolean {
  for (let i = 0; i < n; i++) if (keys[i] !== cells[i]) return false;
  return true;
}

/**
 * 把 `cells` 的单位坐标刷进缓存；格集合与棋盘都没变就原样返回（一次 `posOf` 都不调）。
 * 越界格（换盘那一帧可能拿着旧盘的格号）直接丢掉，而不是描到体积外面去。
 */
function syncUnits(c: UnitCache, shown: Board, cells: readonly number[]): void {
  const n = cells.length;
  if (c.shown === shown && c.source === n && sameKeys(c.keys, cells, n)) return;
  if (c.keys.length < n) c.keys = new Int32Array(n);
  for (let i = 0; i < n; i++) c.keys[i] = cells[i];
  if (c.units.length < n * 3) c.units = new Float32Array(n * 3);
  const total = size(shown);
  let k = 0;
  for (let i = 0; i < n; i++) {
    const cell = cells[i];
    if (cell < 0 || cell >= total) continue;
    const p = posOf(shown, cell, CELL);
    c.units[k * 3] = p[0];
    c.units[k * 3 + 1] = p[1];
    c.units[k * 3 + 2] = p[2];
    k++;
  }
  c.shown = shown;
  c.source = n;
  c.count = k;
}

/**
 * 线爆块轴标的缓存：**按棋盘引用**重算（`shown` 一换就重扫 `special`），所以那趟 O(体积) 的扫描
 * 与 `syncUnits` 里的 `posOf` 一样，只在换盘那一帧发生（事件频率），稳态逐帧一个字节都不做。
 * 与 `UnitCache` 分开一个类型是因为它每条线除了中心还要**轴向**与**线长**（各实例的缩放不同），
 * 而那两样 `UnitCache` 的形态表达不了。
 */
interface SpecialCache {
  /** 这份缓存是按哪块棋盘算的（`shown` 一换就得重扫） */
  shown: Board | null;
  /** 通过校验的线爆块格数 */
  count: number;
  /** count：轴向（0=x 1=y 2=z，与 `fxLogic.AXES` / `board.LINE_AXIS` 同序） */
  axes: Uint8Array;
  /** count：该格的宝石类型（只用来取 FX 底色；越界由 `lightTintOf` 落回白） */
  types: Int16Array;
  /** count：沿轴那条线的格数（= 该轴盘长，`board.axisLen`） */
  lens: Float32Array;
  /** count*3：中心的**单位**坐标（乘当前层间距才得世界坐标，同 `UnitCache.units` 的约定） */
  units: Float32Array;
}

const newSpecialCache = (): SpecialCache => ({
  shown: null,
  count: 0,
  axes: new Uint8Array(0),
  types: new Int16Array(0),
  lens: new Float32Array(0),
  units: new Float32Array(0),
});

/**
 * 重扫 `shown.special`。容量按体积一次给足（线爆块最多不可能多过格子数），所以这里只有「第一次
 * 分配」与「以后永远复用」两条路，没有逐帧增长。
 *
 * 认不出来的 `special` 码**什么都不画**（`specialAxis` 返回 null）：宁可不画也不猜一根轴 ——
 * 猜错会把「清 y 列」预告成「清 x 行」，而这条线的全部意义就是说清是哪根轴。
 */
function syncSpecials(c: SpecialCache, shown: Board): void {
  if (c.shown === shown) return;
  const total = size(shown);
  if (c.units.length < total * 3) {
    c.axes = new Uint8Array(total);
    c.types = new Int16Array(total);
    c.lens = new Float32Array(total);
    c.units = new Float32Array(total * 3);
  }
  let k = 0;
  for (let i = 0; i < total; i++) {
    const code = shown.special[i];
    if (code === LINE_NONE) continue;
    const axis = specialAxis(code);
    if (axis === null) continue;
    const a = axisIndex(axis);
    c.axes[k] = a;
    c.types[k] = shown.types[i];
    c.lens[k] = axisLen(shown, axis);
    const p = posOf(shown, i, CELL);
    c.units[k * 3] = p[0];
    c.units[k * 3 + 1] = p[1];
    c.units[k * 3 + 2] = p[2];
    k++;
  }
  c.shown = shown;
  c.count = k;
}

/**
 * 把一个外壳写进 instance 槽位 `i`：单位坐标 × 层间距，缩放走同一个值。
 * 槽位与缓存里的单位坐标同序（`syncUnits` 只是把越界格挤掉，不重排），所以一个下标就够。
 */
function writeShell(mesh: InstancedMesh, i: number, units: Float32Array, spread: number, scale: number): void {
  POS.set(units[i * 3] * spread, units[i * 3 + 1] * spread, units[i * 3 + 2] * spread);
  SCL.set(scale, scale, scale);
  mesh.setMatrixAt(i, MAT.compose(POS, QUAT, SCL));
}

export function Markers() {
  // 只订阅 dims：它只用来定两个 `InstancedMesh` 的实例容量（预览外壳与线爆块轴标，都 = size(shown)，
  // 同一关内恒定，换关才变）。
  // hovered / selected / previewCells / hint / shown 全在 useFrame 里现读 —— 为它们订阅等于每帧重渲染，
  // 而标记的位置是画在 GPU 上的，不需要 React 参与（同 Picker 的「事件里读实时状态」）。
  const dims = useGame((s) => s.dims);
  const capacity = dims.w * dims.h * dims.d;

  const outlineRef = useRef<Mesh>(null);
  const previewRef = useRef<InstancedMesh>(null);
  const hintRef = useRef<InstancedMesh>(null);
  const specialRef = useRef<InstancedMesh>(null);

  const outline = useRef<UnitCache>(newCache());
  const preview = useRef<UnitCache>(newCache());
  const hint = useRef<UnitCache>(newCache());
  const specials = useRef<SpecialCache>(newSpecialCache());
  // 当前层间距，向 store 收敛（NaN 哨兵：首帧直接对齐，不做「从 0 拉开」的入场，同 GemField）
  const spreadRef = useRef(Number.NaN);

  // instanceColor 提前建好，别让第一颗线爆块炸出来的那一帧中间才把它挂上去：那会让 three 为了一张
  // 属性表重链接一次 program（`ClearFx.tsx:191-204` 引的那条 program-change 判定），而那颗线爆块
  // 正是玩家最不想卡顿的一刻。挂载时一次性建好，之后只 `needsUpdate`。
  useLayoutEffect(() => {
    const mesh = specialRef.current;
    if (mesh !== null && mesh.instanceColor === null) {
      const attr = new InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
      attr.setUsage(DynamicDrawUsage);
      mesh.instanceColor = attr;
    }
  }, [capacity]);

  useFrame((state, dt) => {
    const st = useGame.getState(); // 逐帧现取实时状态，闭包里绝不留 store 快照（同 Picker 的纪律）
    const shown = st.shown;
    const k = lerpK(dt);
    const live = clampSpread(st.spread);
    const sp = Number.isNaN(spreadRef.current) ? live : spreadRef.current + (live - spreadRef.current) * k;
    spreadRef.current = sp;

    // ── 描边框：hovered ?? selected（Task 14 收放后 hover 只在手势里存在，selected 才是常驻的那个）
    const oMesh = outlineRef.current;
    if (oMesh !== null) {
      const cell = st.hovered ?? st.selected;
      const cache = outline.current;
      // 显示与位置**每次都重摆**，不判脏（I1）：从隐藏回到显示时缓存可能判定「格没变」，
      // 而层间距在这期间已经变过并落定，靠脏标记就再也不会重摆，框会停在旧层间距的位置上。
      if (cell === null) {
        oMesh.visible = false;
      } else {
        SINGLE[0] = cell;
        syncUnits(cache, shown, SINGLE);
        if (cache.count === 0) {
          oMesh.visible = false; // 格号不属于这块盘（换盘那一帧才会如此），宁可不画也不描到体积外
        } else {
          const u = cache.units;
          oMesh.visible = true;
          oMesh.position.set(u[0] * sp, u[1] * sp, u[2] * sp);
        }
      }
    }

    // ── 成线预览：一个 InstancedMesh，长度变化只改 count（几何体与材质一直是同一份）
    const pMesh = previewRef.current;
    if (pMesh !== null) {
      syncUnits(preview.current, shown, st.previewCells);
      const n = Math.min(preview.current.count, pMesh.instanceMatrix.count);
      pMesh.count = n;
      if (n > 0) {
        const u = preview.current.units;
        for (let i = 0; i < n; i++) writeShell(pMesh, i, u, sp, PREVIEW_SCALE);
        pMesh.instanceMatrix.needsUpdate = true;
      }
    }

    // ── 提示呼吸：同一套外壳，1.2s 正弦（spec §8：提示复用标记）
    const hMesh = hintRef.current;
    if (hMesh !== null) {
      const swap = st.hint;
      if (swap === null) {
        hMesh.count = 0;
      } else {
        PAIR[0] = swap.a;
        PAIR[1] = swap.b;
        syncUnits(hint.current, shown, PAIR);
        const n = Math.min(hint.current.count, hMesh.instanceMatrix.count);
        hMesh.count = n;
        if (n > 0) {
          const breathe = HINT_SCALE * (1 + HINT_SWING * Math.sin((TAU * state.clock.elapsedTime) / HINT_PERIOD));
          const u = hint.current.units;
          for (let i = 0; i < n; i++) writeShell(hMesh, i, u, sp, breathe);
          hMesh.instanceMatrix.needsUpdate = true;
        }
      }
    }

    // ── 线爆块轴向（spec §5.8）：一颗都没有时 `count = 0`，整块直接跳过 —— 连 instanceMatrix 都不上传，
    // 所以「这一局还没有线爆块」的常态下这条标记的逐帧成本就是零（跟预览外壳一个性质）。
    const spMesh = specialRef.current;
    if (spMesh !== null) {
      const cache = specials.current;
      syncSpecials(cache, shown); // 只在 `shown` 换了引用的那一帧真扫（事件频率）
      const n = Math.min(cache.count, spMesh.instanceMatrix.count);
      spMesh.count = n;
      spMesh.visible = n > 0;
      if (n > 0) {
        for (let i = 0; i < n; i++) {
          const o = i * 3;
          POS.set(cache.units[o] * sp, cache.units[o + 1] * sp, cache.units[o + 2] * sp);
          // 沿它自己那根轴拉伸到**贯穿整条线**（长度 = 该轴盘长 × 层间距 + 两端余量，
          // `fxLogic.barAxisExtent` 与光条同一条算法），另两轴就是线粗。
          const a = cache.axes[i];
          const extent = barAxisExtent(cache.lens[i], sp);
          SCL.set(a === 0 ? extent : SPECIAL_THICKNESS, a === 1 ? extent : SPECIAL_THICKNESS, a === 2 ? extent : SPECIAL_THICKNESS);
          spMesh.setMatrixAt(i, MAT.compose(POS, QUAT, SCL));
          // 亮度 = SPECIAL_GAIN（底色已被 `lightTintOf` 归一到亮度 1，色相跟着那颗宝石走）：
          // 写进 instanceColor 的就是亮度本身，>1 才过 bloom 门槛。见上面 `SPECIAL_GAIN` 那段。
          spMesh.setColorAt(i, lightTintOf(cache.types[i], TINT).multiplyScalar(SPECIAL_GAIN));
        }
        spMesh.instanceMatrix.needsUpdate = true;
        if (spMesh.instanceColor !== null) spMesh.instanceColor.needsUpdate = true;
      }
    }
  });

  return (
    <>
      {/*
        描边框（`FRAME_GEOMETRY`，12 根细条）：depthTest 关闭 + 高 renderOrder + 1.12×（brief Step 2 的
        条件），几何体按评审 I2 换成框。depthWrite 也必须关：标记不写深度才不会把后面要画的宝石挡掉
        （宝石自己走不透明通道、照常写深度）。不透明度给满：细条不再遮宝石，实一点才读得出「就是这一格」，
        而且棱边在角上互相重叠，alpha < 1 时重叠处会多算一层。
        BackSide 保留着与 brief 字面一致；换成细条 + 无光照的 basic 材质后它几乎不影响画面
        （细条很薄，正反面投到屏幕上的面积基本重合），真正在起作用的是 depthTest 与 renderOrder。
      */}
      <mesh ref={outlineRef} scale={OUTLINE_SCALE} renderOrder={OUTLINE_ORDER} visible={false}>
        {/* 几何体归 markerFrame.ts 所有（全场共用）：走 primitive + dispose={null}，同 GemInstances 那份 */}
        <primitive object={FRAME_GEOMETRY} attach="geometry" dispose={null} />
        <meshBasicMaterial
          color="#e8f4ff"
          transparent
          opacity={1}
          side={BackSide}
          depthTest={false}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* 预览外壳（加性混合：叠在暗掉的邻格上会自己发亮，连锁时天然显眼） */}
      <instancedMesh
        ref={previewRef}
        args={[undefined, undefined, capacity]}
        frustumCulled={false}
        renderOrder={PREVIEW_ORDER}
      >
        {/* 几何体归本模块所有：dispose={null} 免得 R3F 把另一个外壳标记共用的那份一起带走 */}
        <primitive object={BOX} attach="geometry" dispose={null} />
        <meshBasicMaterial
          color="#7fe3ff"
          transparent
          opacity={0.22}
          blending={AdditiveBlending}
          side={BackSide}
          depthTest={false}
          depthWrite={false}
          toneMapped={false}
        />
      </instancedMesh>

      {/*
        提示外壳：呼吸的就是这一对格。橙黄与第 4 种宝石（#ffc94f 圆晶）本来就相近，区分靠的是呼吸
        动画 + 它旁边那格的描边框，不是靠色相；要更跳就改这里（Task 18 调参）。
      */}
      <instancedMesh
        ref={hintRef}
        args={[undefined, undefined, HINT_CAPACITY]}
        frustumCulled={false}
        renderOrder={HINT_ORDER}
      >
        <primitive object={BOX} attach="geometry" dispose={null} />
        <meshBasicMaterial
          color="#ffd166"
          transparent
          opacity={0.3}
          blending={AdditiveBlending}
          side={BackSide}
          depthTest={false}
          depthWrite={false}
          toneMapped={false}
        />
      </instancedMesh>

      {/*
        线爆块轴标（spec §5.8）：一颗线爆块一个 instance，沿它自己记录的轴拉伸成一条贯穿整条线的细条。
        材质与 `ClearFx` 的光条同一路数：`color="#ffffff"` 只是让 `instanceColor` 单独说话（两条乘法见
        `ClearFx.tsx:191-197` 引的那两条 USE_COLOR 分支），`opacity={1}` 是**必须**的而不是随手给满 ——
        加性混合下像素拿的是 `dst + src·α`，α 掉下来会把「写进去的亮度 = SPECIAL_GAIN」这条等式一起乘掉。
        容量按体积给（`capacity`）：线爆块不可能多过格子数，而一颗都没有时 `count = 0`，一个 instance
        都不画。`frustumCulled={false}`：这条线长到跨过整个体积，包围球算的是**未拉伸**的单位立方，
        留着裁剪会在相机贴近时把该画的那条裁掉（预览外壳同一条理由）。
      */}
      <instancedMesh
        ref={specialRef}
        args={[undefined, undefined, capacity]}
        frustumCulled={false}
        renderOrder={SPECIAL_ORDER}
        visible={false}
      >
        <primitive object={BOX} attach="geometry" dispose={null} />
        <meshBasicMaterial
          color="#ffffff"
          transparent
          opacity={1}
          blending={AdditiveBlending}
          depthTest={false}
          depthWrite={false}
          toneMapped={false}
        />
      </instancedMesh>
    </>
  );
}
