# 四叶草奇旅 · CLOVER QUEST（clover）

> 一款用 **React Three Fiber** 写的 3D 卡通横版动作冒险平台跳跃：戴绿帽的小冒险家 **豆丁** 穿越风铃原野的三座舞台 —— 青草坡（晴日）、落日溪谷（黄昏）、星灯山丘（星夜），踩扁芽芽怪、踢飞铁壳虫、顶问号砖、啃星苹果变大、摇星铃无敌，最后冲向终点方格旗。

主角、4 种敌人、道具、树模型与草地 / 泥土 / 砖块 / 石砖贴图、三套主题天空、开始菜单主视觉、全部音效与 BGM 都由本地 ComfyUI / Blender / Python 离线生成（脚本在仓库根目录的 `.comfy-work/`，见下方「资产重新生成」）；砖块问号 `?`、水管、木板、方格旗等细节贴图与全部文字由运行时代码用 Canvas / DOM 绘制。

## 操作

| 动作 | 键鼠 / 手柄 | 触屏 |
| --- | --- | --- |
| 左右移动 | `A` `D` / `←` `→` / 左摇杆 / 十字键 | 左下 ◀ ▶ |
| 跳跃（按得越久跳得越高） | `空格` / `W` / `↑` / 手柄 A | 右下「跳」 |
| 奔跑 | `Shift` / `X` / 手柄 X、RB、RT | 「跑」 |
| 暂停 | `Esc` / `P` / 手柄 Start | — |
| 静音 | `M` / 菜单右上角「音效」 | 菜单右上角 |
| 开始 / 下一关 / 重来 | `Enter` / `空格` | 菜单与结算按钮 |

## 玩法规则

- **物理手感**（`game/constants.ts`，60 Hz 固定步进、tile = 1 m）：满跳约 3.5 格高、0.37 s 到顶（`JUMP_V = 18`、上升 `G_RISE = 48.5`、下落 `G_FALL = 87.3` = 1.8×），松开跳键切断上升（×0.45）得到小跳；按住跳键且接近顶点时重力 ×0.75 滞空；土狼时间 6 tick（0.10 s）、跳跃缓冲 7 tick（0.12 s）；行走 5.5 / 奔跑 9.5 m/s，地面加速 70、空中 0.65×、摩擦 55。
- **敌人**（`game/engine.ts`）：
  - **芽芽怪**（sprout）：地面巡逻，从上方踩 → 压扁 +100 分并弹起（按住跳键弹得更高：11.5 / 14.5），侧面碰到受伤。
  - **铁壳虫**（shellbug）：踩一下缩壳，再碰壳把它踢飞成滑壳（9.5 m/s，撞飞沿途其它敌人，碰墙反弹，7 秒后钻出来）；滑壳侧面碰到会受伤，从上方踩可再次定住。
  - **扑扑蛾**（flutter）：按正弦轨迹在锚点附近来回飞，只能踩或无敌撞。
  - **刺刺球**（spiky）：踩不得，只能靠星铃无敌、顶砖掀翻或滑壳撞飞。
  - 连续踩怪不落地：100 → 200 → 400 → 800 分，连踩 8 只 +1 命。
- **砖块 / 问号砖**：从下方顶问号砖 → 空砖 + 金币（+200）/ 星苹果 / 星铃；小个子顶砖只弹一下，变大后能顶碎砖块（+50，8 块碎片）；顶砖能掀翻站上面的敌人。
- **能力**：**星苹果** 让豆丁变大（+1000，被撞只会变小并获得 1.8 s 无敌，不会直接掉命）；**星铃** 进入 9 秒彩虹无敌，碰到敌人直接撞飞（+200）。
- **机关**：弹簧（27.5 m/s，约 7.8 m，可弹上 6 m 高台）、地刺、水平 / 垂直移动木平台（站上去会被带着走）、水管、浮空木板平台、可碎砖墙。
- **关卡与生命**：3 条命、每关 300 秒（1-3 为 320 秒），100 枚金币 +1 命；掉坑 / 超时 / 小个子受伤掉一条命并在最近的**检查点旗**重生（旗帜变金），命尽 Game Over；三关全部过旗杆 → 通关结算。
- **计分**：金币 +200、踩怪 / 踢壳 +100、星铃撞飞 +200、道具 +1000、碎砖 +50；碰到终点旗杆按抓杆高度给 `1000 + 600 × 高度档` 的旗杆奖励，外加剩余秒数 ×10 的时间奖励。最高分存 `localStorage`（`fungame.clover.best.v1`），经宿主桥接按 `scoring.type = "high"` 上报。

## 目录

```
src/
  fungame.ts                接入趣游盒子宿主（menu / playing / paused / over 映射，支持 pause / resume / restart / setMute）
  App.tsx                   Canvas + 键盘 / 手柄输入 + 调试钩子 window.__clover（仅 ?debug=1）
  game/
    constants.ts            物理与玩法常量、方块编码
    levels.ts               关卡构建器 Builder + 三关关卡数据（1-1 青草坡 / 1-2 落日溪谷 / 1-3 星灯山丘）
    engine.ts               确定性 60 Hz 引擎：平台物理、AABB 碰撞、敌人、砖块、道具、检查点、旗杆、计分
    session.ts              会话：固定步进循环、阶段切换、HUD 推送、最高分 / 静音持久化
    store.ts                zustand 状态（phase / 分数 / 金币 / 生命 / 时间 / 能力 / 结算信息）
    audio.ts               Web Audio 音效与 BGM（本地 mp3，场景切换 / 静音 / 受伤与过关 duck）
  scene/
    Scene.tsx               场景总装、侧视跟随相机、跟随玩家的平行光阴影、Bloom + Vignette 后处理、?debug 帧统计
    LevelView.tsx           地形实例化绘制（草 / 土 / 石 / 水管 / 木板）+ 动态砖块（顶砖弹跳 / 打碎 / 变空）
    StageDecor.tsx          弹簧、地刺、检查点旗、终点旗杆（滑旗动画）、移动木平台
    GameEntities.tsx        主角骨骼动画状态机（7 段重定向动画）、敌人表现、金币池、道具池
    Backdrop.tsx            主题天空 + 视差圆丘 + 漂浮云朵 + 卡通树
    Effects.tsx             700 粒子池 + 光环 / 冲击环 + 漂浮分数文字（金币、踩怪、碎砖、变大、彩带、1UP）
    canvasTextures.ts       程序化 Canvas 贴图：问号砖 / 空砖 / 水管 / 木板 / 方格旗 / 星星精灵
    materials.ts / assets.tsx 方块贴图加载、GLB 模型清单与 TintedModel（自发光提亮）
  ui/                       StartMenu（关卡卡片 + 操作说明）、Hud、Overlays（开场卡 / 暂停 / 过关 / 通关 / 失败）、TouchControls
  test/engine.test.ts       22 项 vitest：跳跃高度与滞空、小跳、土狼时间、跳跃缓冲、各敌人交互、砖块 / 道具、过关 / 掉坑 / 平台携带、关卡数据完整性、三关弹簧 → 高台可达性
public/
  models/v2/*.glb           hero（含 hero_anims.glb）、4 种敌人、星苹果、星铃、金币、终点旗、树 + manifest.json
  tex/*.jpg                 可平铺卡通贴图 grass_top / dirt / brick / stone
  art/*.jpg                 sky_day / sky_sunset / sky_night 与开始菜单主视觉 backdrop.jpg
  audio/*.mp3               15 个音效 + 144 BPM 草原主题循环 BGM
```

## 资产重新生成

所有脚本都在 `.comfy-work/`（不进 git），按顺序执行：

```bash
python clover_real_gen.py models      # ComfyUI z_image_turbo（v2 卡通写实）：角色 / 敌人 / 道具 / 树概念图 -> clover_concepts/
python clover_real_gen.py tex sky art # 4 张材质原图、3 张天空、开始菜单主视觉 -> clover_raw/
python clover_assets_post.py          # Pillow / numpy：材质无缝化、天空与主视觉调色 -> public/tex、public/art
python clover_3d.py                   # ComfyUI Trellis2 图生 3D -> models3d_clover/*.glb（约 25–620 s 一个，单次约 25 分钟）
blender -b --python clover_models_post.py     # 归一化米制 / 底面中心 / 朝向 +Z，压成 JPEG GLB -> public/models/v2/ + manifest.json
blender -b --python clover_hero_rig.py        # 主角绑定到重塑的 TPS 人形骨架 -> public/models/v2/hero.glb
python clover_hero_anims.py           # 纯 Python GLB 补丁：从 tps_mannequin_backup/ 重定向并合并 7 段动画 -> hero_anims.glb
python clover_audio.py                # numpy / scipy 离线合成 15 个音效 + 144 BPM 16 小节循环 BGM，ffmpeg 转 MP3 -> public/audio
```

首版的「黏土玩具」概念图与模型备份在 `.comfy-work/clover_v1_backup/`（旧脚本 `clover_assets_gen.py` 对应 v1 seeds 12xxx）。

## 运行与验证

```bash
pnpm --dir games/clover test        # vitest：22 项引擎 / 关卡测试
pnpm --dir games/clover typecheck   # tsc --noEmit
node scripts/dev-game.mjs clover --port 5302
pnpm build:game clover              # 构建到 apps/client/public/games/clover/
```

调试 / 截图脚本（Playwright + 本机 Edge）在 `.comfy-work/shots/clover-*.mjs`；页面在 `?debug=1` 时暴露 `window.__clover`：`store`、`engine()`、`start(levelIndex)`、`next()`、`retry()`、`menu()`、`pause()`、`tp(x, y)`（传送到任意位置）、`info()`（阶段 / 分数 / 生命 / 玩家坐标 / 音频 / 渲染统计），以及每帧的 `window.__clFrame`（draw calls / 三角面 / fps / 几何体 / 贴图数）。`?post=0` 可关闭 Bloom + Vignette 后处理（触屏设备默认关闭）。

## 性能与画质

- **桌面 GPU**（1440×810，无头 Edge，ANGLE D3D11，AMD RX 6600 XT，`?debug=1`）：**57–110 draw calls、4.8–13.9 万三角面、约 49–58 fps**（受 60 Hz 刷新上限约束），无控制台报错；地形全部实例化绘制，金币 / 粒子 / 分数文字走对象池。
- **横屏手机**（844×390 @2x 触屏，`max-height: 480px` 紧凑布局）：**57 draw calls、11.8 万三角面**，关闭后处理；HUD、菜单与结算面板在 844×390 与 667×375 下均不溢出、不裁切。

## 已知限制

- 横版 2.5D：玩法在 z = 0 平面内进行，镜头只做水平跟随与有限垂直跟随，不支持自由视角。
- 关卡为代码内定义的 3 关固定布局，没有关卡编辑器。
- 手柄支持为标准 Gamepad 轮询（方向键 / 左摇杆移动、A 跳、X / RB / RT 奔跑、Start 暂停 / 确认），不做按键重映射。
- 主角动画来自公开人形动画库的重定向，只有 7 段（待机 / 跑 / 起跳 / 滞空 / 落地 / 受击 / 倒地），敌人为程序化位移与倾斜 / 压缩，没有骨骼动画。
- `flag.glb`（4.4 m 方格旗）在 manifest 与预载清单里，但场景中的终点旗杆是程序化 Canvas 方格旗 + 摆动平面，该模型暂未参与渲染。
