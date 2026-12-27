# 第三方素材与授权说明

本仓库中的游戏代码均为原创。以下列出各游戏使用的外部素材及其来源 / 授权；未列出的模型、
贴图、音效、字体与文案均由本仓库内代码或脚本现场生成（程序化模型、Blender / Pillow 脚本、
WebAudio 合成等）。

| 游戏 | 素材 | 来源 | 授权 |
| --- | --- | --- | --- |
| zombie（植物守卫战） | 房屋 / 栅栏 / 树 / 岩石 / 草丛 / 气球 / 盆栽植物（`public/houses`、`public/plants`、`public/*.glb`） | Tiny Treats 系列素材包（Godot Asset Library：Homely House set 等） | CC0 |
| zombie（植物守卫战） | 9 种僵尸（带骨骼与 walk / attack / death 动画）、6 种炮塔、子弹、太阳、割草机、路障、水桶（`public/models/zombies`、`turrets`、`bullets`、`props`） | 本地 ComfyUI 生成概念图与三维网格，本仓库 Blender 脚本绑定骨骼、生成关键帧动画并压缩贴图 | 原创 |
| flappy（WINGDASH · 扑翼飞行） | 背景贴图 `public/bg` | OpenGameArt（见 `public/bg/LICENSE.txt`） | CC0 |
| slide / snooker / zombie | 天空 HDRI、木纹贴图、部分环境贴图 | Poly Haven | CC0 |
| racing（霓虹环道） | 天空 HDRI `public/hdri/noon.hdr` | 公开 HDRI 资源（仓库内未记录具体出处，待核实；如无法确认可替换为 Poly Haven CC0 HDRI） | 待确认 |
| horror（暗夜逃生） | 贴图与道具模型（`public/textures`、`public/models`，除僵尸角色外） | Poly Haven（见 `scripts/fetch-assets.mjs`） | CC0 |
| horror（暗夜逃生） | 音效（`public/audio`） | Mixkit Free Sound Effects | Mixkit License（可用于商业项目，禁止将素材本身单独再分发） |
| horror（暗夜逃生） | 僵尸角色网格与动画 `public/models/zombie/zombie.glb`（骨骼 + Idle / Walk / Run 动画） | 本地 ComfyUI 生成三维网格，本仓库 Blender 脚本绑定骨骼与关键帧动画 | 原创 |
| topdown（NEON HORDE 霓虹割草） | 主角、4 种敌人、Boss 与水晶模型 `public/models/*.glb`（hero / crawler / swarmer / brute / warden / boss / gem / shard），6 个角色带骨骼与关键帧动画（idle / run / walk / fly / move / dash / hurt / attack / cast / roar） | 本地 ComfyUI 生成：z_image_turbo 概念图 → BiRefNet 去背 → Pixal3D 图生 3D → Remesh / Unwrap / 烘焙贴图与 AO·法线 → Decimate；Blender 脚本绑定骨骼并烘焙关键帧动画（保留原贴图） | 原创 |
| platformer（云端遗迹） | 平台与场景模型 | Quaternius Ultimate Platformer Pack（见 `public/License.txt`） | CC0 |
| tps（DEAD ESTATE · 废弃别墅） | 场景表面贴图与破窗夜景（`public/world`）、别墅道具模型（`public/models/villa`）、写实角色模型（`public/models/humans`）、满月（`public/sky/moon.png`）、树木 / 灌木模型（`public/models/nature/*.glb`）与树皮 / 枝叶贴图（`public/models/nature/tex`） | 本地 ComfyUI 生成：z_image_turbo 概念图 / 材质原图 → Trellis2 图生 3D，Blender 脚本归一化、将角色绑定到重塑的真人比例骨架并重定向动画位移轨道；可平铺材质无缝化并派生法线 / 粗糙度贴图，白底枝叶抠图排成 alpha 图集；云杉 / 松树 / 枯树 / 灌木网格由 Blender 程序化生成 | 原创 |
| tps（DEAD ESTATE · 废弃别墅） | 星空穹顶贴图 `public/sky/night_sky_hd.jpg`、`public/sky/night_sky.jpg` | NASA Scientific Visualization Studio「Deep Star Maps 2020」（SVS 4851，可视化：Ernie Wright / USRA；milkyway_2020 8K 银河底图），本仓库脚本按游戏穹顶旋转重投影、去噪并做夜景调色；星点为游戏内程序化点精灵 | 公有领域（NASA 媒体使用准则） |
| tps（DEAD ESTATE · 废弃别墅） | 角色骨骼动画片段 `public/models/anim_*.glb` | Quaternius Universal Animation Library 2（旋转轨道沿用原动画，位移轨道按新骨架重定向） | CC0 |
| poker | 牌面、牌桌与全部图标 | 本仓库脚本（Blender + Pillow）生成 | 原创 |
| bird（弹弓小鸟 3D） | 小鸟（骨骼 + flap 扇翅动画）、野猪（骨骼 + idle 动画）、弹弓 `public/models/bird.glb`、`pig.glb`、`slingshot.glb` | 本地 ComfyUI 生成三维网格，本仓库 Blender 脚本绑定骨骼与关键帧动画 | 原创 |
| fps（LAST SHIFT 最后一班） | 枪械 / 子弹（pistol / rifle / shotgun / slug / fireball）、敌人与 Boss 模型（`public/models`），场景道具模型（吊灯 / 水泥路障 / 叉车），场景表面贴图（`public/world`），特效贴图（`public/vfx`），音效采样（`public/audio`） | 本地 ComfyUI 生成：z_image_turbo 概念图 → Trellis2 / Pixal3D 图生 3D + 贴图烘焙，Blender 脚本归一化、合成涂装与骨骼动画；z_image_turbo 生成可平铺材质与特性贴图原图，Pillow / numpy / scipy 脚本周期化无缝化并派生法线 / 粗糙度贴图；z_image_turbo 生成 VFX 贴图并经 Pillow 脚本抠底裁切；LTX-2.5 生成音频原始素材，numpy / scipy 脚本设计混音并导出 MP3 | 原创 |
| football / cube / cube3d / 3dball / fruit / jumper / match3 / runner / snake / tetris | 模型、贴图、音效 | 本仓库代码程序化生成或自制 | 原创 |

> 说明：`bird`（弹弓小鸟 3D）的鸟、野猪、弹弓与积木模型、`fruit` / `tetris` / `cube` / `flappy`
> 的玩法与美术均为原创实现，仅借鉴了通用玩法类型（弹弓物理、切水果、方块堆叠、一键扑翼、魔方速拧），
> 未使用任何第三方商标、角色形象或受版权保护的素材。
