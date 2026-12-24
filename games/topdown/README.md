# NEON HORDE · 霓虹割草

一款俯视角 3D 割草肉鸽（Top-Down Horde Roguelike）：在霓虹废土上撑过 5 分钟，
自动开火、拾取数据碎片、升级武器与模块，撕开一波比一波更密的机械兽潮。

- **引擎/框架**：React 19 + React Three Fiber 9 + three.js r187 + zustand
- **角色与怪物**：从网上下载的 **骨骼动画模型**（CC0 / MIT），全部带多套动作
- **八向移动动画**：角色 8 个方向的跑动 clip + 全身 45° 分档朝向
- **玩法**：WASD 移动 + 自动攻击，4 种武器 + 9 种被动，5 级上限，Boss 定时刷新，5 分钟通关

![title](docs/screenshots/title.png)
![gameplay](docs/screenshots/gameplay.png)
![horde](docs/screenshots/horde.png)

---

## 快速开始

```bash
npm install       # 依赖已随仓库安装
npm run dev       # http://127.0.0.1:5173
npm run build     # tsc --noEmit && vite build
npm test          # 无头模拟 + 升级池逻辑测试
```

> 需要 WebGL2 的现代浏览器；推荐桌面端（触屏设备会显示虚拟摇杆）。
> 动画调试台：**http://127.0.0.1:5173/?lab**（见下文「八向动画」）。

## 操作

| 输入 | 行为 |
| --- | --- |
| `W A S D` / 方向键 | 移动（武器自动瞄准最近的敌人） |
| `Space` / `Shift` | 冲刺（0.2s 无敌帧，冷却 2.2s） |
| `1` / `2` / `3` | 升级时选择卡牌（也可直接点击） |
| `Esc` | 暂停 / 继续 |
| `Enter` | 标题页 / 结算页开始新一局 |

## 玩法系统

**目标**：存活 5:00。`1:40` 与 `3:20` 各刷新一只 Boss「吞噬者」，它有前摇砸地 + 冲击波。

**武器**（每种 5 级，最多同时持有 4 件）

| 武器 | 机制 |
| --- | --- |
| 轨道刃 | 环绕身体旋转的能量刃，接触持续切割 |
| 脉冲弩 | 自动锁定最近敌人，穿透能量弹 |
| 冲击新星 | 周期性对周围造成高伤 + 击退 |
| 电弧链 | 闪电在敌人间跳跃，最多 8 跳 |

**被动**：过载核心（伤害）、超频回路（攻速）、磁悬浮靴（移速）、装甲板（生命）、
引力场（拾取范围）、偏导护盾（减伤）、数据汲取（经验）、致命校准（暴击）、纳米修复（回复）。

**敌人**：骷髅兵（快、脆）、蝙蝠（飞行、极快）、史莱姆（厚血坦克）、守望者（紫色精英）、
吞噬者（巨龙 Boss）。血量随 `timeScale = 1 + t/100 + (t/100)²·0.4` 成长，精英有 3.2× 血量与 4× 经验。

**经验**：敌人死亡掉落数据碎片，进入拾取半径后自动吸附；另有绿色「修复十字」掉落回血。
升级时暂停并生成 3 张不重复卡牌（满级物品不会出现在池中）。

## 八向动画（重点）

角色来自 RPG 动画包，自带 **8 个方向的跑步 / 侧移 clip**：
`Run-Forward / ForwardRight / Right / BackwardRight / Backward / BackwardLeft / Left / ForwardLeft`。
游戏里的规则是：

1. **身体朝向**：始终朝向瞄准目标（最近敌人），并量化到 **8 个 45° 扇区**；
2. **腿部动作**：按「实际移动方向相对身体的方位」从 8 个 clip 里选对应 gait——
   正对目标移动播 `RunForward`，侧移播 `RunRight/Left`，后撤播 `RunBackward`，斜向同理；
3. 8 个方向之间用 0.14s 交叉淡入淡出，转身时身体按扇区平滑插值。

这样角色在俯视角下既能看见正面、背面和侧面，又能读出「前冲 / 侧移 / 后撤」的差异。
怪物（骷髅/蝙蝠/史莱姆/巨龙）是单套 gait 的模型，统一按 8 扇区朝向 + 跑动循环；
超出视野 30m 的个体暂停动画更新（mixer 冻结）以节省 CPU。

`?lab` 动画调试台可以逐个模型查看全部 clip，并切换到「8 方向」模式：
8 个角色并排、身体朝相机，分别播放 8 个 gait，地面箭头标出对应方向。

![8 directions](docs/screenshots/anim-lab-8dir.png)
![skeleton](docs/screenshots/anim-lab-skeleton.png)

## 架构

```
src/
  game/                 纯逻辑，无 DOM / three 依赖，可在 node 里跑
    config.ts           平衡数据：敌人、武器、被动、成长曲线
    world.ts            世界模拟（实体池、空间哈希、刷怪导演、战斗、经验）
    upgrades.ts         升级池与权重抽样
    store.ts            zustand：phase / HUD 快照 / 最高分
    instance.ts         当前 World 单例（resetWorld 后 ESM live binding 自动生效）
    input.ts / audio.ts / rng.ts
  scene/
    animated.ts         GLB 骨骼动画：SkeletonUtils 克隆、Unit、8 扇区工具
    actors.ts           角色/怪物定义、材质与缩放、实例池（ActorPool）
    GameCanvas.tsx      Canvas + 光照 + 程序化 IBL + 敌人 actor 映射
    EnemyField.tsx      每种敌人的实例池 + 伪接触阴影 + 动画裁剪
    PlayerView.tsx      主角朝向 / gait 选择 / 8 向指示标记
    Arena.tsx           自定义着色器地面（网格/同心环/边缘光）+ 场景碎晶
    Bloom.tsx           EffectComposer + UnrealBloomPass + OutputPass
    CameraRig.tsx       跟随 + 抖动
    assets.ts           gem / shard 静态模型（保留的 Blender 程序化件）
  lab/Lab.tsx           动画调试台（?lab）
  ui/                   HUD、升级卡、标题/结算/暂停、触屏摇杆
```

关键取舍：

- **模拟与渲染解耦**：`World.step(dt)` 只改普通对象；渲染层每帧读取并驱动
  `SkinnedMesh + AnimationMixer`，不触发 React 重渲染。HUD 只以 ~12Hz 同步快照。
- **实例池**：每种敌人一个 `ActorPool`，按 entity id 复用骨骼克隆，死亡回收；
  单位不重建、动画相位连续。
- **动画裁剪**：离玩家 >30m 的敌人不更新 mixer；实测 188 个骨骼动画敌人同屏仍 ~60fps。
- **确定性**：`Rng`（mulberry32）驱动刷怪/掉落/升级，测试可复现。
- **无阴影贴图**：地面用假接触阴影（InstancedMesh 平面），省一大笔开销。

## 素材来源与授权

| 用途 | 素材 | 来源 | 许可 |
| --- | --- | --- | --- |
| 主角 + 64 套动作（含 8 向跑动/侧移） | RPG Character / RPG Animations GLB FREE | [Explosive LLC · Godot Asset Store](https://store.godotengine.org/asset/explosive-llc/rpg-character-animations-pack-free/) | MIT |
| 骷髅 / 史莱姆 / 蝙蝠 / 巨龙 | LowPoly Animated Monsters | [Quaternius](https://quaternius.com/packs/animatedmonster.html)（镜像：[hydecogames](https://hydecogames.com/art/packs/quaternius-animated-monsters/)） | CC0 |
| 经验碎片 / 场景碎晶 | 程序化生成（bpy/bmesh） | `tools/blender/build_models.py` | 自有 |

转换流程：

- `Unarmed.glb` 直接取自动画包（角色 + 64 clip + 32×32 调色板贴图 `hero.png`）。
- 怪物是 FBX，用 `tools/blender/fbx_to_glb.py` 在 Blender 5.2 无头模式里
  把每个 action 推成 NLA track 再导出 GLB（否则双骨架模型只会导出 1 个动作）。
- 所有模型在 `src/scene/actors.ts` 里按目标身高归一化（`targetHeight / bbox.height`），
  并修正了 FBX 导出常见的 `baseColorFactor.a = 0`（材质全透明）问题。

重新导出怪物：

```bash
blender_run(action="submit", kind="headless", script_file="tools/blender/fbx_to_glb.py")
```

> `public/models/*.glb`（hero/crawler/brute/warden/boss…）是最初用 Blender 脚本
> 程序化生成的那套静态模型，现已不被加载，保留作参考与备用。

## 测试

```bash
npm test
```

- `src/test/sim.test.ts` 用「风筝机器人」跑完整 5 分钟模拟：断言无异常、实体数量有界、
  边界不越界、升级必定给出 3 张不重复卡牌、满级物品不再出现。
- 数值平衡靠这条模拟快速回归（300s 内跑完，耗时 ~4s）。

## 已知限制

- 没有存档/局外成长，最高分仅存 `localStorage`。
- 敌方 AI 为直接追击 + 空间哈希分离，没有寻路（开阔圆形场地不需要）。
- 怪物是单套跑动动画 + 8 扇区朝向；只有主角拥有完整的 8 向 gait 集。
- 触屏摇杆是简化版，主要面向桌面。
- 浏览器控制台暴露了 `window.__horde`（`{ store, world }`）用于调试与 e2e，生产包里也在。
