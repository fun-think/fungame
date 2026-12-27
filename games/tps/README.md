# DEAD ESTATE · 废弃别墅 3D 第三人称射击

R3F（React Three Fiber）+ Three.js + Rapier 物理的第三人称波次射击。
战场是一栋**月夜下的废弃独立别墅**：玩家从前院出生，穿过废弃轿车与车道、走上石阶门廊进入别墅，
在门厅、客厅、餐厅/厨房、走廊、卧室、后厅、书房与荒草丛生的后院之间与一波波敌人交火。

场景的材质贴图、3D 道具与满月照片由本地 **ComfyUI** 生成（z_image_turbo → Trellis2 → Blender 归一化），
星空底图取自 NASA SVS「Deep Star Maps 2020」8K 全天星图的银河弥散底图并按游戏穹顶重投影（去噪后只保留平滑银河），
星点由 `StarField` 以屏幕空间点精灵单独绘制（约 1500 颗，沿银河带聚集，任何分辨率下都是锐利小点），
建筑本身按真实米制用代码搭建，贴图 UV 采用世界米制密度，配合月光、室内暖光与庭院灯营造写实夜景。
围墙外是成片的写实针叶林（云杉 + 欧洲赤松）与两圈起伏的远山，别墅两层都可进入：从一层后厅的木楼梯上到二楼，二楼正中落地门可走到门廊上方的露台。
树木 / 灌木的树皮与枝叶贴图同样来自 ComfyUI，网格由 Blender 程序化生成（见下文「3D 资产」）。

玩家与四类敌人也都是**写实真人角色**：T-pose 真人概念照 → Trellis2 生成 3D 模型 → Blender 焊合减面、
绑定到按真人比例重塑的骨架（保留原骨骼朝向）→ 复用原骨骼动画——旋转轨道原样保留，位移轨道按新骨架重定向。
角色平时不做主题色染色，命中时的主题色只用于短暂的受击自发光闪光。

![封面](../../apps/client/public/covers/tps.jpg)

## 跑起来

```bash
pnpm dev                      # 本目录内启动 Vite 开发服务器
pnpm build                    # tsc --noEmit + vite build
pnpm typecheck                # 仅类型检查
```

操作：`WASD` 移动 · 鼠标瞄准 · 左键射击（移动中也能开火，上半身保持持枪瞄准）· 右键格挡 · `F` 近战 · `V` 闪避 · `C` 蹲伏 ·
`1/2` 步枪/手枪 · `Shift` 冲刺 · `Space` 跳跃 · `R` 换弹 · `Esc` 暂停 · 支持手柄与触屏虚拟摇杆。

## 场景布局（`src/game/arenaData.ts`）

- **坐标**：X 向右、+Z 朝向玩家出生点（别墅正面）；整个院落 `x, z ∈ [-24, 24]`，四周是 2.3m 旧砖围墙 + 砖柱压顶，正门是锈铁花门。
- **玩家出生点**：前院车道 `(0, 17.5)`，面向别墅正面。
- **前院**：开裂沥青车道、草坪上的废弃轿车（`wrecked_car`）、两盏庭院灯（自带暖光 + 闪烁）、旧长椅、木箱/木桶掩体。
- **别墅主体**：`x ∈ [-10, 10]`、`z ∈ [-9, 5]`，两层。
  - 底层：门厅（棋盘格地砖）、客厅（木地板、壁炉侧沙发/书柜/茶几）、餐厅厨房（餐桌、冰箱、木箱堆）、横向走廊、
    卧室（床、书柜）、后厅（通后院的后门）、书房（书桌、书柜）；所有门洞/窗洞都在墙体数据里定义。
  - 二层完整可进入（房间平面与一层一致，内墙、门洞整体上移一层层高）：前厅（正中落地门通往露台）、起居室、
    棋牌餐厅、走廊、主卧、楼梯厅（原后厅位置）、书房；窗户都是带木窗框 / 窗棂 / 碎裂玻璃的真实窗户，可看到夜空与远山；
    楼梯厅里有一部沿墙的直跑木楼梯（17 级实心木踏步 + 深色木扶手），从一层后厅通往二楼；门廊雨棚顶面就是带铁艺栏杆的露台。
  - 立面：勒脚、木窗框 + 石窗台 + 十字窗棂 + 部分碎裂的玻璃、木门套、半开的破木门与倒在门廊上的门扇、
    双坡瓦屋面 + 山墙 + 砖烟囱 + 落水管。
- **墙外环境**：2.3m 旧砖围墙之外是一整片写实针叶林（约 500 棵实例化的云杉 `spruce_a/b` 与欧洲赤松 `pine_a`，近矮远高形成林线，
  46m 以内用高精度 LOD0、更远处用 `_lod1`）与两圈起伏的远山剪影（近处林线丘陵 + 远处高山，正门方向压低形成山谷），
  配合 NASA SVS 星图重投影的银河夜空穹顶与 ComfyUI 生成的满月照片。
- **后院**：石板露台、长椅、木箱堆与木桶；另外有侧院掩体、墙外 4 棵枯树剪影（`dead_tree_a/b`）与院内 / 墙边 28 处灌木丛（`shrub_a/b`，每处 2 丛）。

## 物理、寻路与战斗

- 玩家：**ecctrl**（`ecctrl@1.0.97`，R3F + Rapier 的物理驱动角色控制器）驱动，参数在 `Player.tsx`：
  胶囊体半高 0.55 / 半径 0.35（总高 1.8m），重力 26 m/s²，`maxVelLimit` 6 m/s、`Shift` 冲刺 ×1.583 = 9.5 m/s（蹲伏 3.2 m/s、格挡 ×0.45，
  通过动态调整 `maxVelLimit` / `sprintMult` 实现），`Space` 起跳（`jumpVel` 调校为 6.8，实际跳高约 1.7m，与旧手写控制器一致）；
  角色是 Rapier 动态刚体，在隐形楼梯斜坡（`STAIR_RAMP`，约 34°，ecctrl 的斜坡射线 + 上坡附加力）与小台阶上自动攀爬；
  物理碰撞体由 `COLLIDER_BOXES` 自动生成（墙段、门廊、柱子、道具、二楼楼板 / 吊顶 / 露台楼板与栏杆等不可见碰撞体）。
- 相机：ecctrl 自带的第三人称越肩跟随相机（弹簧臂 + 相机射线防穿墙），`camTargetPos.x = -0.75` 让注视点落在角色右肩外侧，
  俯仰限制对应旧版的低头 1.0 / 抬头 0.5 rad；贴墙时弹簧臂自动拉近（`camCollisionOffset` 0.85），压缩到 0.9m 以内隐藏角色本体。
  森林、远山、敌人、子弹 / 抛射物、特效与掉落物标记了 `userData.camExcludeCollision`，相机只被建筑与道具挡住。
- 准星与输入：`Player.tsx` 每帧从 ecctrl 相机朝向推导准星 yaw / pitch（射击、近战、闪避方向、角色朝向与持枪瞄准都用它；
  角色模型抵消刚体 / 模型组旋转以始终面向准星方向）；键盘 WASD / Shift / Space 经 drei `KeyboardControls` 交给 ecctrl，
  触屏摇杆写入 ecctrl 的 `useJoystickControls`，触屏拖动视角与触屏「跳」按钮走 `rotateCamera` / 合成 `Space`；手柄移动 / 右摇杆 / A 跳跃由 ecctrl 读，
  射击 / 近战 / 闪避 / 换枪 / 换弹 / 格挡仍由 `Player.tsx` 轮询。场景与玩家在多次开局之间保持挂载（只重建 `RunSession` 敌人波次），新一局由 `resetPlayer` 复位位置与相机。
  > 注意：ecctrl 锁定在 `1.0.97` —— 2.x 移除了内置跟随相机（改为独立的 `EcctrlCameraControls`）；根 `package.json` 的 `pnpm.overrides`
  > 把 ecctrl 自带的 `@types/three` 提到 0.187.0，避免与游戏的 `@types/three@0.187` 类型冲突。
- 敌人：`resolveCircleAgainstObstacles` 防重叠 + **0.5m 网格 A\* 寻路**（`findPath`）绕墙 / 穿门洞接近玩家，
  能直线到达时走直线；远程敌人只有 `hasLineOfSight` 成立时才开火，投掷物会被墙体 / 高掩体挡住（`pointInObstacles`，门洞与窗洞可穿过）。
  敌人只在一层活动（楼梯整体计入寻路障碍）；玩家上二楼后近战敌人够不到，投掷物会被楼板挡住，可从二楼窗户 / 露台向下射击（子弹同样会被楼板挡住）。
- 26 个出生点覆盖各房间、后院、侧院与前院，刷怪时优先选离玩家最远的点；敌人会从门厅正门、后门或院子包抄过来。
- 枪械始终握在右手骨骼上（局部握持变换在瞄准姿势下测得），基础移动动画（走 / 跑 / 冲刺 / 侧移 / 后退 / 蹲 / 跳）运行时
  由 `Mannequin.tsx` 叠一层上半身持枪瞄准轨道（开火时切射击姿势、身体随准星俯仰），因此可以边走边开枪；枪口方向大部分锁定正前方。

## 渲染优化

- 所有静态墙体 / 门廊 / 柱子 / 茶几 / 楼梯踏步按「材质 + 贴图密度」用 `mergeGeometries` 合并成少量 draw call；
  窗框、窗台、玻璃、门套也各自合并；铁艺栏杆、柱帽、院门合并为单网格；远山是 2 个顶点着色的山脊网格（不受雾影响）；
  夜空穹顶是上半球贴图（桌面 8192×2048 `night_sky_hd.jpg`，纹理上限 4096 或触屏设备回退 4096×1024 `night_sky.jpg`，只含平滑的银河弥散底图）
  + `StarField` 屏幕空间锐利星点（约 1500 颗，沿银道面聚集、幂律亮度、白 / 蓝白 / 少量暖色）+ 满月 sprite。
- 自然环境（`world/natureModels.tsx`）：云杉 / 松树 GLB 按材质（树皮、叶片）拆成非索引几何体合并，树干与叶片各用一个 `InstancedMesh`
  画完 500 棵树（按模型 + LOD 分组，实例矩阵与颜色一次性写入）；灌木、枯树同样按模型实例化；叶片用 `alphaMap` + `alphaTest` 裁切
  （DoubleSide、不透明队列），预乘了朝外的「树冠法线」让整片树冠受光更统一。模型与贴图加载完成前沿用旧的程序化低模森林 / 灌木团回退。
- 贴图加载完成前使用程序化回退材质，加载完成后通过外部 store 触发重渲染切换为 PBR 写实材质。
- 夜景光照：低照度冷色环境光 + 月光主投射阴影 + 背侧冷补光；一层各房间与二层楼梯厅 / 前厅 / 起居室 / 书房都有暖色吊灯点光源（部分带闪烁），
  庭院灯也有暖光 + 闪烁；Bloom 阈值与雾色按夜景调过。

## 3D 资产：ComfyUI 制作

流水线脚本位于仓库根目录的 `.comfy-work/`（已 gitignore），产物在 `public/`：

| 步骤 | 脚本 | 产物 |
|---|---|---|
| 材质原图 | `tps_villa_tex.py`（z_image_turbo，12 套材质 + 4 张破窗夜景） | `.comfy-work/villa_raw/*.png` |
| PBR 后处理 | `tps_villa_tex_design.py`（无缝化 + 亮度派生法线/粗糙度） | `public/world/*_albedo/normal/rough.jpg`（40 张） |
| 道具概念图 | `tps_villa_concepts.py`（白底产品图 × 10） | `.comfy-work/villa_concepts/*.png` |
| 道具 3D 重建 | `tps_villa_3d.py`（Trellis2，`run3d_v3`/`to3d` 工作流） | `.comfy-work/models3d_villa/*.glb` |
| 米制归一化 | `tps_villa_models_post.py`（Blender：底部中心原点、正面 +Z、真实尺寸、JPEG 贴图压缩） | `public/models/villa/*.glb`（10 个） |
| 角色概念照 | `tps_human_concepts.py`（z_image_turbo，5 个 T-pose 真人 × 2 张） | `.comfy-work/human_concepts/*.png` |
| 角色 3D 重建 | `tps_human_3d.py`（Trellis2） | `.comfy-work/models3d_human/*.glb` |
| 角色绑定 | `tps_human_rig.py`（Blender：重塑真人比例骨架、归一化、减面、自动权重） | `public/models/humans/*.glb`（5 个） |
| 动画重定向 | `tps_human_anims.py`（旋转轨道不变，位移轨道按新骨架重算） | `public/models/anim_*.glb`（原地更新） |
| 星空穹顶 | NASA SVS「Deep Star Maps 2020」（SVS 4851）8K 全天 EXR：只用 `milkyway_2020_8k` 银河弥散底图（不用 `hiptyc_2020_8k` 密集星表——几万颗 1px 小星重采样后会变成又密又糊的噪点，且插画本身有细颗粒），Blender 解码为 npy → `tps_nightsky_hd.py`（按游戏上半球穹顶 UV 旋转重投影：银心在正门方向 26° 低空、银拱过天顶；高斯去噪 σ≈2.4px + 夜景曝光 / 冷色调色、地平线辉光） | `public/sky/night_sky_hd.jpg`（8192×2048）、`public/sky/night_sky.jpg`（4096×1024 回退） |
| 星点 | `App.tsx` `StarField` 运行时生成（非贴图）：约 1500 颗屏幕空间点精灵，沿 `GALACTIC_NORMAL` 银道面聚集，幂律亮度分布 + 紧致亮核着色器 | 运行时生成 |
| 满月 | `tps_nightsky_gen.py`（z_image_turbo：满月特写 × 2）→ `tps_nightsky_post.py`（抠圆 + 透明羽化） | `public/sky/moon.png` |
| 自然材质原图 | `tps_nature_gen.py`（z_image_turbo：3 种树皮 + 云杉 / 松针 / 灌木 / 枯枝白底枝叶图），`tps_nature_shrub_gen.py`（重生成的野生灌木小深绿叶枝叶 × 6） | `.comfy-work/nature_raw/*.png`、`nature_raw2/*.png` |
| 自然 PBR / 图集 | `tps_nature_post.py`（树皮无缝化 + 亮度派生法线 / 粗糙度；白底枝叶抠图排成 2×2 图集 → albedo JPG + alpha PNG） | `public/models/nature/tex/*`（17 张） |
| 树木 / 灌木模型 | `tps_nature_models.py`（Blender 程序化：云杉、松树含 LOD1、枯树、灌木；米制、按材质名导出不含贴图） | `public/models/nature/*.glb`（10 个） |

材质套装：`villa_plaster / villa_brick / roof_tiles / yard_ground / driveway / floor_wood / floor_tiles /
wall_interior / concrete / rust_metal / ceiling_plaster` 以及整张双开门特写 `door_wood` 和 4 张 `villa_window_*`。

道具模型（`public/models/villa/`，尺寸为归一化后 W×H×D 米）：

| 模型 | 尺寸 | 用途 |
|---|---|---|
| `sofa` | 2.00 × 0.93 × 0.97 | 客厅靠墙沙发 |
| `dining_table` | 1.70 × 0.94 × 1.14 | 餐桌 / 书桌 |
| `bookcase` | 0.90 × 2.05 × 0.43 | 客厅、卧室、书房书柜 |
| `fridge` | 0.73 × 1.80 × 0.85 | 厨房冰箱 |
| `barrel` | 0.62 × 0.92 × 0.62 | 室内外铁桶掩体 |
| `crate` | 0.72 × 0.72 × 0.72 | 木箱（可叠放） |
| `bench` | 1.65 × 0.98 × 0.78 | 前院 / 后院旧长椅 |
| `garden_lamp` | 0.47 × 3.60 × 0.47 | 庭院路灯（带暖光） |
| `bed` | 2.00 × 0.94 × 1.21 | 卧室双人床 |
| `wrecked_car` | 1.70 × 1.45 × 4.00 | 前院废弃轿车 |

角色模型（`public/models/humans/`，同一副写实人体骨架，游戏内通过整体缩放区分体型）：

| 模型 | 使用方 | 外观 |
|---|---|---|
| `player` | 玩家（medium 骨架） | 深蓝战术夹克、灰色 T 恤、黑色工装裤的短发男子 |
| `gunner` | 枪手（medium） | 橄榄绿军装夹克、深灰工装裤的硬汉 |
| `archer` | 弓手（medium） | 棕色皮夹克、暗红围巾、黑色紧身裤的束发女子 |
| `mage` | 法师（medium） | 灰白长发长须、黑色长袍的瘦削老者 |
| `brute` | 重装暴徒 grunt（large 骨架） | 光头肌肉壮汉，白色背心 + 皮马甲 |

自然环境模型（`public/models/nature/`，材质名与贴图绑定规则见 `world/natureModels.tsx`）：

| 模型 | 尺寸（W×D×H 米） | 三角面 | 用途 |
|---|---|---|---|
| `spruce_a` / `spruce_b` | ~8 × 8 × 17–18 | 14.1k / 15.6k | 围墙外森林主树种（云杉：垂枝 + 针叶枝卡片） |
| `spruce_a_lod1` / `spruce_b_lod1` | 同上 | 2.5k / 2.7k | 46m 以外的远景替换（更大更少的针叶卡片） |
| `pine_a` | ~14 × 16 × 20 | 12.9k | 欧洲赤松：光裸红褐树干 + 上半部层叠针叶簇 |
| `pine_a_lod1` | 同上 | 2.1k | 远景松树 |
| `dead_tree_a` / `dead_tree_b` | 4.8 × 3.2 × 10.4 / 3.7 × 3.3 × 9.4 | 2.3k / 2.7k | 墙外枯树剪影（分叉主干 + 四级枝杈） |
| `shrub_a` / `shrub_b` | ~1.85 × 1.85 × 1.19 | 392 | 院内 / 墙边灌木丛（两层叶枝卡片 + 深色内核 + 枯枝） |

材质按名字绑定贴图：`bark_{spruce,pine,dead}` → `tex/bark_*_albedo/normal/rough.jpg`；`foliage_{spruce,pine,shrub,dry}` →
`tex/foliage_*_albedo.jpg` + `foliage_*_alpha.png`（2×2 枝叶图集，`alphaTest` 裁切、双面）；`shrub_core` 为纯色深绿。

## 目录

```
src/
  App.tsx                # Canvas、夜空穹顶、r3f-mcp 调试桥接（?mcp=1 按需加载）
  game/
    arenaData.ts         # 纯 TS：墙体/道具布局、碰撞体、A* 寻路、视线、出生点
    Arena.tsx            # 别墅渲染（合并几何、门窗、屋顶、灯光、道具实例）
    GameWorld.tsx        # 场景组装 + 月光/环境光 + 每局敌人会话（RunSession）
    Player.tsx           # 角色控制（ecctrl 胶囊体 + 越肩弹簧臂相机）、射击/近战/闪避/蹲伏/格挡
    Mannequin.tsx        # 写实角色模型加载（player/gunner/archer/mage/brute）与动画状态机
    Enemies.tsx          # 敌人 AI、寻路移动、波次刷怪、投射物
    combat.ts / effects.ts / pickups.ts / bullets.ts
    world/geometry.ts    # 世界米制 UV 几何工具
    world/villaTextures.ts # 场景 PBR 贴图加载与材质
    world/villaModels.tsx  # 别墅道具 GLB 异步加载 + 占位回退
    world/natureModels.tsx # 自然环境贴图 / 模型加载（按材质拆几何体）与实例化渲染组件
  ui/HUD.tsx             # HUD、菜单、暂停/结算界面
  store/gameStore.ts     # zustand 对局状态
public/
  sky/night_sky_hd.jpg   # NASA SVS 8K 星图重投影的银河夜空穹顶（8192×2048，桌面）
  sky/night_sky.jpg      # 同一星空的 4096×1024 回退版（移动端 / 纹理上限 4096）
  sky/moon.png           # Comfy 生成的满月照片（圆形透明贴图）
  world/*.jpg            # Comfy 生成的材质 / 夜景窗贴图
  models/villa/*.glb     # Comfy + Blender 生成的别墅道具
  models/humans/*.glb    # Comfy + Blender 生成的写实人类角色（5 个，含骨架与蒙皮）
  models/anim_*.glb      # 骨骼动画片段（已按写实人类骨架重定向位移轨道）
  models/nature/*.glb    # Blender 程序化生成的云杉 / 松树（含 LOD1）/ 枯树 / 灌木
  models/nature/tex/     # Comfy 生成的树皮 PBR 与枝叶图集（albedo / normal / rough / alpha）
```

## 调试

地址栏加 `?debug=1` 会在 `window.__tps` 暴露：
- `teleport(x, z, yaw?, pitch?, y?)`：传送玩家并设置视角（`yaw=0` 面向别墅正面，`π` 面向后院；`y` 为胶囊中心离地高度，默认 0.99）；
- `restart()`：重新开始一局（与结算界面重开一致，玩家与 ecctrl 控制器不重建，只复位位置与相机）；
- `info()`：当前坐标、按键、落地状态、速度 / 速度向量、准星 yaw / pitch、相机位置与离胸口距离、阶段。

地址栏加 `?mcp=1` 会按需加载 `r3f-mcp` 的 `MCPProvider`（仅此时开启 `preserveDrawingBuffer`）并连接 `ws://localhost:3333`，
让 AI 工具通过 MCP 读写运行中的 R3F 场景（场景图、变换 / 材质 / 可见性、截图、空间查询、性能分析等 24 个工具）。
仓库根目录的 `.mcp.json` 已配置 `r3f-mcp-server`（根 devDependency，启动时同时提供 stdio MCP 与 WebSocket 桥）；
在 Claude Code 中信任该 MCP 服务器后打开 `http://localhost:5320/__dev/tps/?mcp=1&debug=1` 即可。
