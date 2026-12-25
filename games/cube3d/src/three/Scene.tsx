/**
 * 灯光、本地环境、背景渐变与边界盒（spec §8 的 场景 / 灯光 / 环境反射 三行，brief Step 1）。
 *
 * 职责就四件事：这个体积**被什么照着**、**反射着什么**、**背后是什么**、**边界在哪儿**。不碰规则、
 * 不碰交互、不碰 HUD。
 *
 * 1. **零网络请求（硬约束，brief Step 2 的那条断网实测）**：`<Environment>` 只带 `<Lightformer>` 子节点，
 *    绝不传 `preset` / `files`。drei 的分派是「有 children 就走 portal」（`drei/core/Environment.js:186`），
 *    而**只有** `EnvironmentCube` 会调 `useEnvironment()` 去 `useLoader` 抓文件（同文件 `:68`）；
 *    portal 那条路把子节点渲进本地的 `WebGLCubeRenderTarget`（`:110-114`、`:145-148`），一次网络请求
 *    都不发。反过来说 `preset` 的落点是 `useEnvironment.js:8` 那个 `raw.githack` CDN（`:21` 把它塞进
 *    `path`，`:43` 才是真正发请求的 `useLoader`）—— 传了就联网，所以这里连 `files` 都不出现。
 *    `Lightformer` 本体也只是一张 `meshBasicMaterial` 的面片（`drei/core/Lightformer.js:41-60`），
 *    它的 `map` 类型是 `THREE.Texture` 而不是 URL（`Lightformer.d.ts:6`），没有能抓东西的入口。
 * 2. **订阅只有 `dims` 与 `spread`**（读取端一律 `clampSpread`，同 `GemField.tsx:139-140`）。别的都不订：
 *    灯光与背景只跟**体积尺寸**和**层间距**有关，`shown` / `phase` / `hovered` 一变就重铺整棵灯光子树
 *    是纯粹的浪费。逐帧要用的层间距在 `useFrame` 里 `getState()` 现取（同 Markers 的纪律），不进闭包。
 * 3. **常量分两处**：有第二个消费者的（颜色 / 位置 / 尺寸，阴影算式与边界盒都要用）在 `sceneFit.ts`；
 *    只有一个消费者又纯表现的（各灯 intensity、`shadow-mapSize`、`resolution`、边界盒 opacity）留在
 *    下面的 JSX 上，跟 brief 逐字对。
 */
import { Environment, Lightformer } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { BackSide, Color, type DirectionalLight, type LineSegments } from "three";
import type { BoardSpec } from "../game/board";
import { clampSpread, useGame } from "../state/store";
import { computeFraming } from "./cameraFraming";
import { lerpK } from "./gemTargets";
import { BG_HEX } from "./gems";
import {
  BG_SPHERE_RADIUS,
  createBoundsEdges,
  GRADIENT_BOTTOM_HEX,
  GRADIENT_TOP_HEX,
  HEMI_GROUND_HEX,
  HEMI_SKY_HEX,
  KEY_LIGHT_HEX,
  KEY_LIGHT_POS,
  RIM_LIGHT_HEX,
  RIM_LIGHT_POS,
  fitShadowCamera,
} from "./sceneFit";

/**
 * 背景渐变球的两份颜色，模块级建一次：`Color` 收 hex 时按 sRGB 解释、存进 three 的**工作色空间（线性）**，
 * 片元末尾那行 `<colorspace_fragment>` 再按渲染目标要求的色空间写回去 —— 于是落到画布上正好是
 * `sceneFit.ts` 里那两个 hex。除创建之外没有任何一处写 uniform（brief Step 1 的「不做每帧 uniform 写入」）。
 *
 * 将来要给天空加昼夜动画的人注意：R3F 对 ShaderMaterial 的 `uniforms` 有专门一条分支，会把每个
 * `{ value }` 外壳**复制**进材质自己的 uniforms 对象、只共享 `value` 里那个对象
 * （fiber `applyProps`，`dist/events-e51d7528.esm.js:503-513`，注释原文 "keep a stable target reference"；
 * 文件名里那段哈希会随 fiber 版本变）。
 * 所以 `SKY_UNIFORMS.uTop.value = 新色` 不会生效，要写就得改那个 Color 本身（`.value.copy(新色)`）。
 */
const SKY_UNIFORMS = {
  uBottom: { value: new Color(GRADIENT_BOTTOM_HEX) },
  uTop: { value: new Color(GRADIENT_TOP_HEX) },
};

const SKY_VERTEX = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize( position );
  gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`;

/**
 * 片元末尾那行 `#include <colorspace_fragment>` 是整个背景里最不好查的一处，别顺手删掉。
 *
 * 自定义 ShaderMaterial 也吃 three 的前缀：`WebGLProgram.js:763-790` 给非 Raw 材质把 `#version 300 es`、
 * `gl_FragColor`、`varying` 都 define 好（所以 GLSL 1.00 风格的写法在这里是对的），`:740-741` 备好
 * `linearToOutputTexel()`，`:756` 的 resolveIncludes 再把那一行展开成
 * `gl_FragColor = linearToOutputTexel( gl_FragColor )`（`ShaderChunk/colorspace_fragment.glsl.js`）。
 * 于是两个 uniform 只要交**工作色空间（线性）**的值，落到画布上就正好是 `sceneFit.ts` 里那两个 hex。
 *
 * 少了这一行不会报错，只会安静地把线性值当 sRGB 写进帧缓冲：深色端整片压成死黑。Task 18 接上
 * composer 之后，也还是这一行让输出跟着渲染目标的色空间走。
 * （`toneMapped` 是另一件事：本 ShaderMaterial 没 include `<tonemapping_fragment>`，色调映射本来就不参与。）
 */
const SKY_FRAGMENT = /* glsl */ `
uniform vec3 uBottom;
uniform vec3 uTop;
varying vec3 vDir;
void main() {
  // 两色竖直插值：球面方向的 y 折进 0..1 再走 smoothstep 曲线（直线插值会让天顶那半几乎一整片同色）。
  // 两个端点在 t=0 / t=1 原样保留，所以地平色仍是精确的 BG_HEX。
  float t = clamp( vDir.y * 0.5 + 0.5, 0.0, 1.0 );
  t = t * t * ( 3.0 - 2.0 * t );
  gl_FragColor = vec4( mix( uBottom, uTop, t ), 1.0 );
  // 色空间的最后一程交给 three，理由见 SKY_FRAGMENT 上面的注释
  #include <colorspace_fragment>
}`;

/**
 * 环境面板：本地生成的一张立方图，**只进反射与 IBL，不当背景**（`background` 保持默认 false，drei 才
 * 不去动 `scene.background` —— `Environment.js:36-37` 里 `background` 为假时只写 `environment`），
 * 玩家看到的天空仍是上面那颗渐变球。立方相机在原点，抓住的是**方向**，所以面板位置只决定亮斑从哪边来，
 * 不需要跟 spread 联动；尺寸取「比最大体积大一圈」即可。
 *
 * 颜色全部复用场景里已有的三支（主光 / 轮廓光 / 半球天色），不新增色相。`intensity` 会被 drei 乘进
 * 面片颜色（`Lightformer.js:24-27`），立方图是 HalfFloat（`Environment.js:112`），所以 >1 是有效的 HDR 值。
 *
 * **模块级常量元素**是有原因的：drei 的 portal 把 `children` 放进了那个 `useLayoutEffect` 的依赖
 * （`Environment.js:134`），children 一换引用就会把六面立方图重渲一遍；钉成常量，滑杆动的时候它就别来凑热闹。
 */
const ENV_PANELS = (
  <>
    {/* 顶部主光面板：宝石顶面那道横向高光 */}
    <Lightformer form="rect" color={KEY_LIGHT_HEX} intensity={2.4} scale={[18, 7, 1]} position={[0, 12, 3]} />
    {/* 左后侧冷色面板：暗面的反射有走向，不至于糊成一片灰 */}
    <Lightformer form="rect" color={RIM_LIGHT_HEX} intensity={1.6} scale={[12, 12, 1]} position={[-14, 1, -10]} />
    {/* 右下方一大片天色弱面板：从下往上看时宝石的底面也不是纯黑 */}
    <Lightformer form="ring" color={HEMI_SKY_HEX} intensity={0.7} scale={[24, 24, 1]} position={[10, -9, 7]} />
  </>
);

/**
 * 边界盒：12 条棱标出 `w×h×d` 的范围（spec §8「极淡线框」，brief 的 `opacity 0.12`）。
 *
 * **尺寸在几何体、层间距在对象缩放**，两件事分开是有原因的（算式与去重结论在 `sceneFit.createBoundsEdges`）：
 * - 几何体只跟 `dims` 走（换关才变）。换关时上一份在 effect 清理里 `dispose()`：React 先跑旧清理再跑新
 *   effect，而那时 mesh 已经挂着新几何体了，所以旧的既不会被画到也不会漏在 GPU 上。`useMemo` 只作
 *   缓存用，即使将来 React 重跑它，旧值照样会经过那条清理被释放。
 * - 层间距每帧朝 store 收敛（同 `Markers` / `GemField` 的 `lerpK`）：盒子跟宝石一起散开，而不是先一步到位。
 *   它只是一个**均匀缩放**，所以滑杆与逐帧 lerp 都不碰几何体，也不分配任何东西；收敛到位就停笔，
 *   稳态每帧只剩一次 `getState()` 与一次减法。
 */
function BoundsBox({ dims }: { dims: BoardSpec }) {
  const edges = useMemo(() => createBoundsEdges(dims.w, dims.h, dims.d), [dims]);
  useEffect(() => () => edges.dispose(), [edges]);

  const ref = useRef<LineSegments>(null);
  // NaN 哨兵 = 首帧直接对齐，不做「从 0 拉开」的入场（同 Markers / GemField）
  const now = useRef(Number.NaN);

  useFrame((_, dt) => {
    const mesh = ref.current;
    if (mesh === null) return;
    const target = clampSpread(useGame.getState().spread); // 逐帧现取，闭包绝不留 store 快照
    const prev = now.current;
    const next = Number.isNaN(prev) ? target : prev + (target - prev) * lerpK(dt);
    if (Number.isNaN(prev) || Math.abs(next - prev) > 1e-5) {
      now.current = next;
      mesh.scale.setScalar(next);
    }
  });

  return (
    // geometry 走 prop：R3F 卸载时只对**它自己创建的实例**调 dispose（fiber 的 `removeChild` →
    // `disposeOnIdle(child.object)`，`dist/events-e51d7528.esm.js:16788-16810`），传进去的几何体它不碰 ——
    // 正好交给上面那条 effect 自己收尾。材质是 JSX 子节点（R3F 建的），卸载时由 R3F 收走。
    <lineSegments ref={ref} geometry={edges}>
      <lineBasicMaterial color={RIM_LIGHT_HEX} transparent opacity={0.12} depthWrite={false} />
    </lineSegments>
  );
}

export function Scene() {
  // dims 只在换关时换引用；spread 只在滑杆输入时变（`CameraRig.tsx:40` 订的是同一个，两边同步）
  const dims = useGame((s) => s.dims);
  const spread = useGame((s) => s.spread);
  // 读取端也要 clamp：store 只在写入端（setSpread）夹，`useGame.setState({ spread })` 绕过它
  const sp = clampSpread(spread);
  // 半径只有一个来源：computeFraming（= 体积包围球 = 边界盒的半对角线）。阴影相机、中心点光都从它推。
  const { radius } = computeFraming(dims.w, dims.h, dims.d, sp);
  const shadow = fitShadowCamera(radius);

  const keyRef = useRef<DirectionalLight>(null);
  useLayoutEffect(() => {
    // three 只在**建阴影图那一次**重算阴影相机的投影矩阵：`updateProjectionMatrix()` 那句
    // （`WebGLShadowMap.js:277`）在 `if ( shadow.map === null || typeChanged )`（`:203`）那个块里。
    // 也就是说换关 / 拉层间距时光改 `shadow-camera-left` 之类是不够的 —— 正交矩阵会一直停在第一次
    // 那张框上（体积涨出去了才发现在框外）。props 在同一次 commit 的 mutation 阶段已写进相机，
    // 这里（layout 阶段）补一刀重算，正好赶在第一帧渲染之前。
    keyRef.current?.shadow.camera.updateProjectionMatrix();
  }, [shadow.extent, shadow.near, shadow.far]);

  return (
    <>
      {/* 天空的兜底底色。渐变球把机位整个包住，所以正常情况下看不见它 —— 它管的是首帧与球之外
          （以及哪天球被裁掉时不至于露出一片白）。跟 X-ray 的淡出终点同一个 hex。 */}
      <color attach="background" args={[BG_HEX]} />

      {/* 半球光：天色 / 落地色（spec §8 灯光那行），给整体一个「上面冷、下面压住」的基调 */}
      <hemisphereLight color={HEMI_SKY_HEX} groundColor={HEMI_GROUND_HEX} intensity={0.55} />

      {/* 主光（brief：#fff7ea @ 2.2，从 (6,10,7)）。投影。 */}
      <directionalLight
        ref={keyRef}
        color={KEY_LIGHT_HEX}
        intensity={2.2}
        position={KEY_LIGHT_POS}
        castShadow
        shadow-mapSize={[1024, 1024]}
        // 正交视锥按包围球适配（`fitShadowCamera`）：球投出来是半径 R 的圆盘，半宽 R*1.02 罩得住，
        // near 0.1 保证最大体积拉满层间距时最靠灯的宝石仍在近裁剪面之前。
        shadow-camera-left={-shadow.extent}
        shadow-camera-right={shadow.extent}
        shadow-camera-top={shadow.extent}
        shadow-camera-bottom={-shadow.extent}
        shadow-camera-near={shadow.near}
        shadow-camera-far={shadow.far}
      />

      {/* 背面冷色轮廓光（brief：#7fa6d8 @ 0.8，从 (-6,-2,-7)）：不投影，只把宝石背光的那半边从背景里抠出来 */}
      <directionalLight color={RIM_LIGHT_HEX} intensity={0.8} position={RIM_LIGHT_POS} />

      {/* 体积中心一个低强度点光（brief：#ffffff @ 0.35，distance = R*4）：外面那圈会把里面的格挡成
          纯黑（spec §8 点名的问题），从中心打一发把内层抬起来。原点 = 体积中心（`Markers` / `GemField`
          的格心坐标都以原点为中心，轨道中心也是原点）。distance 按 R 走，拉大层间距时覆盖范围跟着长。 */}
      <pointLight color="#ffffff" intensity={0.35} distance={radius * 4} />

      {/* 背景：一个大球内侧的两色竖直渐变（brief Step 1）。半径的推导见 `sceneFit.BG_SPHERE_RADIUS`
          —— 它必须一直包住最远的机位（5R）又留在 `CAMERA_FAR` 之内。
          renderOrder 负数 = 不透明队列里第一个画；depthWrite 关掉，免得天空占深度把后面的东西挡掉。
          视锥剔除关掉：球心在原点、相机在球内，本来永远可见，省下每帧一次包围球测试。 */}
      <mesh renderOrder={-1} frustumCulled={false}>
        <sphereGeometry args={[BG_SPHERE_RADIUS, 32, 16]} />
        <shaderMaterial
          uniforms={SKY_UNIFORMS}
          vertexShader={SKY_VERTEX}
          fragmentShader={SKY_FRAGMENT}
          side={BackSide}
          depthWrite={false}
          // 天空不走色调映射：对内置材质这个开关才起作用（决定程序里的 TONE_MAPPING define，
          // `WebGLProgram.js:733-735`），而自定义 ShaderMaterial 本来就没 include `<tonemapping_fragment>`；
          // 显式写出来是标明「这两个 hex 就是要原样落到画布上」。
          toneMapped={false}
        />
      </mesh>

      <BoundsBox dims={dims} />

      {/* 本地环境（resolution 128，brief）。**只有子节点**：没有 preset / files 就没有网络请求，
          推导链在文件头第 1 条。 */}
      <Environment resolution={128}>{ENV_PANELS}</Environment>
    </>
  );
}
