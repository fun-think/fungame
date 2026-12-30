# 节奏星球 · RHYTHM PLANET 3D（rhythm）

> 一款用 **React Three Fiber** 写的 3D 太空演唱会音乐节奏游戏：带着鼓手、贝斯手、键盘手、吉他手四只动物乐手登上星环舞台，跟着 120–168 BPM 的原创曲目，在四条发光音轨上 **点击**、**长按**、**沿菱形滑动链横扫**，乐句重音响起时按下 **星拍**。命中攒能量、连击不断档，能量满格进入 8 秒 **FEVER（得分 ×2）**，三首曲目 × 普通 / 困难六张谱面，向 **S+** 评级发起冲击。

四名动物乐手、音箱塔、射灯、巨型星徽模型，舞台地板 / 金属 / 幕布可平铺贴图，星云天空挂画、开始菜单主视觉、三首曲目封面，以及三首原创歌曲、13 个音效与全部六张谱面，都由本地 ComfyUI / Blender / Python 离线生成（脚本在仓库根目录的 `.comfy-work/`，见下方「资产重新生成」）；轨道板、节拍线、接收器、音符宝石、五角星音符、粒子、光柱和全部文字由运行时代码程序化生成。

## 操作

| 动作 | 键鼠 / 手柄 | 触屏 |
| --- | --- | --- |
| 敲击四条轨道 | `D` `F` `J` `K`（依次是鼓手 / 贝斯 / 键盘 / 吉他）· 手柄 `A` `B` `X` `Y` | 在底部四条轨道区直接点按 |
| 长按音符 | 按住对应轨道键直到光条走完（结束前 0.10 s 内松手按松手时刻判定） | 按住轨道区不放 |
| 滑动链 | 沿菱形顺序依次按下对应轨道键（如 `D → F → J → K`） | 手指按住沿轨道区横向拖过 |
| 星拍重音 | `空格` · 手柄 `LB` / `RB` · 点右下角「星拍」按钮 | 点右下角「星拍」按钮 |
| 选曲 / 换难度（菜单） | 点击卡片 · `←` `→` 选曲 · `↑` `↓` 换难度 · `1`–`3` 直选 · `Enter` 开演 | 点卡片与难度按钮 |
| 暂停 / 静音 | `Esc` / `P` 暂停 · `M` 静音 · 手柄 `Start` 开始 / 暂停 / 重来 | 左上角暂停按钮 / 右上角喇叭 |
| 结算后重来 | `Enter` / `空格` | 结算按钮 |

## 玩法规则

- **判定窗口**（`game/constants.ts`）：PERFECT ±45 ms · GREAT ±90 ms · GOOD ±135 ms；超过 ±135 ms 仍会消耗该音符并记 MISS，漏掉超过 180 ms 自动 MISS。判定时钟 = Web Audio `currentTime` − 起播时刻 − 输出延迟 + 校准偏移（菜单里可按 10 ms 步进微调偏移并持久化）。
- **音符类型与分值**：
  - **点击**（宝石）：1 个判定点，1000 分。
  - **长按**（光束 + 尾帽）：头 400 分 + 尾 600 分；按住直到光条走完（结束前 0.10 s 内松手按 ±45 / ±90 / ±135 ms 判定；一直按住到结束 + 0.12 s 自动 PERFECT；提前松手尾判 MISS）。
  - **滑动链**（菱形 + 连线，3–4 个锚点、不同轨道）：头 400 分 + 每个后续锚点 300 分；沿菱形依次按下对应轨道；任一锚点漏掉 / 超时则整条链中断并记一次 MISS。
  - **星拍**（金星）：1500 分，命中额外 **+12 能量**；乐句重音（副歌 / 间奏开头）出现。
- **得分**：每个判定点按比例计分（PERFECT 100% / GREAT 70% / GOOD 40% / MISS 0），FEVER 期间所得分数 ×2（准确率仍按基础分计算）。
- **连击**：任意非 MISS 判定 +1 连击（长按头尾、滑动每一段、星拍都算）；MISS 清空连击；10 / 25 / 50 / 100 / 150 / 200 / 300 连击有提示。
- **能量与 FEVER**：开局 50 能量（上限 100）；PERFECT +2.5 / GREAT +1.5 / GOOD +0.2 / MISS −7；满 100 立即进入 **8 秒 FEVER（得分 ×2、期间能量冻结且 MISS 不掉能量）**，结束时能量回落到 50；能量归零则演出中断（提前结算，不记入最高分）。
- **评级**：按准确率 = 基础得分 / 谱面满分：**S+ ≥ 98% · S ≥ 95% · A ≥ 90% · B ≥ 80% · C ≥ 70% · 其余 D**；通关且全程无 MISS 为 **FULL COMBO**，全部判定点 PERFECT 为 **ALL PERFECT**。
- **最高纪录**：按「曲目 : 难度」保存在 `localStorage`（`fungame.rhythm.best.v1`），只记录通关成绩（分数更高覆盖；同分取更好徽章 / 准确率）；菜单曲目卡片显示每档难度最佳评级、分数与 FC 标记；静音与偏移分别存 `fungame.rhythm.muted.v1` / `fungame.rhythm.offset.v1`，上次选曲存 `fungame.rhythm.pick.v1`。

## 曲目与谱面

| 曲目 | BPM / 时长 | 风格 | 普通（等级 · 音符 · 星拍 · 满分） | 困难（等级 · 音符 · 星拍 · 满分） |
| --- | --- | --- | --- | --- |
| 晨星序曲 · Starlight Overture | 120 BPM · 1:04 | C 大调明亮电子流行 | Lv.2 · 120 · 3 · 124,800 | Lv.4 · 207 · 5 · 216,300 |
| 霓虹脉冲 · Neon Pulse | 140 BPM · 1:02 | A 小调合成器浪潮 | Lv.3 · 124 · 3 · 129,400 | Lv.5 · 191 · 5 · 200,300 |
| 超新星狂想 · Supernova Rhapsody | 168 BPM · 0:57 | E 小调欧陆节拍 | Lv.4 · 128 · 3 · 133,400 | Lv.6 · 228 · 5 · 237,000 |

谱面由 `.comfy-work/rhythm_audio.py` 在渲染音频的同一拍点网格上生成（`public/songs/<song>_{easy,hard}.json` + `manifest.json`），保证每个音符都落在音乐拍点上：全曲同刻最多 2 个音符，普通难度无 16 分连打，140 / 168 BPM 的困难谱仅在副歌保留孤立 16 分双押，4 条轨道不重叠不粘连，星拍前留出 ±0.30 s 净空。

## 目录

```
src/
  fungame.ts                接入趣游盒子宿主（menu / playing / paused / over 映射，支持 pause / resume / restart / setMute）
  App.tsx                   Canvas + 键盘 / 手柄输入 + 音频解锁 + 调试钩子 window.__rhythm（仅 ?debug=1）
  game/
    constants.ts            判定 / 计分 / 能量 / FEVER 常量、轨道配色、场景与速度参数
    types.ts                谱面 / 引擎事件 / 结果类型
    engine.ts               时间驱动判定引擎：点击 / 长按 / 滑动链 / 星拍、自动 MISS、能量与 FEVER、评级、结算
    chart.ts                曲目清单与谱面 JSON 加载、URL 工具
    session.ts              会话：选曲、倒计时、暂停恢复、Web Audio 时钟同步、事件分发、自动演奏（仅调试）、快照
    store.ts                zustand 状态（phase / 曲目 / 分数 / 连击 / 能量 / 进度 / 判定弹字 / 结算）
    audio.ts                Web Audio：歌曲 mp3（倒计时后起播 / 暂停续播 / 菜单试听）与 13 个音效
    records.ts              最高纪录 / 静音 / 偏移 / 上次选曲的 localStorage 读写
  scene/
    Scene.tsx               场景总装：镜头（节拍呼吸 / FEVER 推近 / 星拍脉冲）、灯光阴影、后处理（Bloom + Vignette，触屏或 ?post=0 关闭）
    Backdrop.tsx            星云天空挂画背景、六边形舞台地板、霓虹平台环、幕布、霓虹星徽 / 音箱塔 / 射灯 GLB、浮空星光、舞台光柱
    Band.tsx                四名动物乐手 + 四色台阶：跟拍弹跳、命中对应轨道时跃起、星拍依次起跳、FEVER 摇摆与定点彩色射灯
    Highway.tsx             四轨音阶：发光轨道板、分隔线、随拍滚动的节拍线、四色接收器与 D/F/J/K 键帽标签、星拍标记
    Notes.tsx               音符渲染池（InstancedMesh）：宝石、长按光束与尾帽、滑动菱形链与连线、星拍金星
    Effects.tsx             460 粒子池（星芒 / 彩纸）、冲击环、光柱、星拍金色爆发、FEVER 彩纸
    canvasTextures.ts       程序化 Canvas 贴图与几何：星芒 / 光晕 / 光柱 / 圆环 / 键帽标签 / 五角星
    materials.ts / assets.tsx 无缝贴图加载、GLB 清单与 TintedModel（自发光提亮 / 着色）
  ui/                       StartMenu（主视觉 + 曲目卡片 + 难度切换 + 偏移校准 + 登台指南）、Hud、Overlays（加载 / 倒计时 / 暂停 / 结算）、TouchControls、icons
  test/engine.test.ts       34 项 vitest：判定窗口与评级、点击 / 长按 / 滑动 / 星拍、能量与 FEVER、失败与通关、纪录、六张正式谱面结构与完美机器人全清
public/
  models/v2/*.glb           drummer / bassist / keytarist / guitarist / speaker / spotlight / neon_star + manifest.json
  tex/*.jpg                 可平铺贴图 stage_floor / stage_metal / curtain
  art/*.jpg                 sky（星云天空挂画）与 backdrop（开始菜单主视觉）
  songs/                    manifest.json、<song>_{easy,hard}.json 六张谱面、cover_{starlight,neon,supernova}.jpg
  audio/*.mp3               三首原创曲目 + 13 个音效（hit0–hit3 / perfect / miss / star / fever / count / go / ui / win / fail）
```

## 资产重新生成

所有脚本都在 `.comfy-work/`（不进 git），按顺序执行：

```bash
python rhythm_gen.py models            # ComfyUI z_image_turbo：7 个模型概念图 -> rhythm_concepts/
python rhythm_gen.py tex sky art covers # 3 张无缝材质、星云天空、开始菜单主视觉、3 张曲目封面 -> rhythm_raw/ rhythm_covers/
python rhythm_assets_post.py           # Pillow / numpy：材质无缝化、天空与主视觉调色、封面裁切 -> public/tex、public/art、public/songs
python rhythm_3d.py                    # ComfyUI Trellis2 图生 3D -> models3d_rhythm/*.glb（7 个，约 15–20 分钟）
blender -b --python rhythm_models_post.py  # 归一化米制 / 底面中心 / 朝向 +Z，压成 JPEG GLB -> public/models/v2/ + manifest.json
python rhythm_audio.py songs           # numpy / scipy 合成 3 首曲目 -> public/audio/*.mp3
python rhythm_audio.py sfx             # 13 个音效 -> public/audio/*.mp3
python rhythm_audio.py charts          # 按同一拍点网格生成 6 张谱面 + manifest.json -> public/songs/
```

manifest（米制、底面中心、朝向 +Z）：

| 模型 | 尺寸 (m) | 三角面 | 说明 |
| --- | --- | --- | --- |
| drummer | 1.04 × 1.32 × 1.29 | 8,990 | 小熊猫鼓手（轨道 0 · 青） |
| bassist | 1.20 × 1.36 × 0.65 | 8,998 | 蓝猫贝斯手（轨道 1 · 青绿） |
| keytarist | 1.02 × 1.46 × 0.67 | 8,998 | 黄兔键盘手（轨道 2 · 琥珀） |
| guitarist | 1.28 × 1.36 × 0.92 | 8,987 | 紫狐吉他手（轨道 3 · 洋红） |
| speaker | 0.94 × 1.90 × 0.81 | 6,000 | 音箱塔 |
| spotlight | 1.13 × 1.05 × 1.05 | 4,992 | 舞台射灯 |
| neon_star | 1.83 × 2.20 × 1.83 | 6,000 | 巨型星徽 |

鼓手概念图最初选用 `drummer_s15102`，Trellis2 在 `BakeTextureFromVoxel` 节点连续显存不足（≈41.8 GiB 已用 + 14.2 GiB 请求，即使调用 `/free` 清空仍失败），改用同一批概念图的 `drummer_s15101` 后一次生成成功（`remesh=384, tex=768`）。

## 运行与验证

```bash
pnpm --dir games/rhythm test        # vitest：34 项引擎 / 谱面测试
pnpm --dir games/rhythm typecheck   # tsc --noEmit
node scripts/dev-game.mjs rhythm --port 5307
pnpm build:game rhythm              # 构建到 apps/client/public/games/rhythm/
```

调试 / 截图脚本（Playwright + 本机 Edge）在 `.comfy-work/shots/rhythm-*.mjs`；页面在 `?debug=1` 时暴露 `window.__rhythm`：`store`、`engine()`、`chart()`、`selectSong(id)`、`selectDifficulty(d)`、`start(songId?, difficulty?)`、`startSelected()`、`retry()`、`menu()`、`pause()`、`press(lane)` / `release(lane)` / `star()`、`bot(on)`（自动完美演奏，供 QA 与演示）、`setOffset(sec)`、`setMuted(m)`、`time()`、`next()`（接下来 12 个待判定音符时刻 / 类型 / 轨道）、`screenOf(lane)`（接收器屏幕坐标，供真实鼠标 / 触屏点击测试）、`snapshot()` / `info()`（阶段 / 分数 / 连击 / 能量 / 倒计时 / 谱面引擎统计 / 待判定音符 / 结果 / 纪录 / 音频 / 渲染统计），以及每帧的 `window.__clFrame`（draw calls / 三角面 / fps / 几何体 / 贴图数）。`?post=0` 可关闭 Bloom + Vignette 后处理（触屏设备默认关闭）。

## 性能与画质

- **桌面 GPU**（1440×810，无头 Edge，ANGLE D3D11，AMD RX 6600 XT，`?debug=1`）：**124–129 draw calls、18.5–18.9 万三角面、约 120–131 fps**（高于 60 Hz 刷新率的未锁帧测量；不含 `?post` 关闭），全程 0 控制台报错。
- **横屏手机**（844×390 @2x 与 667×375 @2x 触屏，真实触摸点击）：**107 draw calls、约 18.6 万三角面、128–131 fps**；HUD 顶栏不裁切、星拍按钮在屏内、轨道触控区与 3D 接收器屏幕对齐，真实点击四个轨道均判定 PERFECT。
- 音符 / 特效全部走 InstancedMesh 固定池（宝石 128、菱形 72、光柱 128、星 8、粒子 420）；乐手动画逐帧直接读引擎与命中脉冲，不触发 React 重渲染；HUD 每 50 ms 仅在数值变化时更新。
- 灯光：半球光 + 环境光 + 3 盏方向光（主光投影 2048 阴影贴图）+ 4 盏轨道色点光；触屏设备默认关闭 Bloom / Vignette 后处理。

## 已知限制

- 固定机位（节拍呼吸 / FEVER 推近 / 星拍脉冲），不支持自由旋转或缩放视角。
- 三首曲目 × 两档难度共六张谱面，均为代码生成后固化的 JSON；没有谱面编辑器、在线排行榜（仅本地最高纪录）与随机谱面。
- 长按尾判在结束前 0.10 s 的宽限内按松手时刻判定，一直按住则自动 PERFECT；滑动链不要求按住上一锚点，只需按顺序在各锚点时刻按下对应轨道。
- 音频为离线合成的器乐（无歌词 / 人声）；歌曲在倒计时 1.75 s 后起播，若画面与声音不同步，可在菜单用「偏移 − / +」以 10 ms 步进校准。
- 手柄支持为标准 Gamepad 轮询（`A B X Y` 四轨、`LB / RB` 星拍、`Start` 暂停 / 开始 / 重来），不做按键重映射。
- 乐手为静态 GLB + 程序化弹跳 / 倾斜 / 缩放动画，没有骨骼动画或口型。
