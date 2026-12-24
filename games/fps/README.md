# LAST SHIFT / 最后一班

一个使用 Three.js、React Three Fiber、Rapier 与 ecctrl 构建的桌面浏览器第一人称射击小游戏。

玩家在工业仓库中抵御 10 波失控机械，使用手枪、步枪与霰弹枪，利用掩体与跳跃对抗三类敌人，并在第 5、10 波迎战 Boss。支持键鼠与标准 XInput/DualShock 手柄。全部场景、模型、特效与音效均由代码生成，不依赖外部美术或音频文件。

## 快速开始

要求 Node.js 20+。

```bash
npm install
npm run dev
```

打开终端输出的本地地址，点击「进入仓库」。浏览器会请求鼠标锁定。

生产构建：

```bash
npm run build
npm run preview
```

## 操作

| 输入 | 行为 |
| --- | --- |
| 鼠标 | 视角 |
| W / A / S / D | 移动 |
| Shift | 冲刺 |
| Space | 跳跃 |
| 鼠标左键 | 射击 |
| 鼠标右键按住 | 瞄准 |
| R | 换弹 |
| 1 / 2 / 3 或滚轮 | 手枪 / 步枪 / 霰弹枪 |
| F | 波次间提前开始 |
| Esc | 释放鼠标并暂停 |

### 手柄（标准 XInput / DualShock 布局）

| 输入 | 行为 |
| --- | --- |
| 左摇杆 | 移动 |
| 右摇杆 | 视角 |
| RT | 射击 |
| LT | 瞄准 |
| A / Cross | 跳跃 |
| X / Square | 换弹 |
| Y / Triangle 或方向键左右 | 切换武器 |
| LB / L1 或 L3 | 冲刺 |
| Start / Options | 暂停、继续；结算界面重新开始 |

浏览器要求首次进入游戏通过一次鼠标点击获取 Pointer Lock 和初始化音频。进入游戏后可以完全使用手柄；手柄按 Start 继续时无需重新锁定鼠标，此时视角仅由右摇杆控制。菜单按钮仍使用鼠标操作。

手柄灵敏度与反 Y 轴沿用设置中的鼠标灵敏度。刚连接手柄后，浏览器可能需要先按一下手柄按钮，`getGamepads()` 才会返回设备。

## 游戏内容

- 三把定位不同的武器，包含弹匣、备弹、换弹、切枪、后坐力、散布与爆头。
- 三种敌人：近战拾荒者、高速突袭者、带激光预警的远程枪手。
- 10 波敌人，第 5 波「重装工头」，第 10 波「熔炉守卫」。
- 波次间补给、生命恢复、弹药补给与 Boss 血条。
- 玩家由 ecctrl 的 Rapier 胶囊角色控制器驱动，撞上敌人或动态货箱会产生基于物理撞击速度的镜头反馈；子弹使用 Rapier 命中扫描。
- 合成武器音效、敌人技能预警、空间化敌人声音与工业环境层。
- 暂停、设置、胜负结算、历史最高分与设置持久化。

所有视觉素材由基础几何体与 CanvasTexture 程序化生成；所有音效由 WebAudio 合成。

## 技术栈与复用

- **Three.js + React Three Fiber + @react-three/rapier**：渲染、物理、射线命中与动态道具。
- **ecctrl**（npm 包名，作用等同于 `@react-three/ecctrl`）：玩家的 Rapier 胶囊角色控制器，负责加速度、冲刺、跳跃、浮空贴地、斜坡和与敌人/道具的物理碰撞。敌人与 Boss 继续使用自定义 Rapier 运动学控制器，以保留既有的寻路与攻击节奏。
- **@react-three/drei**：
  - `PointerLockControls` 负责第一人称鼠标视角与 Pointer Lock 的鼠标事件。它驱动一台不参与渲染的“视角感应相机”，游戏相机再把后坐力、镜头晃动和步伐晃动叠加到该朝向上，避免这些瞬时偏移被 Pointer Lock 累积进基础视角。
  - `Sparkles` 替换自写浮尘粒子。
  - `RoundedBox` 用于动态货箱几何。
  - `AdaptiveDpr` + `PerformanceMonitor` 根据帧率自动降低渲染分辨率。
- **玩家碰撞反馈**：Rapier 胶囊体与敌人/动态货箱的碰撞事件根据相对撞击速度触发镜头震动；射击仍使用 Rapier 射线，动态道具受击会获得冲量。
- **@react-three/postprocessing**：`EffectComposer`、`Bloom`、`Vignette`、`SMAA` 与 `ToneMapping`，替代自写屏幕级发光/暗角/抗锯齿逻辑。
- **@react-three/uikit**：评估后未接入。它面向 Canvas 内的 3D 空间 UI（Yoga 布局、3D 交互），当前 HUD 与菜单是专为 Pointer Lock FPS 构建的 DOM 覆盖层；强行迁移会牺牲可读性、可访问性和输入处理，并引入不必要的依赖。
- **Zustand + WebAudio**：游戏状态与程序化音效。

## 项目结构

```text
src/
  App.tsx                 应用外壳、Pointer Lock、阶段切换
  game/
    GameScene.tsx         R3F 场景与物理世界
    input.ts              键鼠按键、Pointer Lock 状态与虚拟手柄输入合并
    GamepadDriver.tsx     标准手柄轮询与按键映射
    audio.ts              程序化音频引擎
    store.ts              Zustand 游戏状态
    debug.ts              仅开发环境暴露的调试 API
    config/               武器、敌人、波次与玩法参数
    player/               ecctrl 角色、Drei 第一人称视角、相机反馈
    weapons/              武器状态机、视图模型、射线命中
    enemies/              敌人 AI、骨骼式程序化动画、管理器
    bosses/               工头与熔炉守卫
    waves/                波次推进与补给
    world/                仓库竞技场、程序化贴图与物理道具
    effects/              曳光、火花、弹孔、死亡粒子
  ui/                     HUD、菜单、设置、开发者面板
```

## 测试

```bash
npm run typecheck
npm test
npm run build
```

纯逻辑测试覆盖游戏时钟、武器状态机、寻路、存档、配置完整性、视角计算、伤害方向以及键鼠/手柄输入合并（含手柄虚拟视角增量）。

## 开发调试

开发构建按反引号（`` ` ``）打开调试面板：

- 跳转任意波次
- 清空当前波次
- 无敌模式
- 显示 Rapier 碰撞体
- 显示敌人寻路路径
- FPS

调试控制也会挂到 `window.__LS`，便于浏览器自动化测试。调试 UI 不会在正常游戏中出现。

## 备注

- 仅支持桌面浏览器，支持键鼠与标准 XInput/DualShock 手柄。
- 当前开发服务器控制台可能出现来自依赖库的弃用提示（Three.js `Clock` 与 Rapier 初始化），不影响游戏运行。
- 生产包较大，主要来自内联的 Rapier WASM 与 Three.js。
