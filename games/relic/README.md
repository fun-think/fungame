# 琳琅宝阁 · RELIC LINK 3D（relic）

> 一款用 **React Three Fiber** 写的 3D 国风珍宝连连看：月夜云上宝阁，玉案陈列十种奇珍。选出两枚相同的珍宝，用**最多两次转弯**的流光连线把它们消除——连线还能沿青玉走道绕过棋盘外圈。三座阁楼限时闯关，5 秒内连续消除提升连击倍率（最高 ×3），清空听雨轩、藏珍阁、摘星楼，向 **S 级「琳琅宗师」** 发起冲击。

十种珍宝模型（玉璧 / 宫灯 / 紫砂壶 / 金元宝 / 折扇 / 青花葫芦 / 玉玺 / 铜钱 / 算盘 / 铜铃）、供案上的盆景与铜香炉、紫檀 / 青玉 / 织锦可平铺贴图、月夜宝阁天空挂画、开始菜单主视觉、珍宝图鉴缩略图，以及 12 个音效与 96 BPM 循环 BGM，全部由本地 ComfyUI / Blender / Python 离线生成（脚本在仓库根目录的 `.comfy-work/`，见下方「资产重新生成」）；棋盘底座、玉墩、供案、连线光带、粒子、飘分文字和全部文字由运行时代码程序化生成。

## 操作

| 动作 | 键鼠 / 手柄 | 触屏 |
| --- | --- | --- |
| 选中 / 消除 | 鼠标移到珍宝上左键点击 · 方向键移光标，`Enter` / `空格` 选中 · 手柄摇杆 / 十字键 + `A` | 直接点珍宝 |
| 提示一对可消除的珍宝 | `H` / HUD「提示」按钮 · 手柄 `Y` | 点 HUD「提示」按钮 |
| 重排剩余珍宝 | `S` / HUD「重排」按钮 · 手柄 `X` | 点 HUD「重排」按钮 |
| 过关后立即进入下一层 | `Enter` / `空格` / 点过场卡片 · 手柄 `A` | 点过场卡片 |
| 暂停 | `Esc` / `P` / 手柄 `Start` | 点 HUD 暂停按钮 |
| 静音 | `M` / HUD 喇叭 / 菜单右上角音效 | 菜单右上角音效 / HUD 喇叭 |
| 开始 / 重来 | `Enter` / `空格` / 菜单与结算按钮 | 菜单与结算按钮 |

## 玩法规则

- **连线规则**（`game/path.ts`）：两枚同类珍宝只有在存在「最多拐两个弯（三段直线）」的连线时才能消除，中间经过的格子必须为空；棋盘外圈额外有一格宽的**青玉走道**，始终可通行，因此贴边的同类珍宝可以绕棋盘外侧相连。路径会简化成 0 / 1 / 2 次转弯的折线（最多 4 个路径点）。
- **三座阁楼**（`game/constants.ts`）：

  | 层 | 阁楼 | 棋盘 | 珍宝种类 | 限时 | 提示 | 重排 |
  | --- | --- | --- | --- | --- | --- | --- |
  | 1 | 听雨轩 RAIN PAVILION | 8 × 6（24 对） | 8 种 | 75 秒 | 3 次 | 3 次 |
  | 2 | 藏珍阁 TREASURE VAULT | 10 × 8（40 对） | 10 种（算盘、铜铃登场） | 105 秒 | 3 次 | 3 次 |
  | 3 | 摘星楼 STAR TOWER | 12 × 8（48 对） | 10 种 | 130 秒 | 3 次 | 2 次 |

- **棋盘生成**：每层开局用 seed 驱动的 mulberry32 洗牌，珍宝成对均衡出现，并用随机贪心求解器验证「整盘可完整消除」；两层之间计时暂停 2.8 秒播放过场（可点击 / Enter 立即进入下一层）并重置连击与提示 / 重排次数。
- **连击倍率**：两次成功消除间隔不超过 **5 秒**则连击 +1，超时清空；连击 3 / 6 / 10 / 15 起倍率依次为 **×1.5 / ×2 / ×2.5 / ×3**（「渐入佳境」「慧眼如炬」「行云流水」「琳琅满目」）。
- **计分**：每次消除 `100 × 当前倍率`（四舍五入）；过关奖励 `500 + ceil(剩余秒数) × 10`；清空第三层通关时再加 `1000 + ceil(剩余秒数) × 20`。同层内选错不同种类只会切换选中，选到同类但连不通则两枚抖动提示并取消选中（不扣分，时间窗口自然断连击）；手动重排清空连击。
- **提示与重排**：提示会高亮一对「当前可消且路径最优」的同类珍宝 1.9 秒（青色光环 + 青色光带）；重排把剩余珍宝原地重新洗牌并保证有解。**死局**（消除后盘面无任何合法对）会自动免费重排，不占手动次数、保留连击。
- **结束与评级**：时间耗尽立即结算（止步当前阁楼，按已通过层数评 C / D）；清空三层即通关，按总分评定 **S ≥ 34,500（琳琅宗师）· A ≥ 30,000（火眼金睛）· B ≥ 24,000（慧眼识珍）· C（初窥门径）**。
- **最高纪录**：最高鉴宝分存 `localStorage`（`fungame.relic.best.v1`，仅覆盖更高分），静音存 `fungame.relic.muted.v1`；经宿主桥接按 `scoring.type = "high"` 上报，结算面板展示新纪录、评级印章与明细。

## 目录

```
src/
  fungame.ts                接入趣游盒子宿主（menu / playing / paused / over 映射，支持 pause / resume / restart / setMute）
  App.tsx                   Canvas + 键鼠 / 手柄输入 + 调试钩子 window.__relic（仅 ?debug=1）
  game/
    constants.ts            三座阁楼、十种珍宝、连击档位、计分 / 评级、格坐标 ↔ 世界坐标
    board.ts                EMPTY 编码
    path.ts                 寻路（≤ 2 次转弯 + 外圈走道）、可解棋盘生成、贪心求解器、洗牌（纯函数）
    engine.ts               确定性引擎：选牌 / 切换 / 卡住 / 消除 / 连击 / 提示 / 重排 / 死局自动重排 / 过关过场 / 通关 / 超时
    session.ts              固定 1/60 s 步进、事件分发（音效 / 特效 / 连线光带 / 闪光 / 震屏）、HUD 推送、最高分持久化
    store.ts                zustand 状态（阶段 / 得分 / 连击 / 倒计时 / 剩余对 / 次数 / 过场 / 结算）
    hover.ts                指针 / 键盘 / 手柄共用的悬停与光标
    audio.ts                Web Audio：13 个本地 mp3（12 音效 + BGM），场景增益 / 过关压音 / 静音
    propManifest.json       模型清单副本（Blender 导出）
  scene/
    Scene.tsx               场景总装、镜头（菜单环绕 → 对局框景、指针视差、呼吸、震屏）、灯光阴影、Bloom + Vignette（触屏或 ?post=0 关闭）
    Backdrop.tsx            相机贴附天空挂画、云雾、供案（盆景 / 宫灯 / 铜香炉 + 暖光点光源）、金色萤火
    Board.tsx               紫檀底座、青玉走道、织锦内场、金框、金钉 / 灯柱、正面金匾、逐格玉墩（InstancedMesh）
    TileField.tsx           按格对象池（GLB 克隆）：入场掉落、悬停 / 选中 / 提示 / 卡住抖动、洗牌换牌、消除旋转升空；透明拾取平面
    PathRibbon.tsx          连线流光管池：圆角折线 → TubeGeometry（亮管 + 光晕 + 拐点光珠），金色消除 / 青色提示
    Effects.tsx             GPU 点精灵粒子池（560）、地面光环池（10）、飘分文字精灵池（8）
    canvasTextures.ts       运行时 Canvas 贴图：光环 / 光晕 / 星芒 / 流光 / 云雾 / 金匾 / 飘分文字
    materials.ts / assets.tsx 平铺贴图与 GLB 清单、材质整理（压低金属度 + 自发光提亮）、珍宝模板
    layout.ts / debugCam.ts 场景尺寸常量、低画质档判断、调试相机引用
  ui/                       StartMenu（主视觉 + 三阁 + 珍宝图鉴）、Hud（层数 / 分数 / 倒计时 / 连击 / 剩余对 / 提示重排 / 过场卡片 / toast）、Overlays（暂停 / 结算 / 全屏闪光）、icons
  test/engine.test.ts       21 项 vitest：寻路（直线 / 一次转弯 / 二次转弯 / 外圈 / 拒绝 3 次转弯）、棋盘生成可解性与均衡、洗牌、引擎全流程
public/
  models/v2/*.glb           10 种珍宝 + bonsai / incense_burner + manifest.json
  tex/*.jpg                 可平铺贴图 rosewood / jade_marble / brocade
  art/*.jpg                 sky（天空挂画）、backdrop（主视觉）与 relic_<kind>.jpg × 10 图鉴缩略图
  audio/*.mp3               12 个音效 + 96 BPM 16 小节循环 BGM（40.0 s）
```

## 资产重新生成

所有脚本都在 `.comfy-work/`（不进 git），按顺序执行：

```bash
python relic_gen.py models                # ComfyUI z_image_turbo：12 个模型概念图（十珍各 3 个种子 + 2 道具各 2 个）-> relic_concepts/
python relic_gen.py tex sky art           # 4 张材质原图、天空挂画、开始菜单主视觉 -> relic_raw/
python relic_assets_post.py               # Pillow / numpy：材质无缝化、天空 / 主视觉调色、十珍图鉴缩略图 -> public/tex、public/art
python relic_3d.py                        # ComfyUI Trellis2 图生 3D -> models3d_relic/*.glb（12 个，约 20 分钟）
blender -b --python relic_models_post.py  # 归一化米制 / 底面中心 / 朝向 +Z、减面，导出 JPEG GLB -> public/models/v2/ + manifest（可加 -- 名称 只处理部分）
python relic_audio.py                     # numpy / scipy 离线合成 12 个音效 + 96 BPM 16 小节循环 BGM，ffmpeg 转 MP3 -> public/audio
```

> 本次实际生成时 `relic_3d.py` 逐模型耗时 23–332 秒（盆景 331.8 s 最慢，总计约 20 分钟）；`relic_models_post.py` 先处理了十珍，再单独处理了 `bonsai incense_burner` 两个道具，最终 manifest 由第二次调用补全并写回 `src/game/propManifest.json`。

manifest（米制、底面中心、朝向 +Z）：

| 模型 | 尺寸 (m) | 三角面 | 说明 |
| --- | --- | --- | --- |
| jade | 0.71 × 0.74 × 0.28 | 2,600 | 玉璧（含木座） |
| lantern | 0.48 × 0.80 × 0.42 | 2,799 | 六角宫灯 |
| teapot | 0.76 × 0.48 × 0.50 | 2,399 | 紫砂壶 |
| ingot | 0.78 × 0.41 × 0.48 | 2,200 | 金元宝 |
| fan | 0.78 × 0.78 × 0.16 | 2,799 | 牡丹折扇（含扇架） |
| gourd | 0.49 × 0.80 × 0.46 | 2,600 | 青花葫芦 |
| seal | 0.36 × 0.74 × 0.38 | 2,600 | 玉玺 |
| coin | 0.63 × 0.72 × 0.22 | 2,400 | 铜钱 |
| abacus | 0.44 × 0.74 × 0.22 | 2,600 | 算盘 |
| bell | 0.48 × 0.78 × 0.43 | 2,600 | 铜铃 |
| bonsai | 1.50 × 1.47 × 1.20 | 4,991 | 供案盆景道具 |
| incense_burner | 0.89 × 1.05 × 0.80 | 4,999 | 供案铜香炉道具 |

运行时在格内会按模型体量额外放大（玉玺 ×1.3、算盘 ×1.25、葫芦 ×1.1 等），使窄身珍宝与宽身珍宝的视觉分量接近。

## 运行与验证

```bash
pnpm --dir games/relic test        # vitest：21 项引擎 / 寻路测试
pnpm --dir games/relic typecheck   # tsc --noEmit
node scripts/dev-game.mjs relic --port 5324
pnpm build:game relic              # 构建到 apps/client/public/games/relic/
```

调试 / 截图脚本（Playwright + 本机 Edge）在 `.comfy-work/shots/`：`relic-gate.mjs`、`relic-probe.mjs`、`relic-mobile.mjs`、`relic-ring.mjs`（外圈连线）、`relic-docshot.mjs`（`docs/images/relic.jpg`）、`relic-cover2.mjs`（`screenshots/relic-2.jpg`）。页面在 `?debug=1` 时暴露 `window.__relic`：`store`、`engine()`、`start(seed?)`、`retry()`、`menu()`、`pause()`、`continue()`、`hint()`、`shuffle()`、`pick(r,c)`、`validPair()`、`blockedPair()`、`solveOne()`、`board()`、`forceTime(t)`、`cellScreen(r,c)`（把棋盘格投影成屏幕像素，供真实鼠标 / 触屏点击测试）、`info()`（阶段 / 分数 / 连击 / 倒计时 / 剩余对 / 次数 / 过场 / 引擎统计 / 结算 / 音频 / 渲染统计），以及每帧的 `window.__clFrame`（draw calls / 三角面 / fps / 几何体 / 贴图数）。`?post=0` 关闭 Bloom + Vignette，`?low=1` 强制低画质档（触屏设备默认低画质档：棋子不投射阴影、阴影贴图 1024、无后处理）。

## 性能与画质

- **桌面 GPU**（1440×810，无头 Edge，ANGLE D3D11，AMD RX 6600 XT，`?debug=1`）：**90–282 draw calls、10.8–65.6 万三角面（含阴影通道）**，对局中约 110–126 fps（结算遮罩出现的瞬间采样约 75–97 fps），全程 0 控制台报错。三层的实测数据（含阴影与后处理通道）：第一层 8×6 约 34 万三角面 / 184–186 draw calls，第二层 10×8 约 55.5 万 / 250，第三层 12×8 约 65.6 万 / 282。
- **横屏手机**（844×390 @2x 与 667×375 @2x 触屏，真实触摸点击，低画质档）：第一层 **130–134 draw calls、约 23.0–23.1 万三角面**，88–121 fps；HUD 一行 828 / 651 px 宽均不裁切，菜单 CTA 与图鉴不重叠，点选消除、提示与重排按钮均正常。
- 棋子、连线、粒子、光环、飘分全部走固定对象池，逐帧直接读引擎状态，不触发 React 重渲染；HUD 每 50 ms 推送一次且仅在值变化时更新；棋盘底座 / 玉墩 / 供案 / 灯笼全部静态复用。

## 已知限制

- 固定俯视机位（菜单环绕 + 对局框景、指针视差、呼吸与震屏），不支持自由旋转 / 缩放。
- 单层平面棋盘 + 外圈连线的经典连连看规则，没有立体堆叠多层棋盘。
- 三座阁楼一条通关路线，无难度选择、无尽模式或在线排行榜（仅本地最高分）。
- 提示与重排按层限量；手动重排会清空连击；同类但连不通的点击只做抖动反馈，不扣分。
- GLB 为静态模型 + 程序化位移 / 旋转 / 缩放动画，没有骨骼动画；音频为离线合成音色，不是真人演奏采样。
