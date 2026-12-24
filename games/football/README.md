# NEON LEAGUE

一款俯视角 3D 五人制足球游戏，使用 **React Three Fiber + Three.js + Zustand** 构建，球员与足球模型由 **Blender 5.2** 程序化建模并导出 GLB。

![NEON LEAGUE 主菜单](docs/screenshots/menu.png)

## 快速开始

```bash
npm install
npm run dev        # 打开终端里输出的本地地址
npm run build      # tsc 类型检查 + 生产构建
npm test           # 物理 / 规则 / 平衡性测试
```

> 建议使用桌面浏览器 + 键盘。项目没有依赖任何外部 CDN 资源，离线可玩。

## 操作

| 按键 | 功能 |
| --- | --- |
| `WASD` / 方向键 | 移动 |
| `SPACE` | 按住蓄力，松开射门；无球时是抢断 |
| `E` / `J` | 传球给位置最好的队友 |
| `SHIFT` | 冲刺（消耗体力） |
| `ESC` / `P` | 暂停 |
| `M` | 静音 |
| `ENTER` | 菜单 / 结算界面直接开球 |

持球时自动控制持球队员；无球时自动切换到离球最近的队友。蓄力时会显示方向、长度和力度颜色（青 → 金 → 红），可用方向键把射门角度压向近角或远角。

## 玩法与系统

- **5 v 5 五人制**：AZURE FC vs CRIMSON FC，2 分钟一场，四周玻璃围挡，没有界外球。
- **真实球感**：地面摩擦、空气阻力、弹跳、门柱反弹、球网减速、球员身体挡球。
- **射门**：0–100% 蓄力，自动瞄准球门 + 方向键修正，力量条与地面瞄准线实时反馈。
- **传球**：按前插空间、距离和防守压力给队友打分，自动选择最佳出球点。
- **防守**：接触抢断 + 主动抢断，持球人高速带球时会获得“护球”减益；GK 会预判射门并飞身扑救。
- **AI**：阵型保持、前插、压迫、二点包夹、持球决策、门将出击与手抛球；三档难度改变反应、速度、射术与门将水平。
- **比赛流程**：开球倒计时、进球庆祝、自动重新开球、全场结束结算；支持暂停、重开、返回菜单。
- **表现层**：夜色球场、动态广告板、玻璃围挡、球门网、观众席、泛光灯、无人机、进球彩带 / 冲击波 / 摄像机震动。
- **HUD**：比分 / 计时 / 控球率、球员卡与体力、射门力度、雷达小地图、操作提示。
- **声音**：完全由 WebAudio 实时合成（踢球、传球、扑救、门柱、进球欢呼、终场哨），没有音频文件。

![比赛画面](docs/screenshots/gameplay.png)

![进球瞬间](docs/screenshots/goal.png)

## 技术实现

### 1. 渲染与模拟分离

比赛逻辑在 `src/game/world.ts` 的 `MatchWorld` 里以纯数据方式运行，不依赖 React state：

- `useFrame` 每帧推进一次带 `dt` 上限的模拟；
- 球员、球、计时、比分、事件队列等都是可变对象；
- HUD 只以约 12 Hz 的频率接收一次快照，避免每帧触发 React 重渲染；
- 摄像机、球员的程序化四肢摆动、球滚动、粒子特效都直接读取模拟对象，不经过状态层。

### 2. 俯视摄像机

- 默认机位在球场正上方偏后，完整展示 30 × 20 m 场地；
- 轻微跟随球的位置，但做了窄幅 clamp，保证球门和边线始终在画面内；
- 竖屏 / 窄窗口自动拉高机位；
- 进球时叠加随机抖动，菜单时切换为缓慢环绕机位。

### 3. Blender 资产

`blender/build_assets.py` 是一个可重复执行的 Blender 5.2 无头脚本：

```bash
# 通过 DSH 的 Blender 作业运行，或本机：
blender -b --python blender/build_assets.py
```

产物：

- `public/models/player.glb`：约 3.7k 三角面的低模球员，节点拆分为 `Head` / `Torso` / `ArmL` / `ArmR` / `LegL` / `LegR` / `Boot*` / `Glove*`，方便在前端做程序化跑动、踢球和门将扑救；
- `public/models/ball.glb`：数学构造的**截角二十面体**（12 个黑色五边形 + 20 个白色六边形），半径 0.115 m；
- `blender/out/assets.json`：网格统计、节点清单与文件 MD5；
- `blender/out/player_preview.png` / `ball_preview.png`：Cycles 预览图。

球员模型按材质名（`Kit` / `Shorts` / `Socks` / `Skin` / `Hair` / `Boots` / `Gloves`）在前端替换颜色，因此同一份 GLB 同时服务主队、客队和守门员。

![球员模型](docs/screenshots/player-model.png)

### 4. 关键文件

```
src/
  App.tsx                 页面外壳与各阶段 UI
  components/
    GameCanvas.tsx        R3F Canvas
    Scene.tsx             场景装配
    Pitch.tsx             草皮 / 标线 / 围挡
    Goals.tsx             球门框 + 球网 + 进球波动
    Players.tsx           GLB 克隆、材质换色、程序化动作
    Ball.tsx              滚动、拖尾、光晕、影子
    Surroundings.tsx      看台、广告板、泛光灯、城市天际线
    AimIndicator.tsx      蓄力方向线
    Effects.tsx           粒子池、彩带、冲击波
    CameraRig.tsx         转播机位
    HUD.tsx / Menu.tsx / Overlays.tsx
  game/
    world.ts              比赛模拟、AI、物理、规则
    config.ts             球场 / 球队 / 物理 / 摄像机参数
    input.ts              键盘输入
    audio.ts              WebAudio 合成音效
    store.ts              UI 快照（Zustand）
    textures.ts           Canvas 程序化草皮与广告贴图
  test/                   物理、规则与平衡性测试
```

## 验证

- `npx tsc --noEmit`：通过
- `npm test`：8 个测试通过（数学工具、开球球权、地面摩擦、进球判定、高球不计分、计时结束、完整比赛平衡性）
- `npm run build`：通过（Vite 8）
- 浏览器端：菜单 → 开球 → 移动 / 冲刺 / 蓄力射门 / 传球 / 暂停 → 进球 → 结算，全流程无运行时错误
- Blender：模型预览与 `assets.json` 统计见 `blender/out/`

## 说明与限制

- 单机游戏，无联机与存档；没有犯规 / 越位 / 界外球，采用围挡反弹的街机规则。
- AI 以“可玩的街机对抗”为目标，不是完整足球战术模拟；`src/test/balance.test.ts` 用来防止难度失控。
- 项目面向桌面键盘操作；移动端可显示界面，但没有触屏摇杆。
- 球员模型是风格化低模，材质换色共享，因此同队球员只通过肤色 / 发色和号码区分。

## 素材

- 场景、贴图、UI、音效全部由代码生成。
- 球员与足球由本项目的 Blender 脚本生成，无第三方模型或字体依赖。
- 预览截图由 Playwright 在 1440 × 900 下拍摄。
