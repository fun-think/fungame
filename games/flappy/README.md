# WINGDASH · 扑翼飞行

用 Three.js（React Three Fiber）实现的 3D 扑翼飞行小游戏：一只低多边形小鸟在草地上空穿行于水管之间，
点击 / 空格拍翅，撞管或落地即结束。模型、地面贴图、天空由代码生成，
音效与背景音乐由代码通过 WebAudio 实时合成（零音频资源），只有远景视差背景用了外部 CC0 素材（见下方「素材与授权」）。

![游戏中](docs/state-play.png)

| 待机 | 游戏结束 |
| --- | --- |
| ![待机](docs/state-title.png) | ![结束](docs/state-over.png) |

## 运行

```bash
npm install
npm run dev      # 打开打印出来的本地地址即可玩
npm test         # 61 条单元/仿真测试
npm run typecheck
npm run build    # 产物在 dist/
```

操作：`点击`/`空格`/`↑`/`W` 拍翅 · `R` 重开 · `P`/`Esc` 暂停 · `M` 静音。
最高分与静音偏好存在 `localStorage`。

## 结构

```
src/
  game/           # 纯逻辑，不 import three / DOM，可直接单测
    constants.ts  # 所有手感参数（单位：米、秒）
    logic.ts      # 积分、碰撞、计分、难度曲线、奖章（纯函数）
    world.ts      # 世界状态机：ready → playing → dead，水管池回收复用
    rng.ts        # mulberry32 确定性随机源
    store.ts      # zustand：只存 UI 需要的状态（阶段/分数/最高/静音/暂停）
    audio.ts      # WebAudio 实时合成音效 + 实时步进音序器合成循环 BGM
  scene/          # three 侧：每帧把 World 的数值抄进 mesh 的 transform
    GameScene.tsx # 唯一的一帧循环：推演世界 → 写小鸟/水管/视差/相机
    Bird.tsx  Pipes.tsx  Environment3D.tsx  SkyDome.tsx  Particles.tsx
    Backdrop.tsx      # 视差背景渲染：三层贴图平面，宽度按画幅运行时反解
    backdropLayers.ts # 背景层配置（纯数据，可单测）
    backdropScroll.ts # 滚贴图的推进（纯函数）
    refs.ts       # 接线板：主循环按引用写 transform
    fx.ts         # 两套 InstancedMesh 对象池（气团 / 羽毛）
  ui/Hud.tsx      # DOM 覆盖层：分数、开局、结算、奖章、按钮
tools/camsearch.py  # 解相机机位的脚本（构图约束 → 可行域搜索）
tools/make_layers.py # 把下载的 CC0 素材加工成 public/bg/ 的视差层
public/bg/          # 加工后的背景贴图 + LICENSE.txt（来源/授权/加工说明）
```

### 几个设计决定

**物理自己写，不用物理引擎。** 一键扑翼飞行要的是逐帧可复现的手感：重力、终端速度、
一次拍翅给定向速度、球体对水管的宽容判定（判定半径 = 视觉半径 × 0.8）。
用物理引擎反而要处理高速穿模、`fixedTimeStep` 与判定容差。半隐式欧拉 + 每帧 `dt` 钳制
（`min(dt, 1/30)`）就够了，也挡掉了切后台回来一帧跨过半张地图的「时间炸弹」。

**渲染层只有一个 `useFrame`。** `World` 是唯一真源，主循环推演完再把数值写进 mesh 的
`position/scale/rotation`，子组件只搭 JSX 挂 ref。这样不存在多个 `useFrame` 谁先跑的隐式
顺序问题，一帧内不会出现「水管已经移动、相机还在上一帧」的错位。

**水管是固定大小的对象池。** 常驻 `pipeCount` 根，跑到视野左侧就整根复用（只改 `x/gapY/gapH`），
柱体用单位圆柱 + `scale.y` 表达任意高度，因此重开一局不重建几何体，也没有 GC 抖动。

**难度曲线有「公平性包络」。** `CFG` 里 `maxGapJump` 限制相邻两根水管间隙中心的高度差，
`speedMax` 与 `spacing` 一起决定修正窗口。`src/test/logic.test.ts` 里有一组解析断言，
直接检查「修正窗口内的最大爬升/下潜能力 ≥ 需要的位移 × 1.4」——参数一旦改到互相矛盾，
测试会红，而不是让玩家死得莫名其妙。`src/test/world.test.ts` 里还有一位只会盯着前方间隙做
反应式修正的「自动飞行员」，跑 120 秒仿真不掉命，用来证明游戏真的可玩。

**背景是三层贴图平面，不是 3D 物件堆的。** 远景只需要「剪影 + 空气透视」，用美术画好的
轮廓比拿球体拼山丘便宜得多（3 个 quad 对 40+ 个 mesh），也更好看。三层分别在 z=-240 /
-160 / -95，视差系数 0.05 / 0.10 / 0.18（地面与水管是 1.0，前景灌木 0.88）。

每层平面要铺多宽**不写死**：把它所在深度上屏幕四角的视线打到 `z = Z` 平面，得到该深度
实际可见的世界 x 范围，再 `份数 = ceil(需要宽度 × 1.08 / 一份贴图的世界宽度)`。所以窗口
比例变化不会露边——2.16:1 与 16:9 都实测过两端无色差跳变。

## 素材与授权

背景层来自 OpenGameArt，**CC0 1.0（公共领域，无需署名、可商用）**：

- 素材：[Hills Scenery Background, seamless](https://opengameart.org/content/hills-scenery-background-seamless)
  — 作者 tigitalart，5 层 2560×1440 无缝 PNG
- 授权：[CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/)

原始素材是扁平纯色剪影，配色是灰紫 / 深灰 / 棕 + 米黄天空，和本项目高饱和的草地、蓝天
不搭。所以 [tools/make_layers.py](tools/make_layers.py) 做了三步加工（**只改颜色，不改剪影**）：
按亮度比例换成项目调色板、把空气透视雾烘进贴图（三层基准雾量 0.34 / 0.20 / 0.10）、
底部 alpha 渐隐（避免「一条矩形带」的硬边）。裁剪只裁行、保留整幅宽度，因此原素材的水平
无缝平铺特性保持不变。

素材包里的 `clouds.png` 与本需求「去掉白云」冲突，没有使用；`sky.png` 也没用——
项目自带的渐变天穹（`SkyDome.tsx`）与雾色衔接得更自然。来源与加工细节同时记在
[public/bg/LICENSE.txt](public/bg/LICENSE.txt)。

## 已知边界

- 音效与循环背景音乐全部由 WebAudio 实时合成（振荡器 / 滤波噪声 + 步进音序器），不加载任何音频文件；第一次用户手势后才创建 `AudioContext` 并开始播放（浏览器自动播放策略）。
- 依赖只保留实际用到的 `three`、`@react-three/fiber`、`zustand`、`react`（模板里的
  `@react-three/rapier`、`ecctrl`、`@react-three/uikit` 等冗余依赖已移除）。
- 开发构建会把世界实例挂在 `window.__flappy`（`import.meta.env.DEV` 才生效），方便在控制台
  逐帧推演复现问题；生产构建不含这段代码。
- 无头浏览器里 `requestAnimationFrame` 会被饿到 1–2fps，所以「实时手感」必须在真实浏览器里
  体验；本项目的逻辑正确性由单元测试覆盖，不依赖浏览器实时帧率。
