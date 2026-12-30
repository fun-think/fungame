# 焰雷对决 · BLAZE & THUNDER 3D（fighter）

> 一款用 **React Three Fiber** 写的 3D 街机格斗：黄昏龙港擂台上，烈焰拳豪**凌焰**与惊雷腿姬**苍雷**宿命对决。轻拳、重拳、腿法自由连段并取消成必杀，攒满气槽释放带切入特写的超必杀连打，三档 AI 或本地双人三局两胜。

两位高精度角色模型（`yan.glb` 约 8 万三角面 / 19 骨骼；`lei.glb` 约 8 万三角面 / 21 骨骼含马尾；各 3 张 2048×2048 PBR 贴图）、主视觉、擂台背景、立绘头像、地面 / 墙面贴图、30 个音效与三首循环 BGM 全部由本地 ComfyUI / Python / Blender 离线生成（脚本在仓库根目录的 `.comfy-work/fighter_*.py`，见下方「资产重新生成」）；**拳脚 / 必杀 / 超必杀动作**由运行时代码的 IK 姿态库按帧驱动，**胜利 / 挑衅**使用 ComfyUI-HyMotion 烘焙的动作剪辑。

## 操作

| 动作 | P1（键盘） | P2 本地双人（键盘） | 触屏 | 手柄（标准映射） |
| --- | --- | --- | --- | --- |
| 移动 | `A` / `D` | `←` / `→` | 左侧方向键 | 左摇杆 / 十字键 |
| 跳跃 | `W` | `↑` | 方向键上 | A / 十字键上 |
| 下蹲 / 蹲防 | `S` | `↓` | 方向键下 | 十字键下 |
| 轻拳 / 重拳 / 腿法 | `J` / `K` / `L` | 小键盘 `1` / `2` / `3` | 轻拳 / 重拳 / 腿法 | X / Y / B |
| 必杀·气功波（25 气） | `空格` | 小键盘 `5` | 气功 | RB |
| 升龙破（25 气，起手无敌） | `U` | 小键盘 `4` | 升龙 | LB |
| 超必杀（100 气） | `I` | 小键盘 `6` | 超杀 | RT |
| 防御（或向后拉） | `Shift` | 小键盘 `0` | 方向键后拉 | LT |
| 冲刺 | 双击左右方向 | 双击左右方向 | 双击方向键 | — |
| 暂停 / 继续 | `Esc` / `P` | `Esc` / `P` | 右上角按钮 | Start |
| 静音 | `M` | `M` | 右上角喇叭 | — |

- 菜单：`Enter` 开始对决，`A` / `D` 或 `←` / `→` 切换出战斗士，`W` / `S` 切换难度（单人模式）。
- 触屏设备（或 `?touch=1`）自动启用 SDK `installTouchControls` 的方向键与六个动作键；横屏游玩。
- 游戏内 `?debug=1` 会挂载 `window.__fighter` 调试钩子，供 `scripts/capture-covers.mjs` 与 QA 脚本使用。

## 玩法与数值

- **对局**：三局两胜，每回合 60 秒；时间到由剩余生命多的一方获胜，平局加赛一回合。擂台左右边界 ±5.3 m，双方不可穿身（推挤盒 0.7 m）。
- **生命 / 气槽**：生命 100；气槽上限 100，开局 32，命中、被击与防御都会涨气（招式表 `meterGain`）。必杀消耗 25 气，超必杀消耗 100 气。
- **招式**（60 Hz 定步长引擎，`startup / active / recovery` 单位为帧）：

| 招式 | 指令（站立） | 指令（下蹲） | 发生 / 持续 / 收招 | 伤害 | 特性 |
| --- | --- | --- | --- | --- | --- |
| 刺拳 JAB | 轻拳 | — | 4 / 3 / 9 | 4 | 中段，命中可取消成重拳 / 腿法 |
| 下段刺拳 LOW JAB | — | 轻拳 | 4 / 3 / 9 | 3 | 下段（需蹲防），命中可取消 |
| 崩山重拳 HEAVY BLOW | 重拳 | — | 10 / 4 / 20 | 11 | 中段，凌焰加成 ×1 |
| 回旋踢 ROUNDHOUSE | 腿法 | — | 8 / 4 / 16 | 8 | 中段，苍雷加成 ×1，命中可取消 |
| 升龙拳 RISING FIST | — | 重拳 | 8 / 5 / 23 | 9 | 中段浮空起手，可接续 |
| 扫堂腿 SWEEP | — | 腿法 | 9 / 4 / 22 | 7 | 下段击倒（需蹲防） |
| 飞燕踢 FLYING KICK | 空中腿法 | — | 5 / 9 / 6 | 8 | 上段 / 跳入（需站防） |
| 烈焰掌 / 苍雷破 QI BLAST | 空格（25 气） | 空格 | 13 / — / 26 | 10 | 飞行道具，可互相抵消（对撞） |
| 升天破 / 惊雷升龙 DRAGON RISE | U（25 气） | U | 5 / 7 / 22 | 13 | 起手无敌的对空升龙，击倒 |
| 超必杀 SUPER ART | I（100 气） | I | 10 / — / 30 | 38 | 7 段切入特写连打 + 终结一击（54 帧超必杀停顿，格挡仍受 6 削血） |

- **防御**：按住防御或向后拉自动站防；**下段**攻击必须蹲防，**跳入（上段）**必须站防，中段站防即可无伤挡下。防御中可切换蹲防 / 站防。
- **连段与取消**：轻攻击命中后可取消成重拳 / 腿法，命中后再取消成必杀 / 超必杀；连段每多命中一次伤害递减 15%（下限 55%）。命中 / 受击带有 hitstop 与震屏。
- **AI（`game/ai.ts`）**：三档预设 `rookie / fighter / master`（反应、防御、压进、连段、发波、对空、决策间隔、惩罚、变招、超杀倾向等参数），宗师会持续举盾到对手收招、在硬直时惩罚、在被举盾时变招下段，并在满气时释放超必杀。结算难度加成：新秀 0 / 高手 +600 / 宗师 +1500。
- **计分**（`scoring.type = "high"`，单位「分」，历史最高分存于 `localStorage: fungame.fighter.best.v1` 并通过宿主桥上报）：
  - 胜利：2000 + 剩余时间 × 25 + 胜利回合剩余生命 × 20 + 最大连击 × 120 + 胜场 × 300 + 难度加成 + 无伤回合（PERFECT）× 800；
  - 失败：150 + 胜场 × 300 + 最大连击 × 60 + 造成伤害 × 8 + 剩余时间 × 5。

## 场景与角色

- **龙港擂台**：黄昏霓虹港湾背景板 + 石质擂台地面（符阵圆环）/ 朱红栏杆与立柱 / 两侧「焰」「雷」旗幡 / 灯笼串 / 远景城市与夕阳（`public/art/{arena,stage_backdrop}.jpg`、`public/tex/{floor,wall}.jpg`），浮空火星与点光源，Bloom / 暗角后处理（`?low=1` 或 `?post=0` 关闭后处理与降低阴影分辨率）。
- **角色驱动**：`scene/rig.ts` 提供 19 根人形骨骼 + 马尾的 FK/IK 求解器，`scene/poses.ts` 姿态库根据引擎状态与帧号生成髋部偏移、躯干角度与手脚 IK 目标，`scene/Character.tsx` 逐帧写入骨骼并叠加拳套光效与受击闪白；KO / 胜利时播放 HyMotion 烘焙的 Victory 动作。
- **特效**（`scene/Effects.tsx`）：气功波投掷物与对撞、升龙 / 超必杀命中火花与冲击环、火焰 / 雷电流光、地面法阵、屏幕闪光与镜头震动；`ui/Overlays.tsx` 提供超必杀切入特写（角色立绘 + 招式名）、回合横幅（ROUND / FIGHT / K.O. / PERFECT）、暂停与结算。
- **音频**（`game/audio.ts`）：菜单 / 对局 / 决胜三轨 BGM 交叉淡入（比赛点自动切到决胜曲），必杀与超必杀时音乐自动压低（ducking）；30 个离线合成音效，WebAudio 优先解码 mp3。

## 目录

```
games/fighter/
  index.html / package.json / vite.config.ts / tsconfig.json
  public/
    models/{yan,lei}.glb + *.json    2 个归一化骨骼角色（80k 三角面 / 2048 PBR 贴图，19 / 21 骨骼）
    art/                             keyart、arena、stage_backdrop、portrait_*、face_*
    tex/{floor,wall}.jpg             擂台石地与墙面可平铺贴图
    audio/                           bgm_{menu,fight,final}.mp3 + 30 个音效 mp3
  src/
    App.tsx                          Canvas、键盘 / 手柄 / 触屏输入、主菜单 / HUD / 叠加层与调试钩子
    fungame.ts                       趣游盒子宿主桥（状态映射 / 最高分 / 暂停 / 重开 / 静音）
    game/
      constants.ts                   斗士、招式帧数据、连段递减、难度预设与键位提示
      types.ts                       引擎 / 输入 / 状态类型
      engine.ts                      60 Hz 定步长格斗引擎：移动 / 跳跃 / 冲刺 / 攻击与判定 / 防御 / 连段取消 / 气槽 / 弹道对撞 / 超必杀 / 回合与计分
      ai.ts                          三档 AI：感知、防御、压进、连段、对空、惩罚、变招与超杀决策
      input.ts                       键盘 + 标准手柄采样与合并（P1/P2）
      store.ts                       zustand 状态：阶段、配置、HUD 数据、横幅 / 切入 / 连击 / 结算与最高分持久化
      session.ts                     引擎循环（60 Hz 累加器）、事件 → 音效 / 特效 / HUD、暂停 / 重开 / 调试 API
      audio.ts                       BGM 三轨交叉淡入 + 30 个音效
    scene/
      Scene.tsx                      相机、后处理与角色 / 舞台 / 特效总装
      Stage.tsx                      龙港擂台与灯光
      Character.tsx                  角色加载、骨骼驱动、受击反馈与胜利剪辑
      rig.ts / poses.ts              人形 FK/IK 求解器与格斗姿态库
      Effects.tsx                    投掷物、命中火花、超必杀与常驻火星
      textures.ts / assets.ts        Canvas 光晕 / 火花贴图与资源路径
    ui/
      StartMenu.tsx                  主视觉、斗士 / 模式 / 难度选择
      Hud.tsx                        生命条、气槽、回合数、计时与连击
      Overlays.tsx                   切入特写、横幅、暂停与结算
      icons.tsx
    styles.css
    test/engine.test.ts              18 项 vitest：移动 / 跳跃 / 冲刺 / 命中 / 防御 / 取消连段 / 必杀 / 超必杀 / 回合 / 计分 / AI 对局
```

## 资产重新生成

```bash
# 概念图 / 主视觉 / 贴图（ComfyUI z_image_turbo）
python .comfy-work/fighter_gen.py
# 角色图生 3D（ComfyUI Pixal3D 模板，HQ 高模：80,000 面 / 2048 贴图集 + Normal + AO / shape 28 · tex 24 · decode 20 步；--legacy 回退 14k/1K 旧档）
python .comfy-work/fighter_3d.py
# 归一化 + 人形骨架绑定（Blender：连通分量检查 + heat weights + 无权重顶点回填）
blender -b --python .comfy-work/fighter_blender_rig.py
# HyMotion 动作（ComfyUI-HyMotion）+ 重定向烘焙（Blender）
python .comfy-work/fighter_hymotion_gen.py
blender -b --python .comfy-work/fighter_hymotion_bake.py -- --bake yan,lei
# 贴图 / 立绘后处理并复制到 public + 音频（ACE-Step 配乐 + numpy/scipy 音效）
python .comfy-work/fighter_assets_post.py
python .comfy-work/fighter_audio.py
```

## 验证与性能

- `pnpm --dir games/fighter test`：18/18 通过（约 0.6 s）；`pnpm --dir games/fighter typecheck` 通过；`pnpm --dir games/fighter build` 通过（`index.js` 约 1.47 MB，gzip 416 KB）。
- 角色高模：`models/{yan,lei}.glb` 约 5.0 / 5.3 MB（80k 三角面、3 张 2048×2048 WebP PBR 贴图、内嵌 Victory / Taunt）；`scene/Character.tsx` 保留 2K 贴图原生粗糙度 / 金属度，`FrontSide` + 各向异性 ≤8。
- 姿态验收：`pose_qa.mjs`（凌焰 / 苍雷 × 待机、防御、下蹲、蹲防、格挡受击、冲刺、起身、受击、行走共 22 张特写）与 `hq_poses` 16 招定格确认右臂护头位在躯干外侧、出招收手不穿胸。
- 封面 / 截图：`node scripts/capture-covers.mjs --only fighter --force` 生成 `apps/client/public/covers/fighter.jpg`、`screenshots/fighter-{1,2}.jpg`（第二张定格在超必杀切入特写），`docs/images/fighter.jpg` 为最终高模实机连打画面。
- 宿主集成：`packages/game-registry`（id `fighter`、category `action`、sortWeight 98）与 `locales.ts` 英文文案；`pnpm build:game fighter` + `pnpm build:shell` 后经 Playwright 验证游戏库（20 款、封面无破图）、详情页与 `#/play/fighter` iframe 启动。
- 性能：`?low=1` / `?post=0` 关闭后处理；`dpr` 限制在 1–1.25（low）/ 1–1.6（high），阴影贴图 1024 / 2048；移动端与桌面均以 60 Hz 定步长模拟，渲染帧率无关。
