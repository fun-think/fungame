# 浪花滑道 · SPLASH RUSH 3D（splash）

> 一款用 **React Three Fiber** 写的 3D 水上乐园滑道无尽跑酷：踩上冲浪板的企鹅从彩虹水滑道俯冲而下。滑道是一条**蜿蜒下坡的弯道大滑梯**——左右转弯、坡度起伏，全靠重力往下滑：陡坡加速、缓坡减速。企鹅在三条滑道间左右变道、起跳腾空，绕开红白浮标、越过翻滚的圆环与条纹路障，收集金色海星叠高连击倍率，偶尔接住戴墨镜的幸运金鸭补回一颗爱心，速度冲上 18 / 22.5 / 28 m/s 依次进入「激流勇进」「狂涛骇浪」「怒海飞驰」，向最高分与「传奇浪尖」称号发起冲击。

企鹅冲浪板主角 / 红白浮标 / 圆环 / 条纹路障 / 金海星 / 幸运金鸭 / 棕榈树 / 灯塔滑梯塔模型（`public/models/v2/*.glb`）、滑道水面 / 滑道侧板 / 泳池水面 / 木栈道可平铺贴图（`public/tex/*`）、热带晴空全景与开始菜单主视觉（`public/art/*`），以及 13 个音效与 118 BPM 循环 BGM，全部由本地 ComfyUI / Blender / Python 离线生成（脚本在仓库根目录的 `.comfy-work/`，见下方「资产重新生成」）；U 形玻璃钢滑槽、弯道与下坡、车道虚线、白沫、彩旗、起点拱门、沙洲与草地、浪花 / 星屑 / 彩纸粒子、扩散光环、板尾尾迹和全部界面图标由运行时代码程序化生成。

## 操作

| 动作 | 键鼠 / 手柄 | 触屏 |
| --- | --- | --- |
| 左右变道 | `←` `→` / `A` `D` · 手柄左摇杆左右 / 十字键 | 左右滑动 |
| 起跳（空中按下进入落地缓冲） | `空格` / `↑` / `W` · 手柄 `A` / 十字键上 / 摇杆上 | 轻点画面或上滑 |
| 鼠标变道 / 起跳 | 左键左右拖动变道 · 单击或向上拖动起跳 | — |
| 开始 / 重来 | `Enter` / `空格` · 菜单与结算按钮 · 手柄 `Start` | 菜单与结算按钮 |
| 暂停 / 继续 | `Esc` / `P` · HUD 暂停按钮 · 手柄 `Start` | HUD 暂停按钮 |
| 静音 | `M` / HUD 喇叭 / 菜单右上角音效 | 菜单右上角音效 / HUD 喇叭 |

## 玩法规则

- **弯道下坡滑道**（`game/track.ts`）：中心线横向摆动 `x(s) = 15·sin(θ+0.3) + 6·sin(2θ+0.6) + 2.5·sin(3θ+0.2)`、下坡梯度 `slope(s) = 0.17 + 0.115·cos(θ−2.9) + 0.04·cos(2θ−1.1)`（`θ = 2π·s / 360`），都是 **360 m 为周期** 的解析函数。最大航向约 **30°**、最小转弯半径约 **58 m**、横向摆幅约 ±20 m；坡度在 **0.035 … 0.305**（约 2° … 17°）之间起伏——起点是 0.076 的缓坡，约 **192 m 处最陡**，约 **320 m 处最缓**；每 360 m 高度精确下降 **61.2 m**（`TRACK_DROP`）。弯道按曲率压弯倾斜 `bank = clamp(−curvature × 11, ±0.22 rad)`（最大约 ±12.6°）。场景把整圈滑道做成一个**模块**，按周期无缝平铺副本（`scene/trackFrame.ts` 把里程 s 映射成连续世界坐标与帧朝向），所以玩家在一条永远向下、左右蜿蜒的弯道里滑行；主角、障碍、收集物、特效、相机、灯光、天空都挂在滑道帧上，随着弯道转向、坡度俯仰与压弯倾斜。
- **重力滑行**（`game/constants.ts` / `engine.ts`）：没有「越远越快」的固定加速。每帧 `a = SLIDE_GRAVITY·sin(坡度角) − SLIDE_DRAG·(v − MIN_SPEED)`（`SLIDE_GRAVITY = 28`、`SLIDE_DRAG = 0.36`、`MIN_SPEED = 13`、`MAX_SPEED = 34`，初始 13 m/s）：陡坡上重力分力大、加速（实测峰值约 **30.3 m/s**），缓坡上重力分力小、水阻把速度慢慢压回（最缓处约 **19–21 m/s**），一圈约 14 秒完成一次加速—减速的呼吸。撞停慢动作期间不再计算重力。
- **速度档**：按**瞬时速度**带滞回（`TIER_HYSTERESIS = 0.9 m/s`）升降——**18 / 22.5 / 28 m/s** 依次进入「激流勇进 RAPIDS」「狂涛骇浪 WILD WAVES」「怒海飞驰 MAELSTROM」（默认「碧波顺流 CALM CURRENT」）。只有首次刷新最高档时才弹出青色横幅、闪光与加速音效；本局到达过的最高档记录在 `maxSpeedTier`，结算面板展示它。
- **三条滑道**：`LANE_XS = [-2.1, 0, 2.1]` 米（相对弯道中心线的横向偏移）；变道为平滑插值（`k = 1 − e^(−17·dt)`）并驱动企鹅侧倾，越过边缘的输入无效；空中也可以变道。
- **跳跃**：初速 9.6 m/s、重力 24 m/s²，顶点 ≈ **1.92 m**、滞空 ≈ **0.8 s**；落地前 0.14 s 内按跳会进入起跳缓冲，落地瞬间自动二段起跳（连跳手感）。

  | 障碍 | 半宽 (m) | 碰撞高度 (m) | 半深 (m) | 应对 |
  | --- | --- | --- | --- | --- |
  | 浮标 buoy | 0.54 | 1.58 | 0.56 | 又高又窄，优先变道绕开；极限时机起跳也能越过 |
  | 圆环 ring | 0.70 | 0.50 | 0.55 | 低矮，一跳即过 |
  | 路障 barricade | 0.76 | 1.00 | 0.50 | 可绕可跳，看准时机 |

- **收集与连击**（`engine.ts`）：金色海星 `+10 × 当前倍率` 分并让连击 +1，连击窗口 **2.8 秒**（HUD 连击胶囊内有剩余时间条），超时连击清零；连击 **3 / 6 / 10 / 15** 起倍率依次为 **×1.5 / ×2 / ×2.5 / ×3**。3 / 6 / 10 / 15 / 25 / 40 / 60 连击触发中央金色横幅。幸运金鸭 `+100` 分并恢复 1 颗爱心（上限 3 颗），不打断当前连击；130 m 之后才有机会出现在海星队列里（约 10%）。
- **生命与结束**：3 颗爱心；撞上任意障碍扣 1 颗心、清空连击并进入 **1.5 秒无敌**（企鹅闪烁，期间可穿过障碍继续吃海星，同一障碍不会重复扣血）。心数归零后进入 70 ms 硬直 + 0.65 秒慢动作滑停的撞击演出，**0.85 秒后**才弹出结算面板。
- **计分**：`总分 = floor(滑行距离) + 收集得分`；结算按最远滑行距离给出称号：< 400 m 浪花见习生、≥ 400 m 激流冲浪手、≥ 900 m 滑道达人、≥ 1800 m 狂涛王者、≥ 3000 m 传奇浪尖。
- **行生成器**（`spawner.ts`）：前 3 行固定教学（圆环居中 → 浮标居中 → 路障在右）；之后按到达距离解锁 4 种单障碍 / 双障碍组合、2 种双浮标 / 双圆环 / 双路障组合，以及 4 种「三车道全封、必须起跳」的组合（`ringRow`、`jumpCorridor`、`fullBarricade`、`ringCorridor`，不会连续出现两次）。每一行都至少留有一条安全路线；全封行在该车道上方生成 5 颗弧线排列的海星（顶点 2.3 m）引导起跳，普通行的安全车道生成 3–8 颗一串的平地海星（1.02 m）。行距按**到达该里程时的坡度终端速度** `cruiseSpeedAt(arrival)` 估算（重力速度会随坡度起伏），让陡坡与缓坡上的反应时间接近一致。
- **最高纪录与静音**：最高分存 `localStorage`（`fungame.splash.best.v1`，记录 score / distance / starfish / maxCombo，仅覆盖更高分），静音存 `fungame.splash.muted.v1`；经宿主桥接按 `scoring.type = "high"` 上报，结算面板展示新纪录、称号与明细。
- **自动试玩机器人**（`bot.ts`，只通过合法的 `engine.action` 操作）：按 1.35 s 前瞻为三条车道打分（浮标高代价、可跳障碍低代价、空中的「落地陷阱」高代价、来不及变道的来车直接禁入），顺路吃海星；进入起跳窗口或空中预输入缓冲时起跳。用于单测的 240 秒长局回归与 `?debug=1` 自动演示。

## 目录

```
src/
  fungame.ts                接入趣游盒子宿主（menu / playing / paused / over 映射，支持 pause / resume / restart / setMute）
  App.tsx                   Canvas + 键鼠 / 手柄输入 + 调试钩子 window.__splash（仅 ?debug=1）
  game/
    track.ts                弯道下坡解析模型：坡度 / 高度 / 横向摆动 / 曲率 / 压弯倾斜（周期 360 m，每圈下降 61.2 m，纯函数）
    constants.ts            滑道 / 重力滑行 / 速度档 / 跳跃 / 碰撞规格 / 爱心 / 连击倍率 / 撞停演出常量
    types.ts                实体、事件、HUD 与快照类型
    engine.ts               确定性引擎：重力加速 / 变道 / 起跳缓冲 / 精确抛物线积分 / 扫掠碰撞 / 收集 / 连击 / 速度档滞回 / 撞停时间线
    spawner.ts              mulberry32 + 教学行 + 9 种组合与安全路线 + 海星弧线 / 队列 + 金鸭
    bot.ts                  自动试玩机器人（选道打分 + 起跳 / 落地预输入）
    session.ts              每帧推进、事件 → 音效 / 手感 / 特效队列 / 横幅 / 闪光、HUD 节流推送、最高分持久化、结算延迟
    store.ts                zustand 状态（阶段 / 分数 / 爱心 / 连击 / 速度档 / 提示横幅 / 结算）
    feel.ts                 镜头创伤震屏 / FOV 冲击 / 落地下沉弹簧（不经过 React）
    vfx.ts                  渲染特效事件队列
    audio.ts                Web Audio：13 个本地 mp3 + BGM（菜单 / 游戏 / 暂停 / 结算场景增益，受伤压音，静音）
    records.ts              最高纪录 / 静音 localStorage 读写
    useControls.ts          键盘 / 鼠标拖拽 / 触屏滑动与轻点 / 手柄轮询 / 失焦自动暂停
    propManifest.json       模型清单副本（Blender 导出）
  scene/
    trackFrame.ts           里程 s → 世界坐标 / 切向 / 压弯后的右与上向量 / 朝向四元数（含周期副本偏移，连续世界系）
    Scene.tsx               场景总装：会话推进、沿弯道滑行的追尾相机（弯道压弯侧倾、速度 FOV、竖屏拉远、创伤震屏）、跟随玩家的阴影灯光、Bloom + Vignette（触屏或 ?post=0 关闭）
    Flume.tsx               弯道滑道模块（周期平铺 3 个副本槽位）：扫掠 U 形滑槽、滚动水面 / 侧板贴图、白沫、车道虚线、托板与裙边、唇口圆管、水蓝灯带、肋条、支柱、整片潟湖水面；世界坐标彩旗与起点拱门
    World.tsx               沙洲 + 草地、8 棵棕榈、4 座灯塔滑梯塔（GLB 分片 InstancedMesh，沿里程 s 回绕并贴在弯道中心线上）
    Sky.tsx                 热带晴空全景圆柱天幕（跟随相机）
    Player.tsx              企鹅冲浪板 GLB：挂在滑道帧上，弹簧挤压拉伸、侧倾、起跳俯仰、无敌闪烁、撞击翻滚、贴地阴影与板底水蓝光环
    ObstacleField.tsx       浮标 / 圆环 / 路障三种 GLB 实例池（按滑道帧摆放：浮标起伏、圆环旋转、路障微晃）
    PickupField.tsx         金海星（≤180）与幸运金鸭（≤12）实例池 + 朝向相机的 HDR 辉光贴片
    Effects.tsx             480 粒子点精灵池（1 次 draw call）、16 光环池、板尾持续浪花尾迹（滑道本地坐标逐帧映射到世界）
    canvasTextures.ts       运行时 Canvas 贴图：水花 / 白沫、车道虚线、辉光、起点横幅
    assets.ts / layout.ts   模型与贴图路径、GLB 分片与材质整理、场景 / 画质常量
    debugCam.ts             调试相机引用
  ui/                       StartMenu（主视觉 + 图鉴 + 滑行指南）、Hud（爱心 / 海星倍率 / 连击条 / 速度档 / 分数 / 横幅 / 提示）、Overlays（暂停 / 结算 / 全屏闪光）、icons
  test/engine.test.ts       24 项 vitest：弯道与坡度模型、重力滑行与速度档滞回、行生成公平性与可复现、基础操作、收集 / 碰撞 / 计分 / 撞停、机器人长局回归
public/
  models/v2/*.glb           8 个模型 + manifest.json
  tex/*.jpg                 可平铺贴图 slide_floor / slide_panel / pool_water / deck_wood
  art/*.jpg                 sky（热带晴空全景）、backdrop（开始菜单主视觉）
  audio/*.mp3               13 个音效 + 118 BPM 16 小节循环 BGM（32.54 s）
```

## 资产重新生成

所有脚本都在 `.comfy-work/`（不进 git），按顺序执行：

```bash
python splash_gen.py models               # ComfyUI z_image_turbo：8 个模型概念图（各 2 个种子）-> splash_concepts/
python splash_gen_fix.py                  # 补画浮标与金鸭概念图（首轮带入了棕榈叶 / 水面，用更严格的纯白底提示词重生成 -> splash_concepts/_clean/）
python splash_gen.py tex sky art          # 4 张材质原图、天空全景、开始菜单主视觉 -> splash_raw/
python splash_assets_post.py              # Pillow / numpy：材质无缝化、天空 / 主视觉调色裁切 -> public/tex、public/art
python splash_3d.py                       # ComfyUI Trellis2 图生 3D -> models3d_splash/*.glb（8 个，约 83–151 秒/个）
blender -b --python splash_models_post.py # 归一化米制 / 底面中心 / 朝向 +Z，导出 JPEG GLB -> public/models/v2/ + manifest
python splash_audio.py                    # numpy / scipy 离线合成 13 个音效 + 118 BPM 16 小节循环 BGM，ffmpeg 转 MP3 -> public/audio
```

> 本次实际生成时 `splash_3d.py` 逐模型耗时 16.4–150.5 秒（金鸭 150.5 s 最慢，总计约 9.5 分钟）；首轮概念图里浮标与金鸭混入了棕榈叶 / 水面，`splash_gen_fix.py` 用「no plants / no palm leaves / no water」的纯白底提示词重新生成了 `_clean/buoy_s18214.png` 与 `_clean/duck_s18253.png`，`splash_3d.py` 的 `ITEMS` 直接指向这两张。

manifest（米制、底面中心，收集物为包围盒中心，朝向 +Z）：

| 模型 | 尺寸 (m) | 三角面 | 说明 |
| --- | --- | --- | --- |
| hero | 0.74 × 1.03 × 1.42 | 8,998 | 企鹅 + 冲浪板（运行时整体放大 ×1.24，并转 180° 面向滑道前方） |
| buoy | 0.52 × 1.30 × 0.52 | 4,500 | 红白浮标（运行时 ×1.24） |
| ring | 1.62 × 0.42 × 1.62 | 5,000 | 红白圆环 |
| barricade | 1.72 × 1.04 × 0.60 | 4,500 | 橙白条纹路障 |
| starfish | 0.66 × 0.63 × 0.28 | 3,500 | 金色海星（自发光提亮 + 辉光） |
| duck | 0.53 × 0.57 × 0.60 | 4,500 | 戴墨镜的幸运金鸭（暖金染色 + 辉光） |
| palm | 5.05 × 6.40 × 5.01 | 5,986 | 沙洲棕榈树（8 棵实例化） |
| tower | 14.17 × 15.00 × 13.08 | 8,994 | 灯塔滑梯塔（4 座实例化，远景回绕） |

## 运行与验证

```bash
pnpm --dir games/splash test        # vitest：24 项弯道 / 重力 / 引擎 / 生成器 / 机器人测试
pnpm --dir games/splash typecheck   # tsc --noEmit
node scripts/dev-game.mjs splash --port 5333
pnpm build:game splash              # 构建到 apps/client/public/games/splash/
```

调试 / 截图脚本（Playwright + 本机 Edge）在 `.comfy-work/shots/`：`splash-gate.mjs`（生产构建无调试钩子门控）、`splash-probe.mjs`（真实点击 / 键盘 / 鼠标 / 暂停 / 静音 / 自然撞停 / 重试全流程）、`splash-hit.mjs`（三次受击 → 结算）、`splash-mobile.mjs`（844×390 与 667×375 横屏触屏）、`splash-mobile-result.mjs`、`splash-viewports.mjs`（1024×600 / 1280×720 / 1920×1080 菜单适配）、`splash-gallery.mjs`（自动试玩抓拍圆环 / 浮标 / 金鸭 / 跳跃 / 加速 / 组合行）、`splash-closeups.mjs`、`splash-look.mjs`、`splash-docshot.mjs`（`docs/images/splash.jpg`）、`splash-cover2.mjs`（`screenshots/splash-2.jpg`）。所有探针都接受 `SPLASH_URL`（默认开发地址 5333；壳子开发服务器上的地址是 `http://127.0.0.1:5319/__dev/splash/`；生产构建是 `http://127.0.0.1:4176/games/splash/index.html?debug=1`）。页面在 `?debug=1` 时暴露 `window.__splash`：`store`、`engine`、`start(seed?, bot?)`、`retry()`、`menu()`、`pause()`、`setBot(on)`、`setMuted(on)`、`audio`、`reveal()`、`snapshot()`、`screenOf(lane, z, y)`、`info()`（阶段 / 分数 / 距离 / 海星 / 爱心 / 连击 / 倍率 / 速度档 / 结算 / 玩家 / 引擎障碍与收集物 / 音频 / 渲染统计），以及每帧的 `window.__spFrame`（draw calls / 三角面 / fps / 几何体 / 贴图数）。`?post=0` 关闭 Bloom + Vignette，`?low=1` 强制低画质档（触屏设备默认低画质档：阴影贴图 1024、无后处理）。

## 性能与画质

- **桌面 GPU**（1440×810 / 1280×720，无头 Edge，ANGLE D3D11，AMD RX 6600 XT，`?debug=1`）：**约 70–81 draw calls、44.6–74.2 万三角面（含阴影通道与后处理）**，对局中约 **120–129 fps**，全程 0 控制台报错。滑道按 360 m 周期平铺为 3 个副本槽位（通常只显示 2 个，滑槽全部为扫掠几何 + 共享材质）；模型总量 7.0 MB（8 个 GLB 4.8 MB + 贴图 / 主视觉 1.2 MB + 音频 1.1 MB）。
- **横屏手机**（844×390 @2x 与 667×375 @2x 触屏，真实触摸滑动 / 轻点，低画质档）：**58–66 draw calls、约 52.8–57.3 万三角面**，94–119 fps；HUD 左上爱心 / 右上分数 / 顶部速度档 / 底部提示互不遮挡，菜单 CTA 与滑行指南不重叠，暂停与结算面板完整显示。
- 浮标 / 圆环 / 路障 / 海星 / 金鸭 / 棕榈 / 灯塔全部走 `InstancedMesh` 对象池；粒子（480）、光环（16）预分配，逐帧直接读引擎状态，不触发 React 重渲染；HUD 每 60 ms 推送一次且仅在值变化时更新；滑槽本体按周期只构建一次，靠模块副本搬运与贴图 offset 滚动制造无限滑行。

## 已知限制

- 三条滑道固定在弯道中心线两侧；滑道是 360 m 周期的弯道与坡度组合（按周期无缝平铺副本），没有岔路或额外的分支路线；固定追尾机位（沿弯道自动转向、压弯侧倾、速度 FOV、竖屏拉远、震屏），不支持自由旋转视角。
- 单一无尽模式，无难度选择、关卡或在线排行榜（仅本地最高分）。
- 模型为静态 GLB + 程序化位移 / 旋转 / 缩放动画，没有骨骼动画；音频为离线合成音色，不是真人演奏采样。
- 触屏 / 手柄为标准轮询实现，不支持改键；BGM 仅一首循环曲目。
