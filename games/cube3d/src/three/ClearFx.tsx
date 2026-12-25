/**
 * 消除表现（spec §8「消除表现」那行，brief Step 2）：一条成线一道沿轴拉伸的光条 + 一层碎片粒子。
 *
 * 为什么这两个东西非得在这里（裁定 3，Task 13 留下的账）：`gemTargets.buildGeom` 的缩放通道
 * **故意**表达不了「这一格刚被消除」—— 已被重力重新填满的格一缩没，就把刚落进来的宝石藏整层
 * （`gemTargets.ts:54-55`）。因此「刚炸开」这件事从这里表达：留在盘里的空格由宝石场自己缩到 0，
 * 被补满的格靠光条与碎片喊出来。画面上少了这一层，消除就只剩分数在跳。
 *
 * 四件事：
 *
 * 1. **光条 = 一个 `InstancedMesh`**（容量 `BAR_CAPACITY`，一次建好）：几何体是单位立方，
 *    **沿哪根轴拉伸只问 `MatchLine.axis`**（`match.ts:4`），不问两点做差 —— T/L 形里两条线共用
 *    一个交点，只有规则层知道每条线的走向。中心是单位坐标 × 当前层间距，与 `Markers` / `GemField`
 *    同一条 `lerpK` 收敛，拉滑杆时光条跟宝石一起散开。
 * 2. **碎片 = 一个 `Points`**，两条 attribute 按**上限 240 一次分配**，逐层就地覆写 + `needsUpdate`
 *    （brief Step 2 的「每层重置的 attribute」）；少画的尾巴交给 `drawRange`，不重排也不新建缓冲。
 *    位置是解析积分（`fxLogic.writeBurst`），既不需要「上一帧位置」那份状态，也不会被一个大 `dt`
 *    甩出画面。
 * 3. **亮度是 HDR 的，而且比的确实是亮度**：底色来自 `fxLogic.lightTintOf`（**亮度恰为 1** 的线性色），
 *    再乘一个增益写进 `instanceColor` / `color`，于是「写进缓冲的亮度 = 那个增益」对六种宝石色同时成立。
 *    `luminanceThreshold 1.0` 的门槛是 `smoothstep(1.0, 1.03, luminance(texel.rgb))`
 *    （`postprocessing/build/index.js:3486`/`:3490`），`luminance()` 是 REC709 加权和
 *    （`three.module.js:6104-6118`）—— 光条自己那一层的亮度 ≤1 就一点都不发光（第 1 层正是如此，
 *    连锁第 2 层起才发光），而亮度 >1 时加性混合会把像素顶到 clipping 以上，核心发白、边缘留色。
 *    见 `Effects.tsx` 与 `fxLogic.ts` 各自文件头那条推导链。
 * 4. **减少动效时反馈仍在**（brief Step 2 + spec §8 降级行）：光条本来就是**位置不动**的淡入淡出，
 *    `prefers-reduced-motion: reduce` 只拿走亮度抖动与粒子，不拿走光条本身。裁决集中在
 *    `fxLogic.fxPlan`，那条有单测。
 *
 * 四条纪律（沿用 `Markers` / `GemField` 的写法）：
 *
 * - **逐帧零分配**：模块级 `MAT/QUAT/POS/SCL/COL/SCALE3`，临时量都不在 `useFrame` 里 new。
 *   新配的数组只有两块：`planBars` 的格号表（**换层那一帧**，事件频率）与挂载时的 GPU 缓冲。
 * - **订阅只有减弱动效那一条**：`clearedNow` / `chainShown` / `resolution` / `shown` / `spread`
 *   全在 `useFrame` 里 `getState()` 现取（换层是数组**引用**换了，比引用就知道该重铺）。
 * - **换层不重建资源**：光条与碎片的容量都是常量（与 `dims` 无关），换关、换层、粒子变少都只改
 *   `count` / `drawRange`。几何体自己造自己 `dispose()`。
 * - **不读 `rng` / `pending*`**（渲染层合同），碎片的随机数用的是本组件自持有的 `mulberry32`
 *   实例（`game/rng.ts` 是纯函数，与规则的 rng 毫无关系）。
 */
import { useFrame } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  type InstancedMesh,
  InstancedBufferAttribute,
  Matrix4,
  type Points,
  Quaternion,
  Vector3,
} from "three";
import type { Axis } from "../game/board";
import { mulberry32 } from "../game/rng";
import { clampSpread, useGame } from "../state/store";
import {
  BAR_CAPACITY,
  type BarPlan,
  type Burst,
  createBurst,
  fxPlan,
  flashEnvelope,
  isDegraded,
  lightTintOf,
  type FxPlan,
  PARTICLE_CAP,
  particleFade,
  planBars,
  seedBurst,
  barAxisExtent,
  barShimmer,
  writeBarScale,
  writeBurst,
  AXES,
} from "./fxLogic";
import { lerpK } from "./gemTargets";

/** 「这一层没有光条」的常驻空表：换层/收尾时把 `fx.bars` 指向它，不为此新配数组。 */
const NO_BARS: BarPlan = {
  centers: new Float32Array(0),
  lengths: new Float32Array(0),
  axes: new Uint8Array(0),
  types: new Int16Array(0),
  count: 0,
};

/** 绘制次序：都在透明通道里，压在 `Markers` 的 10 / 20 / 30 之上（`Markers.tsx:81-83`）。 */
const BAR_ORDER = 40;
const PARTICLE_ORDER = 50;

/** 碎片点的大小（世界单位，`sizeAttenuation` 后按透视缩小）。 */
const PARTICLE_SIZE = 0.16;
/** 亮度抖动频率（Hz）。只有 `fxPlan.shimmer` 为真时才参与。 */
const SHIMMER_HZ = 4;
const TAU = Math.PI * 2;

// 逐帧复用的临时量：回调不重入，模块级即可（同 `GemInstances.tsx:45-51`）。
const MAT = new Matrix4();
const QUAT = new Quaternion(); // 光条只有位移与缩放：盒子沿轴拉伸，不需要转向
const POS = new Vector3();
const SCL = new Vector3();
const COL = new Color();
const SCALE3 = new Float32Array(3);

/** 媒体查询：brief Step 2 与 spec §8 降级行都认这一条。 */
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

/**
 * 系统「减少动效」开关（订阅式）。
 *
 * 读初值 + 订阅 `change`：玩家在浏览器 devtools 里改模拟偏好、或系统设置现改，**不必重载页面**就生效
 * （brief Step 3 的验收写的虽是「重载后」，但重载只是最省事的那条路）。
 * **生效的准确时刻**：`fx.shimmer` / 粒子开关是**换层那一帧**从 `fxPlan` 快照进 `fxRef` 的
 * （见下面 `useFrame` 里那条换层分支），所以正在播的那一层会照旧跑完（≤540 ms），
 * 从**下一次消除**起才是新档位 —— 「不重载就生效」不等于「本层中途立刻改口」。
 * `matchMedia` 缺失时按「不减少」处理：那属于能力探测失败，宁可按默认表现走，也不要整棵 R3F 子树抛错。
 */
function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia(REDUCED_MOTION_QUERY);
    setReduced(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return reduced;
}

/** 换层时要重铺的那点状态（一块常驻对象，逐层就地改写）。 */
interface FxState {
  /** 上一次铺的是哪个 `clearedNow`（store 每层换新数组，所以比引用就知道换层了） */
  seen: number[] | null;
  bars: BarPlan;
  burst: Burst;
  /** 本层已经过的毫秒数（光条与碎片各自按自己的寿命取包络） */
  ageMs: number;
  gain: number;
  shimmer: boolean;
  barLifeMs: number;
  particleLifeMs: number;
}

export function ClearFx() {
  const reduced = useReducedMotion();
  // 逐帧要读最新的减弱动效值，但 `useFrame` 的闭包停在订阅那次渲染上，所以另存一份 ref
  const reducedRef = useRef(reduced);
  reducedRef.current = reduced;

  const barsRef = useRef<InstancedMesh>(null);
  const pointsRef = useRef<Points>(null);
  const spreadRef = useRef(Number.NaN); // NaN 哨兵：首帧直接对齐，不做「从 0 拉开」（同 Markers / Scene）
  const rngRef = useRef(mulberry32((Date.now() ^ 0x5f3759df) | 0));

  const fxRef = useRef<FxState>({
    seen: null,
    bars: NO_BARS,
    burst: createBurst(PARTICLE_CAP),
    ageMs: 0,
    gain: 1,
    shimmer: true,
    barLifeMs: 0,
    particleLifeMs: 0,
  });

  // 光条的单位立方：全场仅此一份，自己造自己 dispose（R3F 对 `geometry` prop 形式的对象不动手，
  // 见 `Scene.tsx:150-152` 引的那条 removeChild 分支）。
  const barGeom = useMemo(() => new BoxGeometry(1), []);
  useEffect(() => () => barGeom.dispose(), [barGeom]);

  // 碎片的 GPU 缓冲：**容量**在这里定一次（240，与 dims 无关），之后永远是同一份。
  // 降级只是把「本层给多少个」夹小（`fxPlan.cap`），从不换缓冲。
  const gpu = useMemo(() => {
    const pos = new Float32Array(PARTICLE_CAP * 3);
    const col = new Float32Array(PARTICLE_CAP * 3);
    const posAttr = new BufferAttribute(pos, 3).setUsage(DynamicDrawUsage);
    const colAttr = new BufferAttribute(col, 3).setUsage(DynamicDrawUsage);
    const geom = new BufferGeometry();
    geom.setAttribute("position", posAttr);
    geom.setAttribute("color", colAttr);
    geom.setDrawRange(0, 0); // 第一次炸开之前一个点都不画
    return { geom, pos, col, posAttr, colAttr };
  }, []);
  useEffect(() => () => gpu.geom.dispose(), [gpu]);

  // instanceColor 提前建好，别让它在第一次炸开那一帧中间冒出来：fragment 侧的 `USE_COLOR` 是靠
  // `parameters.instancingColor` 才打开的（`three.module.js:6677`），链路上有两次乘法：
  // `color_vertex`（`three.module.js:341`）把 `instanceColor.rgb` 乘进 `vColor`，
  // `color_fragment`（`three.module.js:335`）再把 `vColor` 乘进 `diffuseColor`。
  // 晚到的 instanceColor 确实会触发重链接 program
  // （`three.module.js:18315-18319` 那条 `materialProperties.instancingColor === false && object.instanceColor !== null`
  // 的 program-change 判定）—— 但为了一张属性表在「正在闪」那一帧重编译一次着色器，是白送的卡顿。
  useLayoutEffect(() => {
    const mesh = barsRef.current;
    if (mesh !== null && mesh.instanceColor === null) {
      mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(BAR_CAPACITY * 3), 3);
      mesh.instanceColor.setUsage(DynamicDrawUsage);
    }
  }, []);

  useFrame((state, dt) => {
    const st = useGame.getState(); // 逐帧现取，闭包绝不留 store 快照（同 Markers / GemField）
    const fx = fxRef.current;

    // 层间距朝 store 收敛：与宝石场同一条 `lerpK`，于是滑杆一动，光条跟宝石一起散开
    const live = clampSpread(st.spread);
    const sp = Number.isNaN(spreadRef.current) ? live : spreadRef.current + (live - spreadRef.current) * lerpK(dt);
    spreadRef.current = sp;

    // ── 换层：重铺光条与碎片（**只在这里**读 resolution / layerIndex / chainShown）
    if (st.clearedNow !== fx.seen) {
      fx.seen = st.clearedNow;
      fx.ageMs = 0;
      const layer = st.resolution !== null ? st.resolution.layers[st.layerIndex] : undefined;
      if (st.clearedNow.length === 0 || layer === undefined) {
        // 连锁收尾（store 把 clearedNow 换成空数组）与任何对不上号的层：立刻收干净，
        // 不留一道旧光条挂在下一关的盘上。
        fx.bars = NO_BARS;
        fx.burst.count = 0;
      } else {
        const chain = Math.max(1, st.chainShown);
        const plan: FxPlan = fxPlan(chain, reducedRef.current, isDegraded());
        fx.gain = plan.gain;
        fx.shimmer = plan.shimmer;
        fx.barLifeMs = plan.barLifeMs;
        fx.particleLifeMs = plan.particleLifeMs;
        fx.bars = planBars(st.shown, layer.lines, BAR_CAPACITY);
        if (plan.particles) {
          seedBurst(fx.burst, st.shown, st.clearedNow, layer.clearedTypes, chain, sp, rngRef.current.next, plan.cap);
        } else {
          fx.burst.count = 0; // 减少动效：不冒碎片，光条的淡入淡出就是全部反馈
        }
      }
    }

    fx.ageMs += dt * 1000;

    // ── 光条：亮度走包络（40ms 起振 + 幂衰减），位置一动不动
    const barsMesh = barsRef.current;
    if (barsMesh !== null) {
      const env = flashEnvelope(fx.ageMs, fx.barLifeMs);
      // 包络归零（还没起振或已经闪完）就整批撤掉：count = 0 时连 instanceMatrix 都不上传
      const n = env > 0 ? Math.min(fx.bars.count, barsMesh.instanceMatrix.count) : 0;
      barsMesh.count = n;
      barsMesh.visible = n > 0;
      if (n > 0) {
        const bars = fx.bars;
        const phase = state.clock.elapsedTime * TAU * SHIMMER_HZ;
        for (let i = 0; i < n; i++) {
          const o = i * 3;
          POS.set(bars.centers[o] * sp, bars.centers[o + 1] * sp, bars.centers[o + 2] * sp);
          const axis: Axis = AXES[bars.axes[i]] ?? "x";
          writeBarScale(axis, barAxisExtent(bars.lengths[i], sp), SCALE3, 0);
          SCL.set(SCALE3[0], SCALE3[1], SCALE3[2]);
          barsMesh.setMatrixAt(i, MAT.compose(POS, QUAT, SCL));
          // 亮度 = fxLogic.barGain（连锁越深越高）× 抖动（减少动效下原样返回）× 包络。底色亮度是 1，
          // 所以**这个乘积就是写进 instanceColor 的亮度**：第 1 层 0.85 在 bloom 门槛 1.0 之下（干净亮带、
          // 不发光），第 2 层起 1.30+ 才是过曝。缓冲是 HalfFloat 且渲进渲染目标时不做色调映射，>1 原样留着。
          const gain = barShimmer(fx.gain, phase + i * 1.7, fx.shimmer) * env;
          lightTintOf(bars.types[i], COL).multiplyScalar(gain);
          barsMesh.setColorAt(i, COL);
        }
        barsMesh.instanceMatrix.needsUpdate = true;
        if (barsMesh.instanceColor !== null) barsMesh.instanceColor.needsUpdate = true;
      }
    }

    // ── 碎片：解析积分写进同一对缓冲，尾巴用 drawRange 切掉
    const points = pointsRef.current;
    if (points !== null) {
      // 淡出已经归零（碎片闪完、下一层还没炸）就整批撤掉：不画、也不再上传那两块缓冲。
      // 判据用 `particleFade` 本身而不是「age > life」，与 `writeBurst` 里乘的是同一个函数，不会漂开。
      const alive = fx.burst.count > 0 && particleFade(fx.ageMs, fx.particleLifeMs) > 0;
      const n = alive ? writeBurst(gpu.pos, gpu.col, fx.burst, fx.ageMs, fx.particleLifeMs) : 0;
      points.geometry.setDrawRange(0, n);
      points.visible = n > 0;
      if (n > 0) {
        gpu.posAttr.needsUpdate = true;
        gpu.colAttr.needsUpdate = true;
      }
    }
  });

  return (
    <>
      {/*
        光条：加性混合 + depthTest 关闭。关深度测试是**必须**的而不是锦上添花 —— 光条标的是体积
        **内部**那条线，留着深度测试就会被外层宝石整条挡住，而这正是本功能要解决的「里面炸了看不见」。
        与 `Markers` 的预览外壳同一个理由（`Markers.tsx:265-282`）。`toneMapped` 见下面那段注释。
      */}
      <instancedMesh
        ref={barsRef}
        args={[undefined, undefined, BAR_CAPACITY]}
        geometry={barGeom}
        frustumCulled={false}
        renderOrder={BAR_ORDER}
        visible={false}
      >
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

      {/*
        碎片：一个 Points、240 个点封顶。没有贴图（硬约束：零外部资源），点就是方的 ——
        加性混合 + 出生亮度 1.1–1.9，读起来是火星而不是色块，而且省掉一份 CanvasTexture。
        那个亮度在 bloom 门槛 1.0 之上 ⇒ 碎片**出生那几十毫秒是真的在发光**；`particleFade` 是平方衰减，
        尾巴很快掉回门槛之下，变成冷却的暗火星（`fxLogic.PARTICLE_GAIN_MIN/MAX` 与那条测试是同一套数）。
        `vertexColors` 提供逐片颜色（three 会为 instanceColor/vertexColors 打开 USE_COLOR，
        `three.module.js:6677`），每片的淡出就是靠把颜色**乘暗**做的：加性混合下「变暗」与「变透明」
        等价，于是不需要逐片 alpha，也就没有半透明排序问题。

        `toneMapped={false}` 与光条那两处同理：composer 挂着时 `gl.toneMapping` 被强制成
        NoToneMapping（`@react-three/postprocessing` 的 `src/EffectComposer.tsx:336-342`），
        而且场景是渲进**渲染目标**、three 本来就不做色调映射（`three.module.js:7295`），
        所以这个开关**今天不起作用**。写它是为了那句「谁以后加 ToneMapping effect / composer 卸载后
        护栏恢复 ACES（那里是引用计数的 property guard：`src/EffectComposer.tsx:337` 记账并强制
        NoToneMapping，卸载时 `:340` 调 `release`，而 `release` 只在值仍是那个强制值时才把原值写回去
        —— 同文件 `:96-97`）时，这几处 HDR 亮度不该先被色调曲线压掉一层」—— 裁定 1 让 Markers
        那三处一起加上，同一个理由。
      */}
      <points
        ref={pointsRef}
        geometry={gpu.geom}
        frustumCulled={false}
        renderOrder={PARTICLE_ORDER}
        visible={false}
      >
        <pointsMaterial
          color="#ffffff"
          vertexColors
          size={PARTICLE_SIZE}
          sizeAttenuation
          transparent
          opacity={1}
          depthTest={false}
          depthWrite={false}
          blending={AdditiveBlending}
          toneMapped={false}
        />
      </points>
    </>
  );
}
