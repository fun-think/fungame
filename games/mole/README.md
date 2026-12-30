# 锤锤地鼠 · WHACK-A-MOLE 3D（mole）

> 一款用 **React Three Fiber** 写的 3D 卡通打地鼠街机：举起刻着金星的大木槌，守好阳光花圃里的九宫格地洞 —— 地鼠一冒头就敲下去，追着戴王冠的金冠地鼠加时，把铁盔地鼠的钢盔敲飞，千万别碰冒火花的炸弹。60 秒一局，连击升倍，攒满星锤还能发动 6 秒全自动敲击的 **星锤狂热**。

地鼠、金冠地鼠、钢盔、炸弹、大木槌、向日葵、洒水壶模型与草坪 / 泥土 / 木板可平铺贴图、花园天空、开始菜单主视觉、全部音效与 BGM 都由本地 ComfyUI / Blender / Python 离线生成（脚本在仓库根目录的 `.comfy-work/`，见下方「资产重新生成」）；地洞土堆、栅栏、云朵、瞄准光环、星星 / 尘土粒子与全部文字由运行时代码程序化生成。

## 操作

| 动作 | 键鼠 / 手柄 | 触屏 |
| --- | --- | --- |
| 瞄准地洞 | 鼠标移到地洞上 / 方向键移动光标 | 直接点地洞 |
| 敲锤 | 左键 / `空格`（敲当前光标处，默认中心洞） | 点地洞 |
| 直选并敲指定洞 | `Q W E` / `A S D` / `Z X C`（左上 → 右下），或数字键 `1`–`9` / 小键盘 | — |
| 发动星锤狂热（星锤充满后） | `F` / `Shift` / 右键 / 点 HUD 星锤条 | 点 HUD 星锤条 |
| 手柄 | 左摇杆 / 十字键选洞，`A` 敲锤，`X` / `B` 狂热，`Start` 开始 / 暂停 / 重来 | — |
| 暂停 | `Esc` / `P` / 手柄 Start | — |
| 静音 | `M` / 菜单右上角「音效」 | 菜单右上角「音效」 |
| 开始 / 结算后重来 | `Enter` / `空格` | 菜单与结算按钮 |

## 玩法规则

- **节奏**（`game/constants.ts`，60 Hz 固定步进）：一局 60 秒、3 颗心。出洞顺序 / 类型 / 间隔全部走 seed 驱动的 mulberry32，同一 seed 回放完全一致。
- **地鼠类型**：
  - **普通地鼠**：`+100` 分，星锤 `+1`。
  - **金冠地鼠**：`+400` 分并 **+3 秒**，星锤 `+2`。
  - **铁盔地鼠**：第一锤把钢盔敲飞 `+50`（星锤 `+1`，此后 0.9 秒内再补一锤），第二锤 `+150`（星锤 `+2`）；同屏最多 1 只金冠与 1 个炸弹。
  - **炸弹**：别敲！敲到 `-1` 心、连击清零、木槌卡住 0.9 秒并剧烈震屏；心归零提前结束。星锤狂热期间敲炸弹会变成「拆弹」（无伤、消掉炸弹）。
- **连击倍率**：连续命中不落空 4 连 → `×2`、8 连 → `×3`、12 连 → `×4`；倍率作用于这一锤的得分。**挥空**（敲到空坑）或**地鼠溜回洞里**（炸弹不算）都会清空连击；铁盔第一锤也算一次命中。
- **星锤狂热**：每次命中攒星（普通 1 / 铁盔第一锤 1 / 金冠与铁盔击倒 2），满 12 格后发动：持续 6 秒，所有自动 / 手动敲击 `×2`，狂热开始时与期间冒出洞口的地鼠都会被自动敲飞、炸弹自动拆除；狂热期间不再攒星。
- **四个阶段**（按已进行时间）：0–15 s **热身**（一次 1 只普通地鼠，露头 1.75 s）→ 15–35 s **地鼠出洞**（最多 2 只，铁盔 / 炸弹 / 金冠加入，露头 1.38 s）→ 35–50 s **越敲越凶**（最多 3 只，露头 1.12 s）→ 50–60 s **地鼠狂欢**（间隔 0.42–0.66 s，露头 0.92 s，炸弹 22% / 金冠 16%）。
- **手感**：挥锤 0.20 s 弧线、0.07 s 落锤判定、0.30 s 冷却；命中定格 55 ms（铁盔 95 ms / 金冠 70 ms / 炸弹 120 ms）；镜头震屏 0.24 命中 / 0.42 金冠 / 0.35 铁盔 / 0.85 炸弹；地鼠出洞 0.16 s 带回弹过冲、缩回 0.14 s、被敲飞翻转 0.34 s。
- **计分与记录**：分数越高越好；结算展示本次得分、最高连击、命中地鼠、金冠地鼠、命中率、星锤狂热次数、历史最高（破纪录时有 `NEW RECORD`），以及按结束原因变化的提示（被炸飞：坚持到的阶段与剩余时间；时间到：溜走的地鼠数）；最高分存 `localStorage`（`fungame.mole.best.v1`，最高连击 `fungame.mole.bestcombo.v1`，静音 `fungame.mole.muted.v1`），经宿主桥接按 `scoring.type = "high"` 上报。

## 目录

```
src/
  fungame.ts                接入趣游盒子宿主（menu / playing / paused / over 映射，支持 pause / resume / restart / setMute）
  App.tsx                   Canvas + 键鼠 / 手柄输入 + 调试钩子 window.__mole（仅 ?debug=1）
  game/
    constants.ts            节奏 / 手感常量、四种地鼠、四阶段权重表、连击倍率、九宫格坐标
    engine.ts               确定性 60 Hz 引擎：出洞调度、挥锤判定、铁盔两段、炸弹硬直、金冠加时、连击、星锤狂热、事件队列
    session.ts              会话：固定步进循环（含命中定格）、HUD 推送、最高分 / 静音持久化、fx / sfx 分发
    store.ts                zustand 状态（phase / 分数 / 连击 / 生命 / 倒计时 / 星锤 / 阶段 / 结算）
    hover.ts                当前瞄准的地洞（鼠标 / 键盘 / 手柄共用）
    audio.ts                Web Audio 音效与 BGM（16 个本地 mp3，场景增益 / 炸弹与狂热 duck / 静音）
  scene/
    Scene.tsx               场景总装、镜头（菜单待机起伏 + 震屏）、灯光与阴影、透明拾取平面、Bloom + Vignette（触屏或 ?post=0 关闭）
    GardenBed.tsx           草坪 + 抬高木板花圃 + 泥土 + 石板 / 草簇 / 野花
    MoleViews.tsx           九宫格地洞（土堆 / 洞口 / 瞄准光环）、逐帧同步引擎的地鼠池、出洞过冲 / 敲飞翻转、头盔飞行
    Hammer.tsx              大木槌 GLB：阻尼跟随光标、挥击弧线 + 拖尾、狂热金光、炸弹硬直姿态
    Backdrop.tsx            ComfyUI 天空挂画 + 远山 + 白色尖桩栅栏 + 向日葵 / 洒水壶 GLB + 漂移云朵
    Effects.tsx             3D 实时特效：460 星星 / 200 尘土粒子池、冲击环、漂浮分数文字、狂热金色爆发
    canvasTextures.ts       程序化 Canvas 贴图：星星精灵 / 柔边圆 / 光晕
    materials.ts / assets.tsx 无缝贴图加载、GLB 清单与 TintedModel（自发光提亮 / 裁剪）
  ui/                       StartMenu（花园主视觉 + 地鼠图鉴 + 守园指南）、Hud（阶段 / 生命 / 分数连击 / 倒计时 / 星锤条）、Overlays（暂停 / 结算）、icons
  test/engine.test.ts       24 项 vitest：倍率档位、阶段边界、同 seed 回放、同屏上限、各类型判定、铁盔两锤、炸弹 / 硬直 / 心归零、金冠加时、狂热、计时结束、满分机器人 / 挂机玩家
public/
  models/v2/*.glb           mole / golden_mole / helmet / bomb / hammer / sunflower / watering_can + manifest.json
  tex/*.jpg                 可平铺贴图 turf / soil / planks
  art/*.jpg                 sky（花园天空挂画）与 backdrop（开始菜单主视觉）
  audio/*.mp3               15 个音效 + 132 BPM 花园波尔卡循环 BGM（16 小节，29.09 s）
```

## 资产重新生成

所有脚本都在 `.comfy-work/`（不进 git），按顺序执行：

```bash
python mole_gen.py models              # ComfyUI z_image_turbo：7 个模型概念图 -> mole_concepts/
python mole_gen.py tex sky art         # 3 张无缝材质、花园天空、开始菜单主视觉 -> mole_raw/
python mole_assets_post.py             # Pillow / numpy：材质无缝化、天空与主视觉调色 -> public/tex、public/art
python mole_3d.py                      # ComfyUI Trellis2 图生 3D -> models3d_mole/*.glb（7 个，约 20 分钟）
blender -b --python mole_models_post.py  # 归一化米制 / 底面中心 / 朝向 +Z，压成 JPEG GLB -> public/models/v2/ + manifest.json
python mole_audio.py                   # numpy / scipy 离线合成 15 个音效 + 132 BPM 16 小节循环 BGM，ffmpeg 转 MP3 -> public/audio
```

manifest（米制、底面中心、朝向 +Z）：

| 模型 | 尺寸 (m) | 三角面 |
| --- | --- | --- |
| mole | 0.69 × 0.86 × 0.84 | 6,958 |
| golden_mole | 0.54 × 0.86 × 0.70 | 6,409 |
| helmet | 0.46 × 0.51 × 0.36 | 5,000 |
| bomb | 0.41 × 0.62 × 0.41 | 4,998 |
| hammer | 0.61 × 1.25 × 0.50 | 5,000 |
| sunflower | 0.92 × 1.70 × 0.33 | 5,996 |
| watering_can | 0.31 × 0.42 × 0.62 | 4,986 |

## 运行与验证

```bash
pnpm --dir games/mole test        # vitest：24 项引擎测试
pnpm --dir games/mole typecheck   # tsc --noEmit
node scripts/dev-game.mjs mole --port 5306
pnpm build:game mole              # 构建到 apps/client/public/games/mole/
```

调试 / 截图脚本（Playwright + 本机 Edge）在 `.comfy-work/shots/mole-*.mjs`；页面在 `?debug=1` 时暴露 `window.__mole`：`store`、`engine()`、`start(seed?)`、`retry()`、`menu()`、`pause()`、`swing(slot)`、`frenzy()`、`spawn(slot, kind, upDur)`、`skipTo(t)`、`addStar(n)`、`clear()`、`slotScreen(slot)`（把地洞投影成屏幕坐标，供真实鼠标 / 触屏点击测试）、`info()`（阶段 / 分数 / 连击 / 生命 / 时间 / 星锤 / 狂热 / 地鼠列表 / 引擎统计 / 音频 / 渲染统计），以及每帧的 `window.__clFrame`（draw calls / 三角面 / fps / 几何体 / 贴图数）。`?post=0` 可关闭 Bloom + Vignette 后处理（触屏设备默认关闭）。

## 性能与画质

- **桌面 GPU**（1440×810，无头 Edge，ANGLE D3D11，AMD RX 6600 XT，`?debug=1`）：**126–143 draw calls、11.0–13.5 万三角面**，多数时刻 41–57 fps（四类地鼠同屏 + 特效齐发瞬间采样到 23.5 fps），全程 0 控制台报错。
- **横屏手机**（844×390 @2x 与 667×375 @2x 触屏，真实触摸点击）：**115–117 draw calls、约 12.5 万三角面、42–54 fps**；HUD 一行 820 / 643 px 宽均不裁切，菜单 CTA 与地鼠图鉴完整可见，点地洞得分与点星锤条触发狂热均正常。
- 花圃 / 栅栏 / 云朵 / 粒子全部实例化或固定池复用；地鼠表现逐帧直接读引擎，不触发 React 重渲染（HUD 每 50 ms 推送一次且仅在值变化时更新）。

## 已知限制

- 固定俯视机位（略微待机起伏 + 震屏），不支持自由旋转视角或缩放。
- 单场景九宫格 + 60 秒一局，没有关卡 / 难度选择或在线排行榜（仅本地最高分与最高连击）。
- 手柄支持为标准 Gamepad 轮询（左摇杆 / 十字键选洞、`A` 敲锤、`X` / `B` 狂热、`Start` 暂停 / 确认），不做按键重映射。
- 地鼠 / 木槌 / 背景道具为静态 GLB + 程序化位移 / 缩放 / 旋转动画，没有骨骼动画。
- 炸弹被星锤狂热自动拆除与手动「拆弹」只有特效与音效，不计分。
