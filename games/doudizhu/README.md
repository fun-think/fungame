# 欢乐斗地主 · 3D 牌桌（doudizhu）

> 一款用 **React Three Fiber** 写的 3D 斗地主：灯笼高挂的欢乐茶馆里，墨绿绒面 3D 牌桌上坐着阿福与小翠两位牌友。完整的三人斗地主规则（叫分抢地主、三张底牌、顺子 / 连对 / 飞机 / 四带二 / 炸弹 / 王炸、春天与反春），三档牌力 AI 与「提示 / 托管」，单局赢豆计分。

牌桌、牌友、徽记与音频均由本地 ComfyUI / Python 离线生成（脚本在仓库根目录 `.comfy-work/doudizhu/`，不入库）；54 张牌面 / 牌背、名称牌、气泡与牌型标签全部由运行时代码用 Canvas 2D 绘制（文字与花色保持代码原生，不交给图像模型）。

## 操作

| 动作 | 键鼠 | 触屏 |
| --- | --- | --- |
| 叫分 | 点击「不叫 / 1 分 / 2 分 / 3 分」，或按 `0`–`3` | 轻触叫分按钮 |
| 选牌 / 取消 | 左键点击 3D 手牌 | 轻触 3D 手牌 |
| 出牌 | 「出牌」按钮或 `Enter` | 轻触「出牌」 |
| 提示（循环推荐） | 「提示」按钮或 `Space` | 轻触「提示」 |
| 不出 | 「不出」按钮或 `Q` | 轻触「不出」 |
| 清空选择 | `Backspace` / `Delete` | 再点已选牌取消 |
| 托管（AI 代打） | 左下角「托管」按钮 | 轻触头像旁的托管按钮 |
| 暂停 / 继续 | `Esc` 或右上角暂停按钮 | 右上角暂停按钮 |
| 静音 | `M` 或右上角音量按钮 | 右上角音量按钮 |
| 规则与牌型速查 | 菜单 / HUD / 暂停中的「规则与牌型」 | 同左 |

## 玩法规则

- **发牌**：54 张牌洗牌后每人 17 张，留 3 张底牌；随机决定先叫分者。
- **叫分抢地主**（`game/engine.ts` `applyBid`）：依次叫 1 / 2 / 3 分或不叫，必须越叫越高；叫 3 分立即成为地主；三家叫完由最高分者当地主；全不叫则流局重新发牌（不扣战绩）。
- **底牌与先手**：地主亮出并拿走 3 张底牌（共 20 张），由地主先出牌。
- **牌型**（`game/combos.ts`）：单张、对子、三张、三带一、三带二、顺子（≥5 张，不含 2 与王）、连对（≥3 对，不含 2 与王）、飞机（≥2 组连续三张）、飞机带单 / 带对（带牌不拆机身点数，带对不拆炸弹）、四带二（四张 + 任意两张单牌）、四带两对（四张 + 两个不同点数的对子）、炸弹、王炸。同一组牌有歧义时（如四组连续三张）优先规范解释为纯飞机；跟牌时在所有合法解释里取能压过目标的最优者。
- **大小**：同牌型同张数比主点数（顺子 / 连对 / 飞机比最大点数，四带二比四张点数）；炸弹压任意普通牌型，更大炸弹压小炸弹，王炸最大。
- **一墩**：跟牌必须压过当前目标，否则「不出」；两家连续不出后由最后出牌者清空墩面重新领出任意牌型。
- **胜负**：地主先出完手牌则地主胜，任意一位农民先出完则农民方胜。
- **倍数与结算**（`computeResult`）：基础底分 = 地主叫分；每打出一个炸弹或王炸倍数 ×2；**春天**（地主胜且两位农民一张未出）或**反春**（农民胜且地主只出过一手牌）倍数再 ×2。每份欢乐豆 = 叫分 × 总倍数 × 100，地主输赢为农民单份的两倍。排行榜记录单局赢豆（落败为 0）；战绩（胜 / 负 / 最高赢豆 / 连胜 / 炸弹数 / 地主胜场）持久化在 `localStorage` 并经宿主存档桥同步。
- **托管**：在出牌阶段任意时刻开启后，AI 会代替玩家行动（叫分阶段不可开启；新开一局自动关闭）。

## AI 设计（`game/ai.ts` + `game/decompose.ts`）

- **手牌拆解**：带记忆化的回溯搜索，把 15 维点数计数拆成组数最少（其次主点数尽量小）的合法牌型组合；兼顾三带、飞机带翅膀、四带二、顺子 / 连对 / 飞机与「最低点作带牌」。用于叫分评估、领出选择与跟牌代价计算，单次 17 张手牌通常在 1 ms 内完成。
- **叫分**：手牌强度 = 王 / 2 / A / K 权重 + 炸弹 / 三张加分 + 拆解组数奖励，叠加难度噪声；三档难度各有阈值（新手约六成不叫，大师更积极抢地主）。
- **领出**：在拆解方案里选「点数低、组合长、带牌优先、不送下家」的一组；下家只剩 1 张时避免出单张、只剩 2 张时避免出对子；只剩炸弹时按点数升序出。
- **跟牌**：枚举所有能压过的方案，按「剩余组数 × 10 + 拆牌代价 + 点数 + 炸弹罚分」打分；队友出的牌一般不压（新手偶尔抢队友），对手剩 ≤2 张时必须拦截，对手牌多时不用炸弹压小牌、不拆炸弹、不用王硬压 2；新手有概率随机过牌或换方案；大师额外记牌（`unseenCounts`）判断「压死」并偏向保留控制牌。
- **自对弈**：`ai.test.ts` 用三档难度的 AI 操作三家跑完整局，验证合法性、终止性与结算自洽。

## 3D 牌桌（`src/scene/`）

- `Table.tsx`：挤出的圆角桌板 —— 桃花心木桌身、黄铜嵌边、墨绿绒面与金线双鱼徽记；ComfyUI 绘制的茶馆夜景作背景墙。
- `Card3D.tsx` + `cardTextures.ts`：Canvas 2D 绘制的 54 张牌面与金纹红背（象牙白牌底、角标、J/Q/K 内框、大小王金芒 / 月牙），带牌体厚度、翻牌、发牌飞入、选中金框高亮与悬停缓动（按真实时间推进，低帧率不拖慢）；选中的牌不移动牌体，避免遮挡相邻手牌或挡住点选。
- `Hands.tsx` / `TrickArea.tsx`：玩家紧密叠放成一条直线的手牌（相邻间距 0.34，恰好露出角标点数与花色；触屏放宽到 0.46 便于点选）、选中牌的金色高亮框与头顶对勾徽章、左右暗牌叠、三张底牌（地主确定后翻开）、三家出牌区、「不出」气泡与牌型标签。
- `SeatAvatar.tsx` / `Nameplates.tsx`：程序化拼装的阿福（草帽 + 八字胡 + 白毛巾）与小翠（双髻红花 + 红袄），成为地主时戴上金红地主帽；面向相机的名称牌显示身份、剩牌数与状态（思考叫分 / 等待 / 不出 / 牌型 / 获胜）。
- `Effects.tsx` / `CameraRig.tsx`：金色浮尘、行动方光圈、炸弹 / 王炸扩散光环与震屏；相机按屏幕比例自适应取景，带轻微指针视差。
- 画质分档（`game/quality.ts`）：HIGH 开启阴影、Bloom / Vignette 与 4× MSAA；MID 触屏 / 低核数去掉后处理；SOFTWARE（SwiftShader / CI 截图）最低 DPR、无阴影无后处理。可用 `?quality=high|mid|software` 与 `?post=1` 强制。

## 目录

```
src/
  fungame.ts                接入趣游盒子宿主（state / score / best / extra，init / pause / resume / restart / setMute / restore）
  App.tsx                   Canvas + HUD + 菜单 / 暂停 / 结算 / 规则弹层，全局快捷键
  debug.tsx                 仅 ?debug=1 安装 window.__doudizhu（info / demoPlay / demoFull / demoResult / select / openRules）
  game/
    cards.ts                花色、点数、54 张牌堆、洗牌、mulberry32 随机数与排序
    combos.ts               牌型识别（多解释候选）、比较、跟牌校验与候选出牌生成
    decompose.ts            记忆化回溯手牌拆解（最少组数）
    ai.ts                   叫分、领出、跟牌、记牌判断与「提示」候选
    engine.ts               纯函数单局引擎：发牌 / 叫分 / 出牌 / 不出 / 结算
    store.ts                zustand 状态机：发牌节奏、AI 计时器、暂停 / 托管、横幅、战绩持久化
    audio.ts                WebAudio 音效与 BGM 管理
    labels.ts / quality.ts  文案与画质分档
  scene/                    Table、Card3D、cardTextures、Hands、TrickArea、SeatAvatar、Nameplates、Effects、CameraRig、Scene
  ui/                       StartMenu、GameHud、Overlays（BannerLayer / Pause / GameOver / RulesModal）、Icons
  styles/                   base / menu / hud / overlays / responsive
  test/                     cards、combos、decompose、engine、ai、store 共 76 项 Vitest 测试
public/
  art/                      backdrop.jpg（茶馆）、avatar_{you,afu,xiaocui}.jpg（牌友头像）、emblem.webp（菜单徽章）、emblem_felt.webp（绒面徽记）
  audio/                    bgm.mp3（ACE-Step 1.5 生成）+ 13 个离线合成音效 mp3
```

## 资产重新生成

脚本位于 `.comfy-work/doudizhu/`（本地开发目录，不入库）：

```bash
node gen_images.mjs                      # ComfyUI z_image_turbo：backdrop、三张头像、桌面徽记
node gen_emblem3.mjs                     # ComfyUI z_image_turbo：无扑克牌的绒面双鱼徽记
python post_assets.py && python post_emblem.py   # PIL 裁剪 / 融合 / 圆形透明边，输出 public/art（webp / jpg）
node gen_audio.mjs bgm 96 <seed> 128 "..."       # ComfyUI ACE-Step 1.5（XL Turbo）：96 秒 128 BPM 喜庆民乐 BGM
python gen_sfx.py                        # numpy / scipy 离线合成 13 个音效 WAV（选牌、出牌、发牌、叫分、地主、炸弹、王炸、春天、胜负…）
node convert_sfx.mjs                     # 上传 WAV 到 ComfyUI LoadAudio → SaveAudioMP3，输出 128k mp3 到 public/audio
```

ComfyUI 模型：`z_image_turbo_bf16.safetensors` + `qwen_3_4b.safetensors` + `ae.safetensors`；音频 `acestep_v1.5_xl_turbo_bf16.safetensors` + `qwen_{0.6b,4b}_ace15.safetensors` + `ace_1.5_vae.safetensors`（默认地址 `http://127.0.0.1:18188`）。

## 运行与验证

```bash
pnpm --dir games/doudizhu test         # vitest：cards / combos / decompose / engine / ai / store 共 76 项
pnpm --dir games/doudizhu typecheck    # tsc --noEmit
node scripts/dev-game.mjs doudizhu     # 单独启动游戏开发服务器（默认 5180）
pnpm build:game doudizhu               # 构建到 apps/client/public/games/doudizhu/
pnpm typecheck                         # 宿主大厅类型检查（含游戏注册表）
```

调试 / 截图脚本在 `.comfy-work/doudizhu/`：`shots.mjs`（桌面 / 横屏手机 / 竖屏截图）、`e2e.mjs`（真实点击的手动出牌、提示、暂停、托管完整一局，24 项断言）、`host.mjs`（构建后的大厅详情页 → 游玩页 iframe → 结算弹窗）。页面在 `?debug=1` 时暴露 `window.__doudizhu`：`info()`、`select(ids)`、`demoPlay()`（摆出玩家回合中盘）、`demoFull()`（玩家地主 20 张牌开局）、`demoResult(won)`（结算样本）、`openRules()`。

## 性能与画质

- 单场景约 30–40 张 3D 牌（每张 2 个带 alphaTest 的平面 + 薄牌体）、2 个程序化牌友与 1 张挤出桌板；贴图以 5 张场景图 + 1 张牌背 + 最多 54 张牌面 Canvas 贴图缓存复用。
- 桌面 GPU 启用 2048 阴影、Bloom / Vignette 与 4× MSAA；触屏 / 低核数设备自动降档。
- 在 1280×720、844×390（横屏手机）与 390×844（竖屏）三种视口下均有截图回归；竖屏因宽度受限会整体拉远相机，游戏元数据标注 `orientation: "landscape"`，宿主会在手机竖屏时提示旋转。

## 已知限制

- 单机 1 人 vs 2 AI，不含联机、明牌 / 加倍 / 记牌器面板。
- 四带二规则允许「四张 + 一对」当作两张单牌；飞机带单的翅膀可为任意单牌（含一对拆成两张单牌与双王）；与部分地方规则可能存在细节差异。
- AI 为启发式（无蒙特卡洛 / 深度搜索），大师档会记牌判断「压死」，但残局不保证最优解。
- 竖屏手机上的 3D 牌桌偏小，建议横屏游玩。
