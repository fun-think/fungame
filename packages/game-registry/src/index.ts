import type { GameCategoryId, GameMeta, Locale } from "@fungame/shared-types";
import { GAME_CATEGORIES } from "@fungame/shared-types";
import { GAME_EN, localizeGameMeta } from "./locales";

export { GAME_EN, localizeGameMeta } from "./locales";
export type { GameTranslation } from "./locales";

const screenshots = (id: string) => [`screenshots/${id}-1.jpg`, `screenshots/${id}-2.jpg`];

export const GAMES: GameMeta[] = [
  {
    id: "3dball",
    title: "3D 滚球闯关",
    subtitle: "Roll & Roll",
    categories: ["arcade"],
    tags: ["3D", "物理", "闯关", "手柄"],
    accent: "#38bdf8",
    accent2: "#6366f1",
    cover: "covers/3dball.jpg",
    screenshots: screenshots("3dball"),
    description:
      "操控一颗物理小球，在悬浮平台与机关间滚动跳跃，收集金币冲向终点；一不留神就会跌入深渊。",
    howToPlay:
      "WASD / 方向键控制滚动，空格跳跃，Shift 加速，拖拽鼠标旋转视角；支持手柄。收集金币并保持平衡，别掉下去。",
    input: ["keyboard", "mouse", "gamepad"],
    orientation: "landscape",
    scoring: { type: "high", unit: "金币", better: "higher" },
    entry: "games/3dball/index.html",
    adPlacements: ["revive", "coins"],
    supportsPause: false,
    rating: 4.5,
    heat: 780,
    sortWeight: 55,
    version: "1.0.0",
    online: true,
  },
  {
    id: "bird",
    title: "弹弓小鸟 3D",
    subtitle: "Slingshot Birds 3D",
    categories: ["arcade"],
    tags: ["物理", "弹射", "闯关"],
    accent: "#f97316",
    accent2: "#ef4444",
    cover: "covers/bird.jpg",
    screenshots: screenshots("bird"),
    description:
      "弹弓物理 3D：拖拽瞄准、松手发射，用有限的小鸟击垮木石玻璃建筑，击倒所有野猪。3 个关卡、真实的物理坍塌与连锁得分。",
    howToPlay:
      "按住小鸟向后拖拽调整角度与力度，松手发射；击碎方块 +500、消灭野猪 +5000，过关剩余小鸟每只 +10000。",
    input: ["mouse", "touch"],
    orientation: "landscape",
    scoring: { type: "high", unit: "分", better: "higher" },
    entry: "games/bird/index.html",
    adPlacements: ["extra", "coins"],
    supportsPause: false,
    featured: true,
    rating: 4.8,
    heat: 1320,
    sortWeight: 96,
    version: "1.0.0",
    online: true,
  },
  {
    id: "cube",
    title: "CUBEFALL · 3D 魔方",
    subtitle: "3D 魔方速拧",
    categories: ["puzzle"],
    tags: ["3D", "魔方", "计时"],
    accent: "#a855f7",
    accent2: "#22d3ee",
    cover: "covers/cube.jpg",
    screenshots: screenshots("cube"),
    description:
      "3D 三阶魔方速拧：打乱后以最快速度复原，键盘转动六个面，也支持屏幕按钮与鼠标拖拽视角。",
    howToPlay:
      "U / D / L / R / F / B 转面（按住 Shift 反向），也可点击屏幕按钮；打乱后用最短时间复原，用时越短排名越高。",
    input: ["keyboard", "mouse"],
    orientation: "any",
    scoring: { type: "low", unit: "秒", better: "lower" },
    entry: "games/cube/index.html",
    legacyStorageKey: "cubefall.best",
    adPlacements: ["coins"],
    supportsPause: false,
    rating: 4.3,
    heat: 420,
    sortWeight: 40,
    version: "1.0.0",
    online: true,
  },
  {
    id: "flappy",
    title: "WINGDASH · 扑翼飞行",
    subtitle: "低多边形飞跃",
    categories: ["arcade"],
    tags: ["3D", "街机", "反应"],
    accent: "#facc15",
    accent2: "#22c55e",
    cover: "covers/flappy.jpg",
    screenshots: screenshots("flappy"),
    description:
      "低多边形风格的 3D 扑翼飞行：拍动翅膀穿越水管，越飞越快，撞管或落地即结束。",
    howToPlay: "点击 / 触屏 / 空格 / ↑ 拍翅，穿过水管间隙得分；P / Esc 暂停，R 重开。",
    input: ["keyboard", "mouse", "touch"],
    orientation: "any",
    scoring: { type: "high", unit: "分", better: "higher" },
    entry: "games/flappy/index.html",
    legacyStorageKey: "flappy3d.best.v1",
    adPlacements: ["revive", "double", "coins"],
    supportsPause: true,
    rating: 4.6,
    heat: 1100,
    sortWeight: 82,
    version: "1.0.0",
    online: true,
  },
  {
    id: "football",
    title: "NEON LEAGUE 霓虹足球",
    subtitle: "俯视 3D 五人制足球",
    categories: ["sports"],
    tags: ["3D", "足球", "体育", "对抗"],
    accent: "#22c55e",
    accent2: "#0ea5e9",
    cover: "covers/football.jpg",
    screenshots: screenshots("football"),
    description:
      "俯视角 3D 五人制足球：操控队员与 AI 进行两分钟一场的霓虹联赛，传球、蓄力射门、冲刺抢断。",
    howToPlay:
      "WASD / 方向键移动，空格蓄力射门 / 抢断，E / J 传球，Shift 冲刺，Esc 暂停，Enter 开球。",
    input: ["keyboard", "mouse"],
    orientation: "landscape",
    scoring: { type: "high", unit: "进球", better: "higher" },
    entry: "games/football/index.html",
    adPlacements: ["coins"],
    supportsPause: true,
    rating: 4.4,
    heat: 640,
    sortWeight: 58,
    version: "1.0.0",
    online: true,
  },
  {
    id: "fps",
    title: "LAST SHIFT · 最后一班",
    subtitle: "第一人称射击",
    categories: ["shooter"],
    tags: ["3D", "FPS", "波次", "肉鸽"],
    accent: "#f43f5e",
    accent2: "#f97316",
    cover: "covers/fps.jpg",
    screenshots: screenshots("fps"),
    description:
      "工业仓库第一人称射击：使用手枪、步枪与霰弹枪抵御 10 波失控机械，第 5、10 波迎战 Boss。支持键鼠与手柄。",
    howToPlay:
      "WASD 移动，鼠标瞄准左键射击、右键瞄准，R 换弹，1 / 2 / 3 切枪，Shift 冲刺，空格跳跃，Esc 暂停。",
    input: ["keyboard", "mouse", "gamepad"],
    orientation: "landscape",
    scoring: { type: "high", unit: "分", better: "higher" },
    entry: "games/fps/index.html",
    adPlacements: ["revive", "double", "coins"],
    supportsPause: true,
    heavy: true,
    desktopRecommended: true,
    rating: 4.7,
    heat: 1500,
    sortWeight: 94,
    version: "1.0.0",
    online: true,
  },
  {
    id: "fruit",
    title: "水果切切乐 3D",
    subtitle: "Fruit Slice",
    categories: ["arcade"],
    tags: ["3D", "切水果", "反应"],
    accent: "#fb7185",
    accent2: "#fbbf24",
    cover: "covers/fruit.jpg",
    screenshots: screenshots("fruit"),
    description:
      "3D 切水果：挥动鼠标或手指切开飞起的水果，连切触发连击加分，小心别切到炸弹。",
    howToPlay:
      "按住并滑动鼠标 / 手指挥刀切水果；漏切水果或切到炸弹会损失生命，3 条命耗尽结束。",
    input: ["mouse", "touch"],
    orientation: "landscape",
    scoring: { type: "high", unit: "分", better: "higher" },
    entry: "games/fruit/index.html",
    legacyStorageKey: "fruit-slice-best-v1",
    adPlacements: ["revive", "double", "coins"],
    supportsPause: false,
    rating: 4.7,
    heat: 1250,
    sortWeight: 84,
    version: "1.0.0",
    online: true,
  },
  {
    id: "game3",
    title: "CUBEFALL 3D 三消",
    subtitle: "立体宝石三消",
    categories: ["puzzle"],
    tags: ["3D", "三消", "闯关", "策略"],
    accent: "#8b5cf6",
    accent2: "#ec4899",
    cover: "covers/game3.jpg",
    screenshots: screenshots("game3"),
    description:
      "N×N×N 立体宝石三消：交换相邻宝石连成一线即可消除并引发连锁，6 个关卡、步数限制与星级评价。",
    howToPlay:
      "鼠标拖拽或点选交换宝石，三个以上同色连成一线即消除；T 切换深度、R 重开、Space 提示，在限定步数内完成目标。",
    input: ["keyboard", "mouse"],
    orientation: "landscape",
    scoring: { type: "high", unit: "分", better: "higher" },
    entry: "games/cube3d/index.html",
    adPlacements: ["extra", "coins"],
    supportsPause: false,
    rating: 4.5,
    heat: 880,
    sortWeight: 70,
    version: "1.0.0",
    online: true,
  },
  {
    id: "horror",
    title: "BLACKWOOD · B3 封锁区",
    subtitle: "第一人称恐怖逃生",
    categories: ["horror"],
    tags: ["3D", "恐怖", "解谜", "第一人称"],
    accent: "#64748b",
    accent2: "#dc2626",
    cover: "covers/horror.jpg",
    screenshots: screenshots("horror"),
    description:
      "废弃地下设施 B3 封锁区：在黑暗中寻找 5 枚保险丝恢复供电，打开电梯逃生，同时躲避在走廊里游荡的怪物。",
    howToPlay:
      "WASD 移动，鼠标观察，Shift 冲刺，C / Ctrl 蹲伏，F 手电，E 交互；找到全部保险丝并通电后乘电梯撤离。",
    input: ["keyboard", "mouse"],
    orientation: "landscape",
    scoring: { type: "progress", unit: "保险丝", better: "higher" },
    entry: "games/horror/index.html",
    adPlacements: ["revive", "coins"],
    supportsPause: false,
    heavy: true,
    desktopRecommended: true,
    rating: 4.6,
    heat: 990,
    sortWeight: 78,
    version: "1.0.0",
    online: true,
  },
  {
    id: "jumper",
    title: "跳一跳 3D",
    subtitle: "Jump Jump",
    categories: ["arcade"],
    tags: ["3D", "休闲", "连击"],
    accent: "#f59e0b",
    accent2: "#fde68a",
    cover: "covers/jumper.jpg",
    screenshots: screenshots("jumper"),
    description:
      "3D 版跳一跳：按住蓄力、松开起跳，跳中平台中心触发完美连击倍率，踩空即坠落。",
    howToPlay:
      "按住鼠标 / 触屏 / 空格蓄力，松开起跳；落在平台正中心可获得完美判定与连击加分。",
    input: ["keyboard", "mouse", "touch"],
    orientation: "any",
    scoring: { type: "high", unit: "分", better: "higher" },
    entry: "games/jumper/index.html",
    adPlacements: ["revive", "double", "coins"],
    supportsPause: false,
    rating: 4.7,
    heat: 1180,
    sortWeight: 86,
    version: "1.0.0",
    online: true,
  },
  {
    id: "match3",
    title: "推推方块 · 3D 消除",
    subtitle: "物理推块消除",
    categories: ["puzzle"],
    tags: ["3D", "物理", "消除", "休闲"],
    accent: "#06b6d4",
    accent2: "#3b82f6",
    cover: "covers/match3.jpg",
    screenshots: screenshots("match3"),
    description:
      "操控小人在 5×5 平台上推动彩色方块，把三个以上同色方块挤到一起即整块消除、新方块不断重生。",
    howToPlay:
      "WASD / 方向键移动，Shift 加速，空格跳跃；推动同色方块连通三个以上即可消除得分。",
    input: ["keyboard"],
    orientation: "landscape",
    scoring: { type: "high", unit: "分", better: "higher" },
    entry: "games/match3/index.html",
    adPlacements: ["coins"],
    supportsPause: false,
    rating: 4.2,
    heat: 360,
    sortWeight: 35,
    version: "1.0.0",
    online: true,
  },
  {
    id: "platformer",
    title: "云端遗迹 · Cubefall",
    subtitle: "3D 平台动作冒险",
    categories: ["action"],
    tags: ["3D", "平台跳跃", "冒险", "手柄"],
    accent: "#38bdf8",
    accent2: "#fbbf24",
    cover: "covers/platformer.jpg",
    screenshots: screenshots("platformer"),
    description:
      "3D 第三人称平台动作冒险：在云端遗迹中奔跑跳跃，收集宝石、拉下机关，推开终点旗门。支持二段跳、冲刺与手柄。",
    howToPlay:
      "WASD 移动，空格跳跃（空中可二段跳），Shift 冲刺，拖拽鼠标 / 滚轮调整视角，E 互动，Esc 暂停。",
    input: ["keyboard", "mouse", "gamepad"],
    orientation: "landscape",
    scoring: { type: "progress", unit: "宝石", better: "higher" },
    entry: "games/platformer/index.html",
    adPlacements: ["revive", "coins"],
    supportsPause: true,
    rating: 4.6,
    heat: 860,
    sortWeight: 66,
    version: "1.0.0",
    online: true,
  },
  {
    id: "poker",
    title: "三人斗地主 · 3D 牌桌",
    subtitle: "3D 牌桌斗地主",
    categories: ["board"],
    tags: ["3D", "扑克", "AI", "休闲"],
    accent: "#d97706",
    accent2: "#7c3aed",
    cover: "covers/poker.jpg",
    screenshots: screenshots("poker"),
    description:
      "俯视 3D 牌桌上的三人斗地主：与两位 AI 对手叫地主、出牌、算倍数，Blender 建模的牌桌与扑克牌实时渲染。",
    howToPlay:
      "点击手牌选牌，Space 出牌，P / Esc 不要，H 提示，R 重开；与两位 AI 对战，先出完手牌者获胜。",
    input: ["keyboard", "mouse"],
    orientation: "landscape",
    scoring: { type: "none", better: "higher" },
    entry: "games/poker/index.html",
    adPlacements: ["coins"],
    supportsPause: false,
    rating: 4.8,
    heat: 1420,
    sortWeight: 92,
    version: "1.0.0",
    online: true,
  },
  {
    id: "racing",
    title: "极速环道 · 3D 赛车",
    subtitle: "3 圈环道竞速",
    categories: ["sports"],
    tags: ["3D", "赛车", "竞速", "手柄"],
    accent: "#e11d48",
    accent2: "#f59e0b",
    cover: "covers/racing.jpg",
    screenshots: screenshots("racing"),
    description:
      "第三人称 3D 赛车：与两名 AI 在环道上进行 3 圈竞速，氮气加速、手刹漂移，刷新你的最快圈速。",
    howToPlay:
      "W / ↑ 加速，S / ↓ 刹车，A / D 转向，空格手刹漂移，Shift 氮气，Enter 开始，R 重开；支持手柄。",
    input: ["keyboard", "mouse", "gamepad"],
    orientation: "landscape",
    scoring: { type: "low", unit: "秒", better: "lower" },
    entry: "games/racing/index.html",
    adPlacements: ["extra", "coins"],
    supportsPause: false,
    heavy: true,
    rating: 4.5,
    heat: 1020,
    sortWeight: 75,
    version: "1.0.0",
    online: true,
  },
  {
    id: "runner",
    title: "霓虹跑酷",
    subtitle: "Neon Runner",
    categories: ["arcade"],
    tags: ["3D", "跑酷", "无尽", "触屏"],
    accent: "#ec4899",
    accent2: "#8b5cf6",
    cover: "covers/runner.jpg",
    screenshots: screenshots("runner"),
    description:
      "三车道 3D 无尽跑酷：在霓虹都市中变道、跳跃、翻滚躲避障碍，跑得越远、金币越多分数越高。",
    howToPlay:
      "← → / A D 变道，空格 / ↑ 跳跃，↓ 翻滚，Enter 开始；触屏可滑动操作。",
    input: ["keyboard", "touch"],
    orientation: "landscape",
    scoring: { type: "high", unit: "分", better: "higher" },
    entry: "games/runner/index.html",
    legacyStorageKey: "neon-runner-best",
    adPlacements: ["revive", "double", "coins"],
    supportsPause: false,
    rating: 4.5,
    heat: 930,
    sortWeight: 68,
    version: "1.0.0",
    online: true,
  },
  {
    id: "slide",
    title: "SKYSLIDE · 云端滑梯",
    subtitle: "空中滑道竞速",
    categories: ["sports"],
    tags: ["3D", "滑道", "竞速", "风景"],
    accent: "#38bdf8",
    accent2: "#f472b6",
    cover: "covers/slide.jpg",
    screenshots: screenshots("slide"),
    description:
      "坐在玻璃球里从云端沿糖果色滑道俯冲，在断开的滑道尽头起跳、空中转向，把落点压进下一段滑道凹槽。12 段赛道。",
    howToPlay:
      "A / D 转向，空格起跳，W / S 俯冲拉平，Shift 收身，C 切视角，P 暂停，R 重开；触屏有方向与跳跃按钮。",
    input: ["keyboard", "mouse", "touch"],
    orientation: "landscape",
    scoring: { type: "high", unit: "分", better: "higher" },
    entry: "games/slide/index.html",
    legacyStorageKey: "skyslide.best",
    adPlacements: ["revive", "double", "coins"],
    supportsPause: true,
    rating: 4.7,
    heat: 1120,
    sortWeight: 80,
    version: "1.0.0",
    online: true,
  },
  {
    id: "snake",
    title: "3D 贪吃蛇",
    subtitle: "经典重生",
    categories: ["arcade"],
    tags: ["3D", "经典", "休闲"],
    accent: "#22c55e",
    accent2: "#84cc16",
    cover: "covers/snake.jpg",
    screenshots: screenshots("snake"),
    description:
      "经典贪吃蛇 3D 版：在斜俯视棋盘上控制圆润的卡通小蛇吃掉果实不断变长，撞墙或撞到自己即结束。",
    howToPlay:
      "方向键 / WASD 移动，空格 / Enter 开始或暂停，P / Esc 暂停，拖拽鼠标旋转视角；每吃一个果实得 1 分并加速。",
    input: ["keyboard", "mouse"],
    orientation: "any",
    scoring: { type: "high", unit: "分", better: "higher" },
    entry: "games/snake/index.html",
    legacyStorageKey: "snake3d.best",
    adPlacements: ["revive", "double", "coins"],
    supportsPause: true,
    rating: 4.6,
    heat: 1050,
    sortWeight: 76,
    version: "1.0.0",
    online: true,
  },
  {
    id: "snooker",
    title: "8 球台球",
    subtitle: "3D 台球对战",
    categories: ["sports"],
    tags: ["3D", "台球", "AI", "双人"],
    accent: "#16a34a",
    accent2: "#92400e",
    cover: "covers/snooker.jpg",
    screenshots: screenshots("snooker"),
    description:
      "固定俯视 9 尺球台的美式 8 球：鼠标瞄准拖拽蓄力击球，可与三档难度的 AI 对战或本地双人切磋。",
    howToPlay:
      "移动鼠标瞄准，按住左键拖拽蓄力、松开出杆，Esc 取消；犯规后点击放置母球。",
    input: ["keyboard", "mouse"],
    orientation: "landscape",
    scoring: { type: "none", better: "higher" },
    entry: "games/snooker/index.html",
    adPlacements: ["coins"],
    supportsPause: false,
    rating: 4.6,
    heat: 760,
    sortWeight: 56,
    version: "1.0.0",
    online: true,
  },
  {
    id: "tetris",
    title: "CUBEFALL · 3D 方块坠落",
    subtitle: "3D 方块堆叠",
    categories: ["puzzle"],
    tags: ["3D", "方块", "经典", "触屏"],
    accent: "#a855f7",
    accent2: "#38bdf8",
    cover: "covers/tetris.jpg",
    screenshots: screenshots("tetris"),
    description:
      "固定透视 3D 棋盘上的方块堆叠：移动、旋转、暂存与硬降，消行升级提速，挑战最高分。",
    howToPlay:
      "← → 移动，↑ / X 顺时针旋转，Z / Ctrl 逆时针，↓ 软降，空格硬降，C / Shift 暂存，P / Esc 暂停，R 重开；支持触屏按钮。",
    input: ["keyboard", "touch"],
    orientation: "landscape",
    scoring: { type: "high", unit: "分", better: "higher" },
    entry: "games/tetris/index.html",
    adPlacements: ["coins"],
    supportsPause: true,
    rating: 4.7,
    heat: 1210,
    sortWeight: 88,
    version: "1.0.0",
    online: true,
  },
  {
    id: "topdown",
    title: "NEON HORDE · 霓虹割草",
    subtitle: "俯视 3D 割草肉鸽",
    categories: ["action"],
    tags: ["3D", "肉鸽", "割草", "触屏"],
    accent: "#d946ef",
    accent2: "#06b6d4",
    cover: "covers/topdown.jpg",
    screenshots: screenshots("topdown"),
    description:
      "霓虹废土上的割草肉鸽：自动开火，在 5 分钟内撑过一波比一波更密的机械兽潮，升级武器与被动模块，定时挑战 Boss。",
    howToPlay:
      "WASD / 方向键移动，自动攻击，Space / Shift 冲刺，升级时按 1 / 2 / 3 选择强化，Esc 暂停；支持虚拟摇杆。",
    input: ["keyboard", "touch"],
    orientation: "landscape",
    scoring: { type: "high", unit: "分", better: "higher" },
    entry: "games/topdown/index.html",
    legacyStorageKey: "neon-horde-best",
    adPlacements: ["revive", "double", "coins"],
    supportsPause: true,
    heavy: true,
    featured: true,
    rating: 4.8,
    heat: 1560,
    sortWeight: 98,
    version: "1.0.0",
    online: true,
  },
  {
    id: "tps",
    title: "DEAD ESTATE · 废弃别墅射击",
    subtitle: "3D 第三人称射击",
    categories: ["shooter"],
    tags: ["3D", "TPS", "射击", "波次"],
    accent: "#d0a24a",
    accent2: "#8a4b3a",
    cover: "covers/tps.jpg",
    screenshots: screenshots("tps"),
    description:
      "废弃独立别墅第三人称射击：从门廊突入月夜老宅，穿过客厅、厨房、书房与荒草丛生的后院，持枪与近战对抗一波波敌人，闪避、格挡、蹲伏与换枪，清剿所有波次。",
    howToPlay:
      "WASD 移动，鼠标瞄准左键射击、右键格挡，F 近战，V 闪避，C 蹲伏，1 / 2 换枪，Shift 冲刺，空格跳跃，R 换弹，Esc 暂停。",
    input: ["keyboard", "mouse", "gamepad"],
    orientation: "landscape",
    scoring: { type: "high", unit: "分", better: "higher" },
    entry: "games/tps/index.html",
    adPlacements: ["revive", "double", "coins"],
    supportsPause: true,
    heavy: true,
    desktopRecommended: true,
    rating: 4.6,
    heat: 1380,
    sortWeight: 90,
    version: "1.0.0",
    online: true,
  },
  {
    id: "zombie",
    title: "植物守卫战",
    subtitle: "3D 草坪塔防",
    categories: ["action"],
    tags: ["3D", "塔防", "策略", "关卡"],
    accent: "#84cc16",
    accent2: "#7c3aed",
    cover: "covers/zombie.jpg",
    screenshots: screenshots("zombie"),
    description:
      "3D 草坪塔防：收集阳光、部署各式植物与炮台，守住 9×5 草坪，抵御一波波僵尸进攻，共 4 关。",
    howToPlay:
      "点击卡片选择植物与草坪格子放置，点击收集阳光，数字键 1-9 选卡，Space 暂停，Esc 取消选择；别让僵尸越过房屋。",
    input: ["mouse", "keyboard"],
    orientation: "landscape",
    scoring: { type: "progress", unit: "关", better: "higher" },
    entry: "games/zombie/index.html",
    adPlacements: ["extra", "coins"],
    supportsPause: true,
    heavy: true,
    featured: true,
    rating: 4.8,
    heat: 1600,
    sortWeight: 99,
    version: "1.0.0",
    online: true,
  },
];

export const GAME_BY_ID: Record<string, GameMeta> = Object.fromEntries(
  GAMES.map((game) => [game.id, game]),
);

export function getGame(id: string | undefined | null): GameMeta | undefined {
  if (!id) return undefined;
  return GAME_BY_ID[id];
}

export function requireGame(id: string): GameMeta {
  const game = getGame(id);
  if (!game) throw new Error(`未找到游戏: ${id}`);
  return game;
}

export function getCategoryName(id: GameCategoryId, locale: Locale = "zh"): string {
  const category = GAME_CATEGORIES.find((c) => c.id === id);
  if (!category) return id;
  return locale === "en" ? category.nameEn : category.name;
}

export function getGameCategories(meta: GameMeta, locale: Locale = "zh"): string[] {
  return meta.categories.map((c) => getCategoryName(c, locale));
}

/** 返回本地化后的游戏元数据副本；中文直接返回原对象 */
export function localizeGame(meta: GameMeta, locale: Locale = "zh"): GameMeta {
  return localizeGameMeta(meta, locale);
}

/** 返回本地化后的全部游戏列表 */
export function localizeGames(locale: Locale = "zh"): GameMeta[] {
  if (locale !== "en") return GAMES;
  return GAMES.map((game) => localizeGameMeta(game, locale));
}

/** 所有出现过的标签（去重，保持出现顺序） */
export const ALL_TAGS: string[] = Array.from(new Set(GAMES.flatMap((g) => g.tags)));

/** 按游戏元数据格式化分数；中文/英文使用各自的单位与「秒」写法 */
export function formatScoreValue(meta: GameMeta, value: number, locale: Locale = "zh"): string {
  if (!Number.isFinite(value)) return "—";
  if (meta.scoring.type === "none") return "—";
  const rawUnit = meta.scoring.unit;
  const isSeconds = rawUnit === "秒" || rawUnit === "s";
  const unit = locale === "en" ? (isSeconds ? "s" : (GAME_EN[meta.id]?.unit ?? rawUnit)) : rawUnit;
  if (isSeconds) {
    const seconds = value >= 1000 ? value / 1000 : value;
    return locale === "en" ? `${seconds.toFixed(2)} s` : `${seconds.toFixed(2)} 秒`;
  }
  const rounded = Number.isInteger(value) ? String(value) : value.toFixed(1);
  return unit ? `${rounded} ${unit}` : rounded;
}

export function isBetterScore(meta: GameMeta, next: number, prev: number | undefined): boolean {
  if (meta.scoring.type === "none") return false;
  if (prev === undefined || !Number.isFinite(prev)) return next > 0;
  return meta.scoring.better === "lower" ? next < prev : next > prev;
}