# 星环飞车 · COSMIC KART GP（kart）

> 一款用 **React Three Fiber + Three.js** 打造的 3D 反重力卡丁车大奖赛：16 条主题赛道、4 座奖杯、8 位动物车手、9 种名次加权道具，弯道漂移蓄力蓝 / 橙 / 紫三档 mini-turbo，跳台滑翔翼与 360° 空中特技，反重力悬浮过弯与碰撞旋转加速，支持单场竞速与四场积分大奖赛。

没有使用任何第三方 IP 角色或赛道：8 位车手（小焰、团子、波波、呱呱、露娜、阿暴、喵喵、铁蛋）与 16 条赛道均为原创，由 `src/scene/kartGeometry.ts` 顶点色合并几何体与程序化布景实时搭建。

## 操作

| 动作 | 键鼠 | 手柄 | 触屏 |
| --- | --- | --- | --- |
| 油门 / 火箭起步 | `W` / `↑`（默认自动油门；倒计时结束前 0.7–1.38 秒按下触发火箭起步） | `A` / `RT` | 右下「油门」 |
| 刹车 | `S` / `↓` | `B` / `LT` | 右下「刹车」 |
| 转向 | `A` `D` / `←` `→` | 左摇杆 / 十字键 | 左下 ◀ ▶ |
| 漂移 / 空中特技 | 按住 `空格` / `Shift`（入弯需配合转向；松开释放涡轮；空中按下做 360° 特技） | `LB` / `X` / `RB` | 右下「漂移」 |
| 使用道具 | `E` / `F` / `Enter` / 左 Ctrl | `Y` | 右下「道具」 |
| 复位到赛道中央 | `C` | — | — |
| 暂停 / 继续 | `Esc` / `P`（暂停中 `Enter` 继续、`R` 重开本场、`Q` 返回菜单） | Start | HUD 右上暂停 |
| 静音 | `M`（或菜单 / 暂停面板按钮） | — | 同左 |
| 菜单开始 | `Enter` 或点击「开始大奖赛 / 开始竞速」 | — | 点按 |

## 玩法

- **模式**：大奖赛 = 同一奖杯内 4 条赛道依次竞速，名次积分 `15 · 12 · 10 · 8 · 6 · 4 · 2 · 1` 累计决出总冠军；单场竞速可任选 16 条赛道之一。每场 3 圈、8 位车手（玩家第 8 位发车）。
- **引擎级别**：`50cc 新手 / 100cc 标准 / 150cc 高手`，极速 27 / 32 / 37 m/s，AI 技巧与速度逐级提升，得分倍率 ×1 / ×1.25 / ×1.5。
- **车手**：8 位角色各有速度 / 加速 / 操控 / 漂移 / 重量五维星级与物理修正（重车极速高、轻车加速转向灵活、露娜漂移充能 +18% 等）。
- **漂移 mini-turbo**（`game/physics.ts`）：按住漂移并转向入弯后进入漂移，0.75 / 1.55 / 2.6 秒依次升为蓝 / 橙 / 紫火；向漂移方向打方向更紧、反打放宽；松开漂移按蓄力等级释放 0.55 / 0.95 / 1.45 秒涡轮；冲出路面会中断蓄力。
- **跳台 / 滑翔翼 / 特技**：穿过跳台自动腾空；带滑翔翼的跳台在空中展开伞翼缓降；腾空时按漂移做 360° 特技，落地成功获得 0.95 秒特技加速。
- **金币**：每枚 +1（最多 10 枚），每枚 +0.6% 极速；被击中掉落 3 枚；9 秒后重生。
- **反重力区**：进入蓝色六边形流光路段后轮毂悬浮并小幅提速，无视草地减速，与对手碰撞时双方获得「旋转加速」；撞墙反弹更柔和。
- **加速带 / 道具箱**：发光箭头带提供 1.05 秒涡轮；穿过彩色问号箱进入 0.85 秒轮盘，按当前名次加权抽取道具。
- **9 种道具**（`game/items.ts` + `game/engine.ts`）：
  - 涡轮菇 / 三连涡轮：立即加速，三连涡轮分三次使用。
  - 追踪飞弹：锁定前一名对手并追击，命中转圈。
  - 弹力飞盘：向前飞出并在两侧护栏间弹射，击中最先遇到的对手。
  - 果冻陷阱：丢在身后，踩中的对手原地打滑。
  - 无敌星：7.5 秒无敌 + 加速，无视陷阱与攻击，可撞飞对手。
  - 闪电风暴：落雷击中其余全部车手，令其转圈并触电减速 3.2 秒、掉落道具。
  - 超级喇叭：震飞附近对手并清除附近飞行道具与陷阱。
  - 陨石追击：召唤陨石砸向当前第一名，爆炸波及范围内车手。
  - 名次权重：领跑者偏向果冻 / 飞盘 / 喇叭等防守道具，后段车手更容易拿到三连涡轮、无敌星、闪电与陨石。
- **计分**（`game/session.ts`）：动作分 = 金币 ×15 + 漂移涡轮 30 / 50 / 80 + 特技 60 + 命中 40 + 加速带 5；完赛得分 = (动作分 + 名次分 1500 / 1100 / 850 / 650 / 500 / 380 / 280 / 200) × 引擎倍率。大奖赛四场累加为最终得分，宿主排行榜记录历史最高单届 / 单场得分。
- **AI 车手**（`game/ai.ts`）：按弯道曲率选择内线、超车变道、躲避果冻、主动吃加速带；高技巧 AI 会漂移蓄力、空中做特技并按局面使用道具；带有橡皮筋平衡（领先略减速、落后略加速）。
- **纪录**：`localStorage`（`fungame.kart.records.v1`）保存最高得分、大奖赛最佳、夺冠 / 场次、各赛道最快圈、各杯最佳、上次车手与引擎偏好，并通过宿主 `save` 桥同步。

## 内容

- **青柠杯**：阳光草原、饼干海岸、甜甜圈镇、风车花田
- **烈焰杯**：熔岩峡谷、沙海遗迹、极光冰原、霓虹都市
- **星环杯**：云端天梯、珊瑚隧道、齿轮车间、星港轨道
- **彩虹杯**：星环天路、极光回廊、樱花山道、彩虹之路

每条赛道由径向谐波闭合曲线 + 起伏生成（`game/spline.ts`，720 个等弧长采样帧），拥有独立主题配色、布景道具、粒子氛围、加速带、跳台、反重力区间与拱门。

## 画面与音频

- **场景**（`src/scene/`）：`TrackView` 构建路面 / 路缘 / 路肩 / 护栏 / 护坡 / 反重力覆盖层 / 加速带 / 跳台 / 龙门架；`Scenery` 按主题实例化摆放 40+ 种道具（树、蘑菇、风车、糖果、金字塔、火山、水晶、霓虹楼、浮岛、珊瑚、齿轮、行星、鸟居、彩虹拱等）与远景山丘；`Sky` 为顶点色渐变穹顶 + 太阳光晕 + 星空 / 极光；`KartModel` 以顶点色合并车身与 8 种驾驶员，带漂移滑移、特技翻转、转圈、滑翔翼、反重力悬浮、轮毂转动、漂移火花、尾焰与无敌光环；`ItemField` 渲染道具箱 / 金币 / 陷阱 / 飞弹 / 飞盘 / 陨石；`Effects` 负责主题粒子与爆发光环。
- **后处理**：HIGH 档启用 Bloom + Vignette + 4× MSAA；MID 档（触屏 / 低核数）关闭后处理并降低阴影；SOFTWARE 档（SwiftShader）最低 DPR 并关闭阴影与后处理。可用 `?quality=high|mid|software` 强制。
- **音乐**：ComfyUI ACE-Step 1.5 生成 4 首循环 BGM（菜单 + 3 首竞速曲）。
- **音效**：34 个离线合成 mp3（`gen_sfx.py` → ComfyUI `SaveAudioMP3`），外加 WebAudio 实时引擎声（随速度变调、漂移与涡轮增强）。
- **主视觉与奖杯海报**：ComfyUI Z-Image 生成（主视觉 + 4 张奖杯海报，`public/art/`）。

## 目录

```
src/
  fungame.ts               接入趣游盒子宿主（state / score / best / extra；init / pause / resume / restart / nextLevel / setMute / restore）
  App.tsx                  全局键鼠 / 手柄输入、音频解锁、Canvas 与 UI 挂载
  debug.tsx                仅 ?debug=1 安装 window.__kart（demo / advance / advanceUntil / freeze / finish / next / give / fastSim）
  asset.ts                 base 相对资源路径
  game/
    types.ts               数据模型
    data.ts                车手、引擎、奖杯、主题配色、计分与格式化
    tracks.ts              16 条赛道与特色配置
    spline.ts              闭合 Catmull-Rom 采样、帧、曲率、小地图、特色点解析
    runtime.ts             赛道运行时缓存
    items.ts               道具定义与名次加权轮盘
    physics.ts             驾驶物理（漂移、涡轮、跳台、滑翔、特技、金币、受击）
    ai.ts                  AI 走线、超车、漂移、道具决策
    engine.ts              单场比赛模拟（拾取、道具、碰撞、名次、圈数、收尾）
    session.ts             倒计时、输入采样、事件反馈、计分、大奖赛流程、宿主指令
    store.ts / records.ts  zustand UI 状态 / 本地纪录
    audio.ts / input.ts    音频管理 / 键盘·手柄·触屏输入
    feel.ts / fx.ts        震屏与屏幕闪光 / 3D 特效队列
    quality.ts             画质分档
  scene/
    Scene.tsx CameraRig.tsx Lights / 追尾与环绕相机 / 会话推进
    TrackView.tsx trackGeometry.ts canvasTextures.ts
    Scenery.tsx Sky.tsx Effects.tsx ItemField.tsx Racers.tsx
    kartGeometry.ts KartModel.tsx
  ui/
    StartMenu.tsx          主视觉菜单、模式 / 奖杯 / 赛道 / 车手 / 引擎选择、车手手册
    RaceHud.tsx Overlays.tsx TouchControls.tsx Minimap.tsx Icons.tsx
  styles/                  base / menu / hud / overlays / responsive
  test/                    tracks、physics、items、engine-items、session 共 49 项 Vitest 测试
public/
  art/                     keyart.jpg、cups/cup_{lime,flame,star,rainbow}.jpg
  audio/                   bgm_menu / bgm_race1-3.mp3 + 34 个音效 mp3
```

## 测试与构建

```bash
pnpm --filter @fungame/game-kart typecheck
pnpm --filter @fungame/game-kart test
pnpm build:game kart
```

## 资产重新生成

脚本位于 `.comfy-work/kart/`（本地开发目录，不入库）：

```bash
node gen_assets.mjs images   # Z-Image：主视觉 + 4 张奖杯海报
node gen_assets.mjs audio    # ACE-Step 1.5：4 首 BGM
python gen_sfx.py && node convert_sfx.mjs   # 34 个离线合成音效 → mp3
```
