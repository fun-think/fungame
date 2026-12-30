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
    id: "clover",
    title: "四叶草奇旅 · CLOVER QUEST",
    subtitle: "3D 卡通横版动作冒险",
    categories: ["action"],
    tags: ["3D", "平台跳跃", "横版", "冒险", "卡通", "触屏"],
    accent: "#52b84a",
    accent2: "#f5b83d",
    cover: "covers/clover.jpg",
    screenshots: screenshots("clover"),
    description:
      "操控绿帽小冒险家豆丁穿越风铃原野的三座舞台：在青草坡、落日溪谷与星灯山丘上奔跑跳跃，踩扁芽芽怪、踢飞铁壳虫，顶问号砖、啃星苹果变大、摇星铃无敌，最后冲向终点方格旗。",
    howToPlay:
      "A / D 或方向键移动，空格 / W / ↑ 跳跃（按住跳得更高），Shift 奔跑；从上方踩敌人，撞铁壳虫的壳可以把它踢飞清场，刺刺球踩不得；顶问号砖拿金币与道具，踩弹簧弹上高台。Esc / P 暂停，M 静音；支持手柄与触屏。",
    input: ["keyboard", "gamepad", "touch"],
    orientation: "landscape",
    scoring: { type: "high", unit: "分", better: "higher" },
    entry: "games/clover/index.html",
    adPlacements: ["revive", "coins"],
    supportsPause: true,
    featured: true,
    rating: 4.7,
    heat: 1260,
    sortWeight: 97,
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
    title: "归位小屋 · 3D 收纳三消",
    subtitle: "3D 房间收纳三消",
    categories: ["puzzle"],
    tags: ["3D", "收纳", "三消", "休闲"],
    accent: "#e8734a",
    accent2: "#e7b24c",
    cover: "covers/match3.jpg",
    screenshots: screenshots("match3"),
    description:
      "卧室、厨房、客厅一团乱麻！点击最上层可拿取的物品收进 7 格收纳盒，同类凑齐 3 件自动归位消除；被压住的物品要先挪开上面的才能收纳。依次整理三间小屋即可通关。",
    howToPlay:
      "点击 / 轻触没有被压住的物品放入收纳盒，同类物品相邻归组，凑满 3 件自动消除并得分；5 秒内连续消除可叠加连击倍率（最高 ×5）。收纳盒放满 7 格且无法消除即失败；依次通过卧室、厨房、客厅。Esc 暂停，M 静音。",
    input: ["mouse", "touch"],
    orientation: "landscape",
    scoring: { type: "high", unit: "分", better: "higher" },
    entry: "games/match3/index.html",
    adPlacements: ["coins"],
    supportsPause: true,
    rating: 4.2,
    heat: 360,
    sortWeight: 35,
    version: "2.0.0",
    online: true,
  },
  {
    id: "mole",
    title: "锤锤地鼠 · WHACK-A-MOLE 3D",
    subtitle: "3D 卡通打地鼠",
    categories: ["arcade"],
    tags: ["3D", "打地鼠", "街机", "反应", "休闲", "触屏", "手柄"],
    accent: "#f08a24",
    accent2: "#6fc24a",
    cover: "covers/mole.jpg",
    screenshots: screenshots("mole"),
    description:
      "举起刻着金星的大木槌，守好九宫格花圃：地鼠一冒头就敲下去，追着金冠地鼠加时，把铁盔地鼠的钢盔敲飞，千万别碰冒火花的炸弹。连击升倍，攒满星锤还能发动 6 秒自动敲击的星锤狂热，60 秒冲刺最高分。",
    howToPlay:
      "鼠标移到地洞瞄准、左键敲锤（触屏直接点地洞）；Q W E / A S D / Z X C 或数字键 1–9 直接敲对应洞口，方向键移光标 + 空格敲锤。星锤充满后按 F / 右键 / 点 HUD 按钮发动。Esc / P 暂停，M 静音；支持手柄（摇杆或十字键选洞、A 敲锤、X 狂热、Start 暂停）。",
    input: ["mouse", "keyboard", "touch", "gamepad"],
    orientation: "landscape",
    scoring: { type: "high", unit: "分", better: "higher" },
    entry: "games/mole/index.html",
    adPlacements: ["revive", "coins"],
    supportsPause: true,
    rating: 4.6,
    heat: 1180,
    sortWeight: 92,
    version: "1.0.0",
    online: true,
  },
  {
    id: "rhythm",
    title: "节奏星球 · RHYTHM PLANET 3D",
    subtitle: "3D 太空演唱会音乐节奏",
    categories: ["arcade"],
    tags: ["3D", "音游", "节奏", "音乐", "街机", "触屏", "手柄"],
    accent: "#b07cff",
    accent2: "#35e0ff",
    cover: "covers/rhythm.jpg",
    screenshots: screenshots("rhythm"),
    description:
      "登上星环舞台，和四只动物乐手一起开一场 60 秒的太空演唱会！四轨音阶上的音符随节拍落下：敲击、按住长条、顺着滑动链横扫，乐句重音响起时打响星拍。命中攒能量、连击不断档，能量满格进入 8 秒 FEVER 双倍得分——三首原创曲目、普通 / 困难六张谱面，向 S+ 评级发起冲击。",
    howToPlay:
      "D F J K 敲击四条轨道（鼓手 / 贝斯 / 键盘 / 吉他），长条音符按住到光条结束，滑动链沿菱形依次按下对应轨道；乐句重音时按空格打响星拍。触屏 / 鼠标在轨道区点按并按住拖动，或点右下角星拍按钮。Esc / P 暂停，M 静音；手柄 A B X Y 对应四轨、LB / RB 星拍、Start 暂停。能量归零演出中断，结算按准确率给出 S+ 至 D 评级。",
    input: ["keyboard", "mouse", "touch", "gamepad"],
    orientation: "landscape",
    scoring: { type: "high", unit: "分", better: "higher" },
    entry: "games/rhythm/index.html",
    adPlacements: ["revive", "coins"],
    supportsPause: true,
    rating: 4.7,
    heat: 960,
    sortWeight: 94,
    version: "1.0.0",
    online: true,
  },
  {
    id: "relic",
    title: "琳琅宝阁 · RELIC LINK 3D",
    subtitle: "3D 国风珍宝连连看",
    categories: ["puzzle"],
    tags: ["3D", "连连看", "益智", "国风", "休闲", "触屏", "手柄"],
    accent: "#f5c862",
    accent2: "#35c79a",
    cover: "covers/relic.jpg",
    screenshots: screenshots("relic"),
    description:
      "月夜云上宝阁，玉案陈列十种 3D 奇珍。点选两枚相同珍宝，用最多两次转弯的流光连线将它们消除——连线还能沿青玉走道绕过棋盘外圈。三座阁楼层层闯关：限时倒计时、5 秒连击倍率（最高 ×3）、锦囊提示与重排，清空听雨轩、藏珍阁、摘星楼，向 S 级「琳琅宗师」发起冲击。",
    howToPlay:
      "鼠标或触屏点选两枚相同珍宝；方向键 / 手柄移动光标，Enter / 空格 / A 选中。H 或 HUD 按钮提示，S 重排剩余珍宝，Esc / P 暂停，M 静音。连线最多拐两个弯，可绕棋盘外侧青玉走道；5 秒内连续消除提升连击倍率（×1.5 → ×2 → ×2.5 → ×3）。三座阁楼全部清空即通关，时间耗尽则止步当前阁楼。",
    input: ["mouse", "keyboard", "touch", "gamepad"],
    orientation: "landscape",
    scoring: { type: "high", unit: "分", better: "higher" },
    entry: "games/relic/index.html",
    adPlacements: ["revive", "coins"],
    supportsPause: true,
    rating: 4.7,
    heat: 1020,
    sortWeight: 93,
    version: "1.0.0",
    online: true,
  },
  {
    id: "rift",
    title: "裂隙突袭 · RIFT RAID 3D",
    subtitle: "第一/三人称 Roguelike 射击",
    categories: ["shooter"],
    tags: ["3D", "射击", "Roguelike", "FPS", "TPS", "科幻", "Boss 战", "芯片构筑"],
    accent: "#5ee7ff",
    accent2: "#ffb454",
    cover: "covers/rift.jpg",
    screenshots: screenshots("rift"),
    description:
      "第一 / 第三人称随时切换的科幻 Roguelike 射击：连闯三层回廊（每层 6 个分支房间——战斗、精英、补给、商店、事件、休整、首领），清场后三选一芯片搭出流派，在补给站 / 商店获取带稀有度（普通 / 稀有 / 史诗 / 传说）与词缀（疾速、贯穿、爆裂弹、汲血弹……）的武器，用合金购买芯片与修复，迎战哨兵、收割者与裂隙主脑三位二阶段首领。3 档难度、核心永久强化与广告复活；6 种敌人机体使用 19 骨骼蒙皮 GLB 与骨骼动画剪辑（待机 / 移动 / 攻击 / 倒地），浮游炮与自爆虫为程序化动作。支持键鼠、手柄与触屏。",
    howToPlay:
      "WASD 移动，鼠标控制视角，左键射击、右键瞄准，R 换弹，Shift 冲刺（带无敌帧），空格跳跃，Q / 滚轮切换主副武器，E 在武器台拾取或购买，V 随时切换第一 / 第三人称，1 / 2 / 3 选择芯片或事件选项，Enter 进入下一层，Esc / P 暂停，M 静音。手柄：左摇杆移动、右摇杆视角、RT 射击、LT 瞄准、A 跳、B 冲刺、X 换弹、Y 切枪、RB 互动、LB 切视角、Start 暂停，十字键选择芯片 / 事件；触屏设备自动显示虚拟摇杆与动作键。爆头双倍伤害并额外加分；清空房间后走进传送门选择下一间；用合金在商店消费，结算获得核心解锁永久强化与更高难度。被击倒则失败（每局可看广告复活一次）。",
    input: ["keyboard", "mouse", "gamepad", "touch"],
    orientation: "landscape",
    scoring: { type: "high", unit: "分", better: "higher" },
    entry: "games/rift/index.html",
    adPlacements: ["revive", "coins"],
    supportsPause: true,
    desktopRecommended: true,
    rating: 4.7,
    heat: 1180,
    sortWeight: 94,
    version: "0.1.0",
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
    id: "splash",
    title: "浪花滑道 · SPLASH RUSH 3D",
    subtitle: "3D 水上乐园滑道跑酷",
    categories: ["arcade"],
    tags: ["3D", "跑酷", "无尽", "水上乐园", "触屏", "手柄"],
    accent: "#ff9b42",
    accent2: "#2bc4e8",
    cover: "covers/splash.jpg",
    screenshots: screenshots("splash"),
    description:
      "带着冲浪板的企鹅从彩虹水滑道俯冲而下！顺着蜿蜒下坡的弯道大滑梯靠重力一路下滑：陡坡加速、缓坡减速，左右变道绕开红白浮标，起跳越过翻滚的圆环与条纹路障，收集金色海星叠高连击倍率，接住戴墨镜的幸运金鸭补回一颗爱心。速度冲上 18 / 22.5 / 28 m/s 依次进入「激流勇进」「狂涛骇浪」「怒海飞驰」。",
    howToPlay:
      "← → / A D 左右变道，空格 / ↑ / W 起跳（空中按下可缓冲落地连跳）；鼠标点击或触屏轻点 / 上滑起跳，左右拖动 / 滑动变道。撞上浮标、圆环或路障损失 1 颗爱心，3 颗心用完本局结束，受击后 1.5 秒无敌。连续吃海星 3 / 6 / 10 / 15 连击把倍率抬到 ×1.5 / ×2 / ×2.5 / ×3，2.8 秒内没接到下一颗就断连。Esc / P 暂停，M 静音；手柄左摇杆 / 十字键变道、A 起跳、Start 暂停。",
    input: ["keyboard", "mouse", "touch", "gamepad"],
    orientation: "landscape",
    scoring: { type: "high", unit: "分", better: "higher" },
    entry: "games/splash/index.html",
    adPlacements: ["revive", "coins"],
    supportsPause: true,
    rating: 4.7,
    heat: 1040,
    sortWeight: 91,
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
    title: "星野大割草 · MOWSTAR 3D",
    subtitle: "2.5D 俯视爽感割草",
    categories: ["action"],
    tags: ["3D", "割草", "肉鸽", "动作", "解压", "Boss 战", "手柄", "触屏"],
    accent: "#a3e635",
    accent2: "#22d3ee",
    cover: "covers/topdown.jpg",
    screenshots: screenshots("topdown"),
    description:
      "黄昏星野花园里的 2.5D 俯视解压割草：驾驶星割机，四件武器全自动开火——回旋月刃绕身切割、星能飞弹追踪贯穿、震地新星与流星火雨轮番轰炸；冲刺穿潮、攒满星能一键星爆清屏。升级三选一构筑流派，四分钟迎战吞星大王与它的星蚀形态，连击倍率最高 ×5，向最高分发起冲击。",
    howToPlay:
      "WASD / 方向键移动，武器全自动开火；空格 / Shift / 右键冲刺（带无敌帧并撞伤敌群），E / F / Q 释放充能满的星爆清屏，升级时按 1 / 2 / 3 或点击卡牌三选一，Esc / P 暂停，M 静音。手柄：左摇杆移动、A 星爆、B 冲刺、Start 暂停；触屏自动启用左侧虚拟摇杆与冲刺 / 星爆按钮。",
    input: ["keyboard", "mouse", "touch", "gamepad"],
    orientation: "landscape",
    scoring: { type: "high", unit: "分", better: "higher" },
    entry: "games/topdown/index.html",
    adPlacements: ["revive", "coins"],
    supportsPause: true,
    featured: true,
    rating: 4.8,
    heat: 1580,
    sortWeight: 97,
    version: "1.0.0",
    online: true,
  },
  {
    id: "fighter",
    title: "焰雷对决 · BLAZE & THUNDER 3D",
    subtitle: "3D 街机格斗 · 宿命对决",
    categories: ["action"],
    tags: ["3D", "格斗", "街机", "对战", "必杀技", "双人", "AI", "手柄", "触屏"],
    accent: "#ff6a1f",
    accent2: "#35d6ff",
    cover: "covers/fighter.jpg",
    screenshots: screenshots("fighter"),
    description:
      "黄昏龙港擂台上的 3D 街机格斗：烈焰拳豪「凌焰」对决惊雷腿姬「苍雷」。轻拳、重拳、腿法自由连段并取消成必杀——烈焰掌 / 苍雷破、无敌对空升龙、下段扫堂腿与跳踢，攒满气槽释放带切入特写的超必杀连打。下段需蹲防、跳踢需站防、气功波可对撞；三档 AI 或本地双人、手柄与触屏，三局两胜制霸擂台。",
    howToPlay:
      "A / D 移动，W 跳跃，S 下蹲，J / K / L 轻拳 / 重拳 / 腿法（下蹲时分别为下段刺拳 / 升龙拳 / 扫堂腿），空格 气功波（25 气）、U 升龙破（25 气，起手无敌）、I 超必杀（100 气），Shift 或向后拉防御、下蹲防御挡下段；双击方向冲刺。轻拳命中后可取消成重拳 / 腿法，再取消成必杀或超必杀。Esc / P 暂停，M 静音。本地双人：P2 使用方向键 + 小键盘 1 / 2 / 3 拳脚、5 气功、4 升龙、6 超杀、0 防御；也支持手柄与触屏虚拟按键。",
    input: ["keyboard", "mouse", "touch", "gamepad"],
    orientation: "landscape",
    scoring: { type: "high", unit: "分", better: "higher" },
    entry: "games/fighter/index.html",
    adPlacements: ["coins"],
    supportsPause: true,
    heavy: true,
    featured: true,
    rating: 4.8,
    heat: 1660,
    sortWeight: 98,
    version: "1.0.0",
    online: true,
  },
  {
    id: "xiangqi",
    title: "楚河汉界 · 3D 中国象棋",
    subtitle: "3D 中国象棋 · 人机对弈",
    categories: ["board"],
    tags: ["3D", "中国象棋", "AI", "双人", "触屏"],
    accent: "#b32622",
    accent2: "#d6ad68",
    cover: "covers/xiangqi.jpg",
    screenshots: screenshots("xiangqi"),
    description:
      "月夜棋轩里的 3D 中国象棋：紫檀棋案、黄花梨棋盘与精雕木子，与三档棋力的 AI 对弈或同屏双人切磋，支持执红 / 执黑、悔棋、锦囊提示与完整象棋规则。",
    howToPlay:
      "点击己方棋子再点金色落点落子（吃子位有朱红准星）；右键拖动旋转视角，滚轮缩放；U 悔棋，H 锦囊，C 重置视角，Esc 暂停；支持触屏。",
    input: ["keyboard", "mouse", "touch"],
    orientation: "any",
    scoring: { type: "none", better: "higher" },
    entry: "games/xiangqi/index.html",
    adPlacements: ["coins"],
    supportsPause: true,
    featured: true,
    rating: 4.8,
    heat: 1480,
    sortWeight: 95,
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