# FunGame · 趣游盒子

<p align="center">
  <b>20 款完整可玩、封面级品质的 3D 游戏合集 — React 19 + Three.js + Tauri 2 打造的开源游戏大厅。</b>
</p>

<p align="center">
  🌐 <b>在线试玩：</b><a href="https://fun-think.github.io/fungame/"><b>https://fun-think.github.io/fungame/</b></a>
</p>

<p align="center">
  <a href="README.md">English</a> | <a href="README.zh-CN.md">简体中文</a>
</p>

<p align="center">
  <a href="LICENSE"><img src="docs/images/badges/license-mit.svg" alt="License: MIT" /></a>
  <img src="docs/images/badges/react-19.svg" alt="React 19" />
  <img src="docs/images/badges/tauri-2.svg" alt="Tauri 2" />
  <img src="docs/images/badges/threejs.svg" alt="Three.js" />
  <img src="docs/images/badges/typescript-7.svg" alt="TypeScript 7" />
  <img src="docs/images/badges/pnpm-10.svg" alt="pnpm 10" />
  <img src="docs/images/badges/prs-welcome.svg" alt="PRs welcome" />
</p>

<p align="center">
  <img src="docs/images/lobby.jpg" alt="FunGame 游戏大厅 — 20 款可直接游玩的 3D 游戏" width="100%" />
</p>

---

## 为什么是 FunGame？

- **20 款完整可玩的 3D 游戏，而不是演示 Demo。** 街机、益智解谜、塔防、横版平台、音游、棋牌、水上乐园滑道跑酷、3D 街机格斗、2.5D 俯视割草与反重力卡丁车大奖赛应有尽有，每款游戏都是独立的 Vite + Three.js 应用，并接入同一套大厅。
- **一套代码，多端运行。** 同一份代码可以作为 **Web 页面**、**Windows 桌面应用**（Tauri 2）与 **移动端友好的响应式网页** 运行，支持键盘、鼠标、触屏与手柄。
- **真正的游戏平台能力。** 账号身份、金币钱包、日/周/总排行榜、云存档、激励广告（可插拔 Provider）、邀请分享奖励、成绩海报、收藏与单游戏最高分，全部已经实现。
- **端到端中英双语。** 大厅界面、游戏元数据、商店风格封面、海报、分享文案以及 **全部 20 款游戏的游戏内界面** 均支持简体中文 / English，可在顶部栏或设置页实时切换。
- **默认零后端。** 内置完整的 Mock 服务层（localStorage / Tauri Store），`pnpm dev` 离线即可运行；改一个环境变量即可切换到自带的 Rust `axum + SQLite` 服务端。
- **MIT 开源。** 可以随意 Fork：换掉游戏、保留大厅，或直接发布你自己的游戏盒子。

## 游戏封面

每款游戏都配有专业设计的商店风格封面（1536×960）：简体中文版 `covers/<id>.jpg` 与英文版 `covers/<id>.en.jpg`，另有不带文字的主视觉大图 `covers/<id>.hero.jpg` 用于大厅与详情页的 Hero 横幅。

| | | | |
| :---: | :---: | :---: | :---: |
| <img src="docs/images/games/3dball.jpg" alt="滚球奇旅封面" width="200" /><br/><sub><b>滚球奇旅</b> · 3D 物理滚球闯关</sub> | <img src="docs/images/games/bird.jpg" alt="弹弓小鸟封面" width="200" /><br/><sub><b>弹弓小鸟</b> · 3D 物理弹射破坏</sub> | <img src="docs/images/games/flappy.jpg" alt="扑翼飞行封面" width="200" /><br/><sub><b>扑翼飞行</b> · 低多边形 3D 飞跃挑战</sub> | <img src="docs/images/games/fruit.jpg" alt="水果切切乐封面" width="200" /><br/><sub><b>水果切切乐</b> · 3D 切水果连击挑战</sub> |
| <img src="docs/images/games/jumper.jpg" alt="跳跳方块封面" width="200" /><br/><sub><b>跳跳方块</b> · 3D 蓄力跳跃挑战</sub> | <img src="docs/images/games/match3.jpg" alt="归位小屋封面" width="200" /><br/><sub><b>归位小屋</b> · 3D 收纳三消</sub> | <img src="docs/images/games/snake.jpg" alt="方块贪吃蛇封面" width="200" /><br/><sub><b>方块贪吃蛇</b> · 3D 经典街机</sub> | <img src="docs/images/games/tetris.jpg" alt="方块坠落封面" width="200" /><br/><sub><b>方块坠落</b> · 3D 固定视角方块堆叠</sub> |
| <img src="docs/images/games/zombie.jpg" alt="植物守卫战封面" width="200" /><br/><sub><b>植物守卫战</b> · 3D 草坪塔防</sub> | <img src="docs/images/games/xiangqi.jpg" alt="楚河汉界封面" width="200" /><br/><sub><b>楚河汉界</b> · 3D 中国象棋对弈</sub> | <img src="docs/images/games/clover.jpg" alt="四叶草奇旅封面" width="200" /><br/><sub><b>四叶草奇旅</b> · 3D 卡通横版冒险</sub> | <img src="docs/images/games/mole.jpg" alt="锤锤地鼠封面" width="200" /><br/><sub><b>锤锤地鼠</b> · 3D 卡通打地鼠</sub> |
| <img src="docs/images/games/rhythm.jpg" alt="节奏星球封面" width="200" /><br/><sub><b>节奏星球</b> · 3D 太空演唱会音游</sub> | <img src="docs/images/games/relic.jpg" alt="琳琅宝阁封面" width="200" /><br/><sub><b>琳琅宝阁</b> · 3D 国风珍宝连连看</sub> | <img src="docs/images/games/splash.jpg" alt="浪花滑道封面" width="200" /><br/><sub><b>浪花滑道</b> · 3D 水上乐园滑道跑酷</sub> | <img src="docs/images/games/island.jpg" alt="荒岛英雄封面" width="200" /><br/><sub><b>荒岛英雄</b> · 3D 第一人称孤岛解放射击</sub> |
| <img src="docs/images/games/topdown.jpg" alt="星野大割草封面" width="200" /><br/><sub><b>星野大割草</b> · 2.5D 俯视爽感割草</sub> | <img src="docs/images/games/fighter.jpg" alt="焰雷对决封面" width="200" /><br/><sub><b>焰雷对决</b> · 3D 街机格斗</sub> | <img src="docs/images/games/doudizhu.jpg" alt="茶馆斗地主封面" width="200" /><br/><sub><b>茶馆斗地主</b> · 3D 牌桌经典斗地主</sub> | <img src="docs/images/games/kart.jpg" alt="星环飞车封面" width="200" /><br/><sub><b>星环飞车</b> · 3D 反重力卡丁车大奖赛</sub> |

<p align="center">
  <img src="docs/images/library.jpg" alt="游戏库 — 本地化封面与元数据" width="49%" />
  <img src="docs/images/detail.jpg" alt="游戏详情页 — Hero 大图、数据与排行榜" width="49%" />
</p>
<p align="center"><sub>中文模式下的游戏库与游戏详情页 —— 切换到 English 后，大厅会同步替换为英文封面、英文名称与英文界面。</sub></p>

## 游戏列表

| # | 游戏 | 类型 | 操作 | 计分 |
| - | ---- | ---- | ---- | ---- |
| 1 | **滚球奇旅 Roll & Roll** — 3D 物理滚球闯关：操控弹珠在悬浮赛道上滚动、跳跃、加速并收集金币 | 街机休闲 | 键盘 / 鼠标 / 手柄 | 金币 |
| 2 | **弹弓小鸟 Slingshot Birds** — 3D 物理弹射破坏：拉动弹弓击倒绿猪城堡 | 街机休闲 | 鼠标 / 触屏 | 分数越高越好 |
| 3 | **扑翼飞行 Wingdash** — 低多边形 3D 飞跃挑战：一键振翅穿过管道缝隙 | 街机休闲 | 键盘 / 鼠标 / 触屏 | 分数越高越好 |
| 4 | **水果切切乐 Fruit Slice** — 3D 切水果连击挑战：挥刀切开飞起的水果，连击刷高分 | 街机休闲 | 鼠标 / 触屏 | 分数越高越好 |
| 5 | **跳跳方块 Leap Blocks** — 3D 蓄力跳跃挑战：按住蓄力跳上方块平台，打出完美连击 | 街机休闲 | 键盘 / 鼠标 / 触屏 | 分数越高越好 |
| 6 | **归位小屋 Tidy Home** — 3D 收纳三消：分层整理堆叠的 3D 房间，三件同类物品即可归位 | 益智解谜 | 鼠标 / 触屏 | 分数越高越好 |
| 7 | **方块贪吃蛇 Snake 3D** — 3D 经典街机：经典贪吃蛇在 3D 棋盘上重生 | 街机休闲 | 键盘 / 鼠标 | 分数越高越好 |
| 8 | **方块坠落 Cubefall** — 3D 固定视角方块堆叠：固定视角下落方块，消行升级 | 益智解谜 | 键盘 / 触屏 | 分数越高越好 |
| 9 | **植物守卫战 Plant Defense** — 3D 草坪塔防：9×5 草坪布防，4 个关卡，15 种植物与炮塔（9 种产阳光植物、6 种炮塔）迎战 9 种僵尸 | 动作冒险 | 鼠标 / 键盘 | 通关关卡数 |
| 10 | **楚河汉界 Chu He Han Jie** — 3D 中国象棋对弈：月夜棋轩 3D 对弈，三档棋力 AI / 本地双人 | 棋牌对弈 | 键盘 / 鼠标 / 触屏 | 休闲（不计分） |
| 11 | **四叶草奇旅 Clover Quest** — 3D 卡通横版冒险：青草坡 / 落日溪谷 / 星灯山丘三座舞台 | 动作冒险 | 键盘 / 手柄 / 触屏 | 分数越高越好 |
| 12 | **锤锤地鼠 Whack-a-Mole** — 3D 卡通打地鼠：九宫格花圃 60 秒冲刺，金冠地鼠 / 铁盔地鼠 / 炸弹与星锤狂热 | 街机休闲 | 鼠标 / 键盘 / 手柄 / 触屏 | 分数越高越好 |
| 13 | **节奏星球 Rhythm Planet** — 3D 太空演唱会音游：四轨点击 / 长按 / 滑动链与星拍重音，三首原创曲目六张谱面，FEVER 双倍得分冲刺 S+ | 街机休闲 | 键盘 / 鼠标 / 手柄 / 触屏 | 分数越高越好 |
| 14 | **琳琅宝阁 Relic Link** — 3D 国风珍宝连连看：三座阁楼限时闯关，≤ 2 次转弯的流光连线可绕青玉外圈，5 秒连击倍率最高 ×3，十种 3D 奇珍与锦囊提示 / 重排 | 益智解谜 | 鼠标 / 键盘 / 手柄 / 触屏 | 分数越高越好 |
| 15 | **浪花滑道 Splash Rush** — 3D 水上乐园滑道跑酷：蜿蜒下坡的弯道大滑梯靠重力加速，三车道变道绕浮标、起跳越圆环与路障，金海星连击倍率最高 ×3，幸运金鸭回心 | 街机休闲 | 键盘 / 鼠标 / 手柄 / 触屏 | 分数越高越好 |
| 16 | **星野大割草 Mowstar** — 2.5D 俯视爽感割草：驾驶星割机，四件武器全自动开火（回旋月刃 / 星能飞弹 / 震地新星 / 流星火雨），冲刺穿潮、攒满星能星爆清屏、升级三选一，4 分钟迎战吞星大王与星蚀形态，连击倍率最高 ×5 | 动作冒险 | 键盘 / 鼠标 / 手柄 / 触屏 | 分数越高越好 |
| 17 | **焰雷对决 Blaze & Thunder** — 3D 街机格斗：烈焰拳豪「凌焰」对决惊雷腿姬「苍雷」，轻拳 / 重拳 / 腿法自由连段并取消成烈焰掌 / 苍雷破气功波、无敌升龙、下段扫堂腿与跳踢，攒满气槽释放带切入特写的超必杀连打，三档 AI 或本地双人、手柄与触屏三局两胜 | 动作冒险 | 键盘 / 鼠标 / 手柄 / 触屏 | 分数越高越好 |
| 18 | **茶馆斗地主 Teahouse Dou Dizhu** — 3D 牌桌经典斗地主：3D 茶馆牌桌，叫分抢地主、三张底牌，完整斗地主牌型（顺子 / 连对 / 飞机 / 四带二 / 炸弹 / 王炸），三档牌力 AI 牌友与托管代打，炸弹与春天反春翻倍、单局赢豆计分 | 棋牌对弈 | 鼠标 / 键盘 / 触屏 | 单局赢豆（欢乐豆） |
| 19 | **星环飞车 Cosmic Kart GP** — 3D 反重力卡丁车大奖赛：16 条主题赛道（4 座奖杯）、8 位动物车手、9 种名次加权道具，弯道漂移蓝 / 橙 / 紫三档 mini-turbo、跳台滑翔翼与 360° 特技、反重力悬浮过弯与旋转加速，50 / 100 / 150cc 三档引擎，单场竞速与四场积分大奖赛 | 竞速运动 | 键盘 / 手柄 / 触屏 | 星环积分 |
| 20 | **荒岛英雄 Island Hero** — 3D 第一人称孤岛解放射击：举双筒望远镜侦察标记、蹲入高草丛潜行或正面强攻，自由攻克珊瑚湾哨站 / 红树林伐木场 / 望海崖灯塔 / 铁鲨堡四座据点；引爆连锁油桶、投掷燃烧瓶引燃草坡火势顺风蔓延，打掉警报箱或迎接增援，升级三选一技能（神枪手 / 潜行大师 / 纵火狂 / 消音器……），击败会召唤援军与投掷手雷的军阀铁鲨，三档难度与最高分排行 | 射击对抗 | 键盘 / 鼠标 / 手柄 / 触屏 | 分数越高越好 |

每款游戏在大厅内都配有中英文双语封面（`covers/<id>.jpg` + `covers/<id>.en.jpg`）、无文字主视觉大图、两张实机截图与操作说明卡片。

## 功能特性

| 模块 | 能力 |
| ---- | ---- |
| **游戏大厅** | 今日主打轮播（无文字主视觉）、继续玩、分类快捷入口、今日推荐、热门榜 TOP5、活动中心 |
| **游戏库** | 全文搜索（标题、副标题、标签、分类）、分类与操作方式筛选、热度 / 评分排序、可分享的 URL 状态 |
| **游戏详情** | Hero 大图、截图、计分规则、操作与屏幕方向徽标、我的最高分、全服排名、TOP5、同类推荐、收藏 |
| **运行页** | 沙箱 iframe 宿主、加载与超时兜底、暂停 / 重开 / 静音 / 全屏控制栏、横屏提示、SDK 桥（分数、结算、存档、广告、分享、错误） |
| **结算** | 新纪录判定、排行榜提交、对局基础金币、看广告金币翻倍、1080×1440 成绩海报、分享弹窗 |
| **排行榜** | 今日 / 本周 / 总榜、我的排名卡片、TOP10、榜外自动插入「我的排名」 |
| **个人中心** | 身份与账号绑定（模拟）、邀请码、金币余额、广告次数、邀请记录、金币明细、云存档、我的收藏 |
| **增长闭环** | 激励广告（可插拔 `AdProvider` + 模拟 Presenter）、邀请码双向金币奖励、带 `?invite=` 的分享链接自动绑定 |
| **多语言** | 简体中文 / English 全面覆盖大厅界面、元数据、多语言封面、海报、分享文案、时间格式 **以及每一款游戏的游戏内界面**，支持实时切换并持久化 |
| **平台适配** | Web 与 Tauri 2 桌面端适配（存储、图片保存、剪贴板、系统分享、全屏、平台信息） |

## 技术栈

| 层级 | 技术 |
| ---- | ---- |
| 大厅 UI | React 19、Mantine 9、@tabler/icons-react、React Router 7、zustand |
| 3D 游戏 | Three.js（WebGL）、React Three Fiber，每款游戏独立的 TypeScript + Vite 工程，自研玩法与物理 |
| 桌面端 | Tauri 2（Rust），原生存储与图片保存 |
| 后端（可选） | Rust、axum 0.8、rusqlite（SQLite）、tower-http CORS |
| 工程化 | pnpm 10 workspace、TypeScript 7、Vite 8、Playwright（实机截图采集）、Vitest |
| 美术与音频 | ComfyUI（Z-Image 主视觉、ACE-Step 音乐、合成音效）、Blender 制作的 3D 资产、程序化低多边形世界 |

## 快速开始

**在线体验：** <https://fun-think.github.io/fungame/>（push 到 `main` 后由 GitHub Actions 自动构建并部署到 GitHub Pages）

**环境要求：** Node.js 20+、pnpm 10+；桌面端与后端需要 Rust（stable）。

```bash
# 1. 安装工作区依赖
pnpm install

# 2. 启动 Web 宿主（http://localhost:1420）
pnpm dev
```

打开 <http://localhost:1420> 即可选择游戏开玩，默认使用本地 Mock 数据模式。

> **开发预览无需先编译游戏**：`pnpm dev` 下大厅会把 `/__dev/<gameId>/` 按需代理到对应游戏的 Vite 开发服务器（端口 5300+，首次打开某款游戏时懒启动），改完游戏代码直接刷新即可看到效果并享 HMR，无需执行 `pnpm build:games`。只有生产构建（`pnpm build:web` / `pnpm tauri:build`）才需要 `build:games`。
>
> **移动端预览**：dev server 已监听 `0.0.0.0`，手机与电脑在同一局域网时，浏览器打开 `http://<电脑局域网IP>:1420` 即可体验；触屏设备会自动显示虚拟摇杆与动作按键（桌面端可加 `?touch=1` 强制显示调试）。

### 桌面端（Tauri 2）

```bash
pnpm tauri:dev      # 开发窗口
pnpm tauri:build    # 构建 Windows 安装包
```

### Web 生产构建

```bash
pnpm build:web      # build:games + build:shell
pnpm preview
```

### 可选 HTTP 后端

```bash
pnpm server:dev     # 启动 apps/server（axum + SQLite）
```

再以 HTTP 模式启动客户端：

```bash
# PowerShell
$env:VITE_SERVICES_MODE="http"; $env:VITE_API_BASE="http://localhost:8787"; pnpm dev
```

```bash
# bash
VITE_SERVICES_MODE=http VITE_API_BASE=http://localhost:8787 pnpm dev
```

### 其他常用脚本

| 命令 | 说明 |
| ---- | ---- |
| `pnpm dev:game <id>` | 单独运行某款游戏，便于快速迭代 |
| `pnpm build:game <id>` | 只构建某款游戏到宿主 |
| `pnpm typecheck` | 对宿主应用做类型检查 |
| `pnpm --filter @fungame/game-<id> typecheck` | 对单款游戏做类型检查 |
| `pnpm --filter @fungame/game-<id> test` | 运行单款游戏的 Vitest 测试 |
| `pnpm shots` | 使用 Playwright 采集游戏实机截图（封面为独立设计的商店风格主视觉，不由该脚本生成） |

## 项目结构

```
fungame/
├─ apps/
│  ├─ client/               # 游戏大厅宿主：React 19 + Mantine 9 + Vite + Tauri 2
│  │  ├─ src/
│  │  │  ├─ pages/          # 大厅、游戏库、详情、运行、排行榜、个人中心、设置
│  │  │  ├─ components/     # AppLayout、GameCard、ResultModal、ShareModal、PosterModal、AdModal
│  │  │  ├─ i18n/           # 中英词典、带类型的 t()、语言持久化
│  │  │  ├─ store/          # zustand 应用与弹窗状态
│  │  │  └─ lib/            # 服务初始化、格式化工具、资源路径
│  │  ├─ public/            # 封面（<id>.jpg / <id>.en.jpg / <id>.hero.jpg）、截图、构建后的游戏（已 gitignore）
│  │  └─ src-tauri/         # Tauri 2 Rust 壳
│  └─ server/               # 可选 axum + SQLite 后端
├─ games/                   # 20 款独立的 Three.js 游戏（各为一个 Vite 应用）
├─ packages/
│  ├─ game-registry/        # 游戏元数据、分类、计分、英文文案与 localizeGameMeta
│  ├─ game-sdk/             # 宿主 ↔ 游戏桥（init、暂停、静音、语言、分数、结算、存档、广告、分享）+ createGameI18n
│  ├─ platform/             # 平台适配层（Web / Tauri）
│  ├─ services/             # 账号、钱包、排行榜、进度、存档、广告、分享、海报（Mock + HTTP）
│  └─ shared-types/         # 跨包共享类型、默认值、分类与语言
├─ docs/images/             # README 截图、中英文游戏封面与徽章
├─ scripts/                 # 全量构建游戏、单游戏调试、实机截图采集
└─ package.json             # 工作区脚本
```

## 游戏接入方式

`games/` 下的每个目录都是普通的 Vite 应用，通过共享 SDK 与宿主通信：

1. 在 [`packages/game-registry/src/index.ts`](packages/game-registry/src/index.ts) 增加元数据（id、标题、副标题、分类、标签、操作方式、方向、计分、封面、截图、操作说明）。
2. 在 [`packages/game-registry/src/locales.ts`](packages/game-registry/src/locales.ts) 补充对应的英文文案 —— `localizeGameMeta` 会同时把封面切换为 `covers/<id>.en.jpg`。
3. 新建 `games/<id>/`，包含 `index.html`、`src/main.tsx` 以及使用 `defineGameConfig("<id>")` 的 `vite.config.ts`。
4. 通过 SDK 上报分数 / 结算 / 状态 / 存档，并监听 `init`（静音、画质、语言）、`setLocale` 与暂停 / 继续指令。
5. 新增 `src/game/i18n.ts`，用 `@fungame/game-sdk` 的 `createGameI18n({ zh, en })` 与 `useT()` 驱动全部游戏内文案。
6. 运行 `pnpm dev:game <id>` 调试，再用 `pnpm build:game <id>` 嵌入宿主。

所有平台能力（金币、排行榜、存档、广告、分享、多语言）都由宿主统一负责，游戏只需实现少量 postMessage 协议。

## 多语言（i18n）

- 词典位于 [`apps/client/src/i18n/messages.ts`](apps/client/src/i18n/messages.ts)，`en` 会按 `zh` 的键集合做类型检查，缺失键会直接编译报错。
- `useT()` 返回 `t(key, vars)` 与当前语言；`useGames()` / `useGame(id)` 返回本地化后的游戏元数据。
- 顶部栏提供紧凑的 `中 / EN` 切换，**设置 → 语言** 提供完整选择器；选择会持久化到 `AppSettings.locale`，首次启动按浏览器语言自动推断。
- 游戏元数据、计分单位、1080×1440 海报渲染、分享文案、Mock 钱包 / 邀请提示、时间格式化与商店封面均已按语言适配。
- **游戏内界面**：每款游戏都维护 `src/game/i18n.ts` 中英词典（基于 [`@fungame/game-sdk`](packages/game-sdk/src/i18n.ts) 的 `createGameI18n({ zh, en })`）。宿主在 `init` 指令中下发 `settings.locale`，并在每次切换语言时推送 `{ type: "setLocale", locale }`，菜单、HUD、暂停 / 结算弹窗、道具名称与播报都会实时切换语言而无需重载；独立调试时可通过 `?locale=zh|en` 指定语言。
- **双语封面**：`covers/<id>.jpg` 为简体中文封面，`covers/<id>.en.jpg` 为英文封面，`localizeGameMeta` 在英文模式下自动替换；`covers/<id>.hero.jpg` 为无文字主视觉，供中英文大厅与详情页的 Hero 横幅共用。

## 项目简介与关键词

**FunGame（趣游盒子）** 是一个 MIT 开源的 3D 游戏合集与大厅框架：内置 20 款完整可玩的 3D 游戏（街机、益智解谜、塔防、横版平台、音游、棋牌、格斗、竞速、割草、第一人称射击等），每款游戏都是独立的 Vite + Three.js 应用，接入同一套 React 19 + Mantine 大厅，并通过 Tauri 2 打包为 Windows 桌面应用。大厅内置账号、金币钱包、排行榜、云存档、激励广告、成绩海报、收藏与中英双语（含游戏内界面与双语封面），默认零后端，也可切换为自带的 Rust axum + SQLite 后端。

**中文关键词**：3D 游戏合集 · 开源游戏 · 网页游戏 · 浏览器游戏 · HTML5 游戏 · 在线小游戏 · 游戏大厅 · 游戏盒子 · React Three Fiber · Three.js · React 19 · TypeScript · Vite · Tauri 2 · WebGL · WebGPU · Rust · 跨平台 · 中英双语 · 第一人称射击 · 塔防 · 音游 · 格斗 · 竞速 · 棋牌 · 三消 · 益智解谜 · 割草 · 独立游戏

**English keywords**: 3D games, browser games, HTML5 games, open-source game, game collection, arcade, mini games, game launcher, Three.js, React Three Fiber, React, TypeScript, Vite, Tauri 2, WebGL, WebGPU, Rust, cross-platform, bilingual, first-person shooter, tower defense, rhythm game, fighting game, kart racing, board games, match-3, puzzle, horde survival, indie games, MIT license.

## 路线图

- [ ] 接入真实激励广告 SDK（Android / Web / 桌面端）
- [ ] 在现有身份模型上增加邮箱 / OAuth 登录
- [ ] 手柄按键图标提示与键位自定义界面
- [ ] 更多社区游戏与 `create-fungame-game` 脚手架
- [ ] 回放 / 幽灵竞速与周赛活动

## 参与贡献

欢迎任何形式的贡献：新游戏、Bug 修复、翻译、无障碍与性能优化。

1. Fork 仓库并创建分支：`git checkout -b feat/my-feature`。
2. 保持改动聚焦；提交前请运行 `pnpm typecheck` 与 `pnpm build:web`。
3. 遵循现有代码风格（TypeScript strict、函数式 React 组件、优先使用 Mantine 组件，不随意新增自定义 CSS 文件）。
4. 发起 Pull Request 时说明改动内容与验证方式；涉及界面的改动建议附上截图或短录屏。

发现 Bug 或有新想法，欢迎先提 [Issue](https://github.com/fun-think/fungame/issues) —— 反馈是项目变好的最快方式。

## Star 趋势

实时图表：[star-history.com/#fun-think/fungame](https://star-history.com/#fun-think/fungame&Date)

## 开源协议

[MIT](LICENSE) © 2026 FunGame Contributors

如果 FunGame 让你玩得开心，欢迎点个 Star，让更多的玩家发现这个游戏盒子。
