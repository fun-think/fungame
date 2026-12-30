# FunGame · 趣游盒子

<p align="center">
  <b>18 款可直接游玩的 3D 游戏合集 — React 19 + Three.js + Tauri 2 打造的开源游戏大厅。</b>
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
  <img src="docs/images/lobby.jpg" alt="FunGame 游戏大厅" width="100%" />
</p>

---

## 为什么是 FunGame？

- **18 款完整可玩的 3D 游戏，而不是演示 Demo。** 街机、益智解谜、塔防、横版平台、音游、棋牌、水上乐园滑道跑酷、第一/三人称科幻射击、3D 街机格斗与 2.5D 俯视割草应有尽有，每款游戏都是独立的 Vite + Three.js 应用，并接入同一套大厅。
- **一套代码，多端运行。** 同一份代码可以作为 **Web 页面**、**Windows 桌面应用**（Tauri 2）与 **移动端友好的响应式网页** 运行，支持键盘、鼠标、触屏与手柄。
- **真正的游戏平台能力。** 账号身份、金币钱包、日/周/总排行榜、云存档、激励广告（可插拔 Provider）、邀请分享奖励、成绩海报、收藏与单游戏最高分，全部已经实现。
- **开箱即用的中英双语。** 界面文案、游戏元数据、海报与分享文案全部支持简体中文 / English，可在顶部栏或设置页实时切换。
- **默认零后端。** 内置完整的 Mock 服务层（localStorage / Tauri Store），`pnpm dev` 离线即可运行；改一个环境变量即可切换到自带的 Rust `axum + SQLite` 服务端。
- **MIT 开源。** 可以随意 Fork：换掉游戏、保留大厅，或直接发布你自己的游戏盒子。

## 游戏画面

全部为实机截图 —— 18 款游戏中的 14 款，游戏大厅主图在最上方。

| | | |
| :---: | :---: | :---: |
| <img src="docs/images/plant-defense.jpg" alt="植物守卫战游戏画面" width="260" /><br/><sub><b>植物守卫战</b> · 草坪塔防</sub> | <img src="docs/images/xiangqi.jpg" alt="楚河汉界 · 3D 中国象棋游戏画面" width="260" /><br/><sub><b>楚河汉界</b> · 3D 中国象棋</sub> | <img src="docs/images/slingshot-birds.jpg" alt="弹弓小鸟 3D 游戏画面" width="260" /><br/><sub><b>弹弓小鸟 3D</b> · 弹弓物理</sub> |
| <img src="docs/images/fruit-slice.jpg" alt="水果切切乐 3D 游戏画面" width="260" /><br/><sub><b>水果切切乐 3D</b> · 切水果连击</sub> | <img src="docs/images/roll-and-roll.jpg" alt="3D 滚球闯关游戏画面" width="260" /><br/><sub><b>3D 滚球闯关</b> · 滚球平台跳跃</sub> | <img src="docs/images/wingdash-3d.jpg" alt="WINGDASH · 扑翼飞行游戏画面" width="260" /><br/><sub><b>WINGDASH · 扑翼飞行</b> · 低多边形飞跃</sub> |
| <img src="docs/images/clover.jpg" alt="四叶草奇旅游戏画面" width="260" /><br/><sub><b>四叶草奇旅</b> · 3D 卡通横版平台</sub> | <img src="docs/images/mole.jpg" alt="锤锤地鼠 · WHACK-A-MOLE 3D 游戏画面" width="260" /><br/><sub><b>锤锤地鼠</b> · 3D 卡通打地鼠</sub> | <img src="docs/images/rhythm.jpg" alt="节奏星球 · RHYTHM PLANET 3D 游戏画面" width="260" /><br/><sub><b>节奏星球</b> · 3D 太空演唱会音游</sub> |
| <img src="docs/images/relic.jpg" alt="琳琅宝阁 · RELIC LINK 3D 游戏画面" width="260" /><br/><sub><b>琳琅宝阁</b> · 3D 国风珍宝连连看</sub> | <img src="docs/images/splash.jpg" alt="浪花滑道 · SPLASH RUSH 3D 游戏画面" width="260" /><br/><sub><b>浪花滑道</b> · 3D 水上乐园滑道跑酷</sub> | <img src="docs/images/rift.jpg" alt="裂隙突袭 · RIFT RAID 3D 游戏画面" width="260" /><br/><sub><b>裂隙突袭</b> · 第一/三人称科幻射击</sub> |
| <img src="docs/images/topdown.jpg" alt="星野大割草 · MOWSTAR 3D 游戏画面" width="260" /><br/><sub><b>星野大割草</b> · 2.5D 俯视爽感割草</sub> | <img src="docs/images/fighter.jpg" alt="焰雷对决 · BLAZE &amp; THUNDER 3D 游戏画面" width="260" /><br/><sub><b>焰雷对决</b> · 3D 街机格斗</sub> | |

## 游戏列表

| # | 游戏 | 类型 | 操作 | 计分 |
| - | ---- | ---- | ---- | ---- |
| 1 | **3D 滚球闯关** — 物理滚球平台跳跃 | 街机休闲 | 键盘 / 鼠标 / 手柄 | 金币 |
| 2 | **弹弓小鸟 3D** — 弹弓物理破坏 | 街机休闲 | 鼠标 / 触屏 | 分数越高越好 |
| 3 | **WINGDASH · 扑翼飞行** — 低多边形一键飞行 | 街机休闲 | 键盘 / 鼠标 / 触屏 | 分数越高越好 |
| 4 | **水果切切乐 3D** — 3D 切水果连击 | 街机休闲 | 鼠标 / 触屏 | 分数越高越好 |
| 5 | **跳一跳 3D** — 蓄力跳跃与完美连击 | 街机休闲 | 键盘 / 鼠标 / 触屏 | 分数越高越好 |
| 6 | **归位小屋 · 3D 收纳三消** — 分层堆叠的 3D 房间整理三消 | 益智解谜 | 鼠标 / 触屏 | 分数越高越好 |
| 7 | **3D 贪吃蛇** — 经典重生 | 街机休闲 | 键盘 / 鼠标 | 分数越高越好 |
| 8 | **CUBEFALL · 3D 方块坠落** — 固定视角 3D 方块堆叠 | 益智解谜 | 键盘 / 触屏 | 分数越高越好 |
| 9 | **植物守卫战** — 9×5 草坪塔防，4 个关卡 | 动作冒险 | 鼠标 / 键盘 | 通关关卡数 |
| 10 | **楚河汉界 · 3D 中国象棋** — 月夜棋轩 3D 对弈，三档棋力 AI / 双人 | 棋牌对弈 | 键盘 / 鼠标 / 触屏 | 休闲（不计分） |
| 11 | **四叶草奇旅 · CLOVER QUEST** — 3D 卡通横版动作冒险，青草坡 / 落日溪谷 / 星灯山丘三座舞台 | 动作冒险 | 键盘 / 手柄 / 触屏 | 分数越高越好 |
| 12 | **锤锤地鼠 · WHACK-A-MOLE 3D** — 3D 卡通打地鼠：九宫格花圃 60 秒冲刺，金冠地鼠 / 铁盔地鼠 / 炸弹与星锤狂热 | 街机休闲 | 鼠标 / 键盘 / 手柄 / 触屏 | 分数越高越好 |
| 13 | **节奏星球 · RHYTHM PLANET 3D** — 3D 太空演唱会音乐节奏：四轨点击 / 长按 / 滑动链与星拍重音，三首原创曲目六张谱面，FEVER 双倍得分冲刺 S+ | 街机休闲 | 键盘 / 鼠标 / 手柄 / 触屏 | 分数越高越好 |
| 14 | **琳琅宝阁 · RELIC LINK 3D** — 3D 国风珍宝连连看：三座阁楼限时闯关，≤ 2 次转弯的流光连线可绕青玉外圈，5 秒连击倍率最高 ×3，十种 3D 奇珍与锦囊提示 / 重排 | 益智解谜 | 鼠标 / 键盘 / 手柄 / 触屏 | 分数越高越好 |
| 15 | **浪花滑道 · SPLASH RUSH 3D** — 3D 水上乐园滑道跑酷：蜿蜒下坡的弯道大滑梯靠重力加速，三车道变道绕浮标、起跳越圆环与路障，金海星连击倍率最高 ×3，幸运金鸭回心 | 街机休闲 | 键盘 / 鼠标 / 手柄 / 触屏 | 分数越高越好 |
| 16 | **裂隙突袭 · RIFT RAID 3D** — 第一/三人称 Roguelike 射击：三层 × 6 个分支房间（战斗 / 精英 / 补给 / 商店 / 事件 / 休整 / 首领），三选一芯片构筑与稀有度 + 词缀武器，合金商店，哨兵 / 收割者 / 裂隙主脑三位二阶段首领，3 档难度、核心永久强化与广告复活 | 射击对抗 | 键盘 / 鼠标 / 手柄 / 触屏 | 分数越高越好 |
| 17 | **星野大割草 · MOWSTAR 3D** — 2.5D 俯视爽感割草：驾驶星割机，四件武器全自动开火（回旋月刃 / 星能飞弹 / 震地新星 / 流星火雨），冲刺穿潮、攒满星能星爆清屏、升级三选一，4 分钟迎战吞星大王与星蚀形态，连击倍率最高 ×5 | 动作冒险 | 键盘 / 鼠标 / 手柄 / 触屏 | 分数越高越好 |
| 18 | **焰雷对决 · BLAZE & THUNDER 3D** — 3D 街机格斗：烈焰拳豪「凌焰」对决惊雷腿姬「苍雷」，轻拳 / 重拳 / 腿法自由连段并取消成烈焰掌 / 苍雷破气功波、无敌升龙、下段扫堂腿与跳踢，攒满气槽释放带切入特写的超必杀连打，三档 AI 或本地双人、手柄与触屏三局两胜 | 动作冒险 | 键盘 / 鼠标 / 手柄 / 触屏 | 分数越高越好 |

每款游戏在大厅内都配有封面、两张截图与操作说明卡片。

## 功能特性

| 模块 | 能力 |
| ---- | ---- |
| **游戏大厅** | 今日主打轮播、继续玩、分类快捷入口、今日推荐、热门榜 TOP5、活动中心 |
| **游戏库** | 全文搜索（标题、副标题、标签、分类）、分类与操作方式筛选、热度 / 评分排序、可分享的 URL 状态 |
| **游戏详情** | 截图、计分规则、操作与屏幕方向徽标、我的最高分、全服排名、TOP5、同类推荐、收藏 |
| **运行页** | 沙箱 iframe 宿主、加载与超时兜底、暂停 / 重开 / 静音 / 全屏控制栏、横屏提示、SDK 桥（分数、结算、存档、广告、分享、错误） |
| **结算** | 新纪录判定、排行榜提交、对局基础金币、看广告金币翻倍、1080×1440 成绩海报、分享弹窗 |
| **排行榜** | 今日 / 本周 / 总榜、我的排名卡片、TOP10、榜外自动插入「我的排名」 |
| **个人中心** | 身份与账号绑定（模拟）、邀请码、金币余额、广告次数、邀请记录、金币明细、云存档、我的收藏 |
| **增长闭环** | 激励广告（可插拔 `AdProvider` + 模拟 Presenter）、邀请码双向金币奖励、带 `?invite=` 的分享链接自动绑定 |
| **多语言** | 简体中文 / English 实时切换并持久化，游戏元数据、海报、分享文案、时间格式全部本地化 |
| **平台适配** | Web 与 Tauri 2 桌面端适配（存储、图片保存、剪贴板、系统分享、全屏、平台信息） |

## 技术栈

| 层级 | 技术 |
| ---- | ---- |
| 大厅 UI | React 19、Mantine 9、@tabler/icons-react、React Router 7、zustand |
| 3D 游戏 | Three.js（WebGL），每款游戏独立的 TypeScript + Vite 工程，自研玩法与物理 |
| 桌面端 | Tauri 2（Rust），原生存储与图片保存 |
| 后端（可选） | Rust、axum 0.8、rusqlite（SQLite）、tower-http CORS |
| 工程化 | pnpm 10 workspace、TypeScript 7、Vite 8、Playwright（封面与截图采集） |
| 美术 | 部分游戏使用 Blender 制作的 3D 资产，其余为程序化低多边形世界 |

## 快速开始

**环境要求：** Node.js 20+、pnpm 10+；桌面端与后端需要 Rust（stable）。

```bash
# 1. 安装工作区依赖
pnpm install

# 2. 将 18 款游戏构建到宿主 public/games 目录
pnpm build:games

# 3. 启动 Web 宿主（http://localhost:1420）
pnpm dev
```

打开 <http://localhost:1420> 即可选择游戏开玩，默认使用本地 Mock 数据模式。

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
$env:VITE_SERVICE_MODE="http"; $env:VITE_API_BASE_URL="http://localhost:8787"; pnpm dev
```

```bash
# bash
VITE_SERVICE_MODE=http VITE_API_BASE_URL=http://localhost:8787 pnpm dev
```

### 其他常用脚本

| 命令 | 说明 |
| ---- | ---- |
| `pnpm dev:game <id>` | 单独运行某款游戏，便于快速迭代 |
| `pnpm build:game <id>` | 只构建某款游戏到宿主 |
| `pnpm typecheck` | 对宿主应用做类型检查 |
| `pnpm shots` | 使用 Playwright 采集游戏封面与实机截图 |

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
│  │  │  └─ lib/            # 服务初始化、格式化工具
│  │  ├─ public/            # 封面、截图、构建后的游戏（已 gitignore）
│  │  └─ src-tauri/         # Tauri 2 Rust 壳
│  └─ server/               # 可选 axum + SQLite 后端
├─ games/                   # 18 款独立的 Three.js 游戏（各为一个 Vite 应用）
├─ packages/
│  ├─ game-registry/        # 游戏元数据、分类、计分、英文文案与工具函数
│  ├─ game-sdk/             # 宿主 ↔ 游戏 postMessage 桥（init、暂停、静音、分数、结算、存档、广告、分享）
│  ├─ platform/             # 平台适配层（Web / Tauri）
│  ├─ services/             # 账号、钱包、排行榜、进度、存档、广告、分享、海报（Mock + HTTP）
│  └─ shared-types/         # 跨包共享类型、默认值、分类与语言
├─ docs/images/             # README 截图与徽章
├─ scripts/                 # 全量构建游戏、单游戏调试、封面与截图采集
└─ package.json             # 工作区脚本
```

## 游戏接入方式

`games/` 下的每个目录都是普通的 Vite 应用，通过共享 SDK 与宿主通信：

1. 在 [`packages/game-registry/src/index.ts`](packages/game-registry/src/index.ts) 增加元数据（id、标题、分类、标签、操作方式、方向、计分、封面、截图、操作说明）。
2. 在 [`packages/game-registry/src/locales.ts`](packages/game-registry/src/locales.ts) 补充对应的英文文案。
3. 新建 `games/<id>/`，包含 `index.html`、`src/main.ts` 以及使用 `defineGameConfig("<id>")` 的 `vite.config.ts`。
4. 通过 SDK 上报分数 / 结算 / 状态 / 存档，并监听 init（静音、画质）与暂停 / 继续指令。
5. 运行 `pnpm dev:game <id>` 调试，再用 `pnpm build:game <id>` 嵌入宿主。

所有平台能力（金币、排行榜、存档、广告、分享、多语言）都由宿主统一负责，游戏只需实现少量 postMessage 协议。

## 多语言（i18n）

- 词典位于 [`apps/client/src/i18n/messages.ts`](apps/client/src/i18n/messages.ts)，`en` 会按 `zh` 的键集合做类型检查，缺失键会直接编译报错。
- `useT()` 返回 `t(key, vars)` 与当前语言；`useGames()` / `useGame(id)` 返回本地化后的游戏元数据。
- 桌面端顶部栏提供紧凑的 `中 / EN` 切换，**设置 → 语言** 提供完整选择器；选择会持久化到 `AppSettings.locale`，首次启动按浏览器语言自动推断。
- 游戏元数据、计分单位、1080×1440 海报渲染、分享文案、Mock 钱包 / 邀请提示与时间格式化均已按语言适配。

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
