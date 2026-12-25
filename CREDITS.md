# 第三方素材与授权说明

本仓库中的游戏代码均为原创。以下列出各游戏使用的外部素材及其来源 / 授权；未列出的模型、
贴图、音效、字体与文案均由本仓库内代码或脚本现场生成（程序化模型、Blender / Pillow 脚本、
WebAudio 合成等）。

| 游戏 | 素材 | 来源 | 授权 |
| --- | --- | --- | --- |
| zombie（植物守卫战） | 房屋 / 栅栏 / 树 / 岩石 / 草丛 / 气球 / 盆栽植物（`public/houses`、`public/plants`、`public/*.glb`） | Tiny Treats 系列素材包（Godot Asset Library：Homely House set 等） | CC0 |
| zombie（植物守卫战） | 9 种僵尸、6 种炮塔、子弹、太阳、割草机、路障、水桶 | 本仓库 `src/game/zombieModels.ts`、`src/game/procedural.ts` 程序化生成 | 原创 |
| flappy（WINGDASH · 扑翼飞行） | 背景贴图 `public/bg` | OpenGameArt（见 `public/bg/LICENSE.txt`） | CC0 |
| slide / snooker / zombie | 天空 HDRI、木纹贴图、部分环境贴图 | Poly Haven | CC0 |
| racing（霓虹环道） | 天空 HDRI `public/hdri/noon.hdr` | 公开 HDRI 资源（仓库内未记录具体出处，待核实；如无法确认可替换为 Poly Haven CC0 HDRI） | 待确认 |
| horror（暗夜逃生） | 贴图与道具模型（`public/textures`、`public/models`，除僵尸角色外） | Poly Haven（见 `scripts/fetch-assets.mjs`） | CC0 |
| horror（暗夜逃生） | 音效（`public/audio`） | Mixkit Free Sound Effects | Mixkit License（可用于商业项目，禁止将素材本身单独再分发） |
| horror（暗夜逃生） | 僵尸角色网格与动画 `public/models/zombie/*` | three.js 示例模型 `Michelle.glb` / `Soldier.glb`（原始角色来自 Mixamo） | Mixamo 许可：可随项目用于商业作品，禁止把角色素材本身作为独立素材再分发 |
| topdown | 怪物模型与角色动画 | Quaternius（CC0） | CC0 |
| platformer（云端遗迹） | 平台与场景模型 | Quaternius Ultimate Platformer Pack（见 `public/License.txt`） | CC0 |
| tps | 角色模型与动作库 `public/models/mannequin_*`、`anim_*` | Quaternius Universal Animation Library 2 | CC0 |
| poker | 牌面、牌桌与全部图标 | 本仓库脚本（Blender + Pillow）生成 | 原创 |
| football / fps / cube / cube3d / 3dball / fruit / jumper / match3 / runner / snake / tetris / bird | 模型、贴图、音效 | 本仓库代码程序化生成或自制 | 原创 |

> 说明：`bird`（弹弓小鸟 3D）的鸟、野猪、弹弓与积木模型、`fruit` / `tetris` / `cube` / `flappy`
> 的玩法与美术均为原创实现，仅借鉴了通用玩法类型（弹弓物理、切水果、方块堆叠、一键扑翼、魔方速拧），
> 未使用任何第三方商标、角色形象或受版权保护的素材。
