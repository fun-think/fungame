# 荒岛英雄 · Island Hero

3D 第一人称孤岛解放射击（React 19 + R3F + Three.js + zustand），接入趣游盒子宿主协议（`bindGameBridge("island", ...)`）。

## 玩法

- 热带孤岛「翠潮岛」共 4 座黑鳍帮据点：**珊瑚湾哨站**（6 人）、**红树林伐木场**（8 人，瞭望塔狙击手）、**望海崖灯塔**（10 人，重装兵 + 狙击手）、**铁鲨堡**（6 名守卫 + 军阀 Boss「铁鲨」）。
- 一局流程：登岛 → 侦察标记（按住 `V` 望远镜）→ 潜行击倒 / 正面强攻 → 射毁警报箱或承受警报增援 → 清空守军后到旗杆按 `E` 升旗解放 → XP 升级三选一技能 → 解放三座前哨后攻入铁鲨堡击败铁鲨、升旗胜利。
- 关键系统：
  - **潜行**：蹲入高草丛可隐蔽（6m 外无法被发现），背后按 `E` 潜行击倒；枪声 / 冲刺脚步会惊动附近敌人。
  - **警报与增援**：发现玩家的守军会跑向警报箱；拉响后 7.5 秒（灯塔 6 秒）增援 4~5 人抵达；提前打爆警报箱（30 HP）则无法呼叫增援，全程未拉警报 =「寂静解放」+500 XP。
  - **火攻与爆炸**：红色油桶可引爆并连锁（8m 范围、130 伤害），燃烧瓶（`G`）点燃草坡，火势顺风在网格上蔓延并灼烧敌人。
  - **武器**：手枪、突击步枪（初始）、霰弹枪（解放珊瑚湾解锁）、狙击步枪（解放望海崖灯塔解锁）、燃烧瓶（解放红树林伐木场提升容量至 5）。
  - **成长**：XP 升级三选一（神枪手 / 铁腕 / 潜行大师 / 消音器 / 弹药专家 / 纵火狂 / 急救专家 / 鹰眼 / 防弹背心），最多可拿满 9 项。
  - **Boss**：军阀铁鲨（780 HP，机枪连射，78% / 40% 血量召唤援军，50% 进入狂怒阶段并投掷手雷）。
  - **难度**：观光客 / 老兵 / 狂人（影响敌人伤害、血量、警觉与得分倍率 1.0 / 1.25 / 1.6）；阵亡可看一次激励广告在最后解放的据点复活。
  - **时间与环境**：随解放据点推进，天色从午后渐变为黄昏（天空、海面、光照与雾气同步过渡）。

## 操作

| 动作 | 键鼠 | 手柄 | 触屏 |
| --- | --- | --- | --- |
| 移动 / 视角 | WASD / 鼠标（指针锁定） | 左 / 右摇杆 | 左摇杆 / 右侧拖动 |
| 开火 / 瞄准 | 左键 / 右键 | RT / LT | 开火 / 瞄准按钮 |
| 换弹 / 切枪 | R / 1-5 · Q · 滚轮 | X / Y | 换弹按钮 / 1-5 |
| 互动 / 击倒 / 升旗 | E | RB | 互动按钮 |
| 近战 | F | — | — |
| 燃烧瓶 | G | LB | 火瓶按钮 |
| 医疗针 | H | 十字键上 | 医疗按钮 |
| 望远镜标记 | 按住 V | R3 | — |
| 蹲下 / 冲刺 / 跳 | C·Ctrl / Shift / Space | B / L3 / A | 蹲 / 跳按钮 |
| 暂停 / 静音 | Esc·P / M | Start | 宿主按钮 |

## 结构

```
src/
  game/      纯逻辑（Vitest 可测）：types / config（数值与据点布局）/ math / terrain / ai / fire / engine / session / store / input / audio / i18n
  scene/     R3F 渲染：Sky / Ocean / Island / Foliage / Outposts / Enemies / PlayerRig / Effects / Scene / textures / env
  ui/        StartMenu / Hud / Overlays / icons
  test/      52 个单元测试：地形、数学与射线、火势网格、引擎流程（射击 / 爆头 / 潜行击倒 / 升旗 / 警报增援 / 技能 / 复活 / 胜利）、AI 感知、计分
public/
  audio/     ComfyUI ACE-Step 四首 BGM + 40 个离线合成音效（env 脚本生成并转 MP3）
  art/       keyart.jpg
  models/    敌方士兵（Human Soldier Animations 素材包烘焙：soldier_green / soldier_tan / soldier_navy / heavy / sniper / boss，含 Idle/Walk/Run/Aim/Shoot/Death 动画）
             与第一人称视图模型（fp_deagle / fp_m4a1s / fp_scorpion / fp_uzi / fp_molotov，含 Idle/Fire/Reload/Equip 动画）
```

## 开发与检查

- `pnpm dev:game island` 单独启动开发服务器；或在 `pnpm dev` 大厅中打开自动懒启动。
- `pnpm --filter @fungame/game-island typecheck`
- `pnpm --filter @fungame/game-island test`
- `pnpm build:game island`（构建到 `apps/client/public/games/island/`）
- 调试参数：`?debug=1` 暴露 `window.__island`（`start / tp / look / input / engine / store / perk`），`?low=1` 降画质，`?post=0` 关后处理，`?touch=1` 强制触屏控件。

素材来源：主视觉 / 封面（`covers/island.jpg`、`island.en.jpg`、`island.hero.jpg`）由 ComfyUI Z-Image 生成；BGM 由 ComfyUI ACE-Step 生成；音效由 `numpy/scipy` 离线合成；地形、海面、天空、植被、建筑与特效均为程序化建模与着色器；名称、地图与剧情为原创。

- **敌方角色**（`public/models/soldier_green.glb`、`soldier_tan.glb`、`soldier_navy.glb`、`heavy.glb`、`sniper.glb`、`boss.glb`）：来自 Kevin Iglesias 的免费素材包 **Human Soldier Animations 2.0 FREE**（HumanM / HumanF 士兵、Human_SoldierHelmet、Human_AssaultRifle / Human_Bazooka / Human_Rifle 与 MilitaryIdle01 / Walk01_Forward / Run01_Forward / Aim01 / Shoot01 / Death 动作）。转换时在 Blender 中将身体、头盔与武器合并为单个蒙皮网格，把动作烘焙为 6 段同名片段（Idle / Walk / Run / Aim / Shoot / Death），并用调色板贴图改色区分兵种：巡逻兵（绿 / 沙 / 藏青）、重装兵（锈橙 + 火箭筒）、狙击手（灰 + 长枪）、Boss「铁鲨」（深红）。素材包授权为 Standard Asset Store EULA：可商用、不可转售，署名可选：Kevin Iglesias（www.keviniglesias.com）。原始压缩包仅保存在本地 `artifacts/`（已忽略，不随仓库 / 构建发布），游戏只提交烘焙后的 6 个 GLB。
- **第一人称视图模型**（`public/models/fp_deagle.glb`、`fp_m4a1s.glb`、`fp_scorpion.glb`、`fp_uzi.glb`、`fp_molotov.glb`）：Z-Image-Turbo 生成第一人称视角持枪 / 持瓶概念图 → TRELLIS.2 重建 → Blender 中按相机空间构图对齐、缩放到第一人称位置，并烘焙 Idle / Fire / Reload / Equip 四段根骨骼动画。

