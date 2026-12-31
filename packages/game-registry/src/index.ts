import type { GameCategoryId, GameMeta, Locale } from "@fungame/shared-types";
import { GAME_CATEGORIES } from "@fungame/shared-types";
import { GAME_EN, localizeGameMeta } from "./locales";

export { GAME_EN, localizeGameMeta } from "./locales";
export type { GameTranslation } from "./locales";

const screenshots = (id: string) => [`screenshots/${id}-1.jpg`, `screenshots/${id}-2.jpg`];

export const GAMES: GameMeta[] = [
  {
    id: "3dball",
    title: "滚球奇旅",
    subtitle: "3D 物理滚球闯关",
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
    title: "弹弓小鸟",
    subtitle: "3D 物理弹射破坏",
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
    title: "四叶草奇旅",
    subtitle: "3D 卡通横版冒险",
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
    title: "扑翼飞行",
    subtitle: "低多边形 3D 飞跃挑战",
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
    title: "水果切切乐",
    subtitle: "3D 切水果连击挑战",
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
    title: "跳跳方块",
    subtitle: "3D 蓄力跳跃挑战",
    categories: ["arcade"],
    tags: ["3D", "休闲", "连击"],
    accent: "#f59e0b",
    accent2: "#fde68a",
    cover: "covers/jumper.jpg",
    screenshots: screenshots("jumper"),
    description:
      "3D 蓄力跳跃：按住蓄力、松开起跳，跳中平台中心触发完美连击倍率，踩空即坠落。",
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
    title: "归位小屋",
    subtitle: "3D 收纳三消",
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
    title: "锤锤地鼠",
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
    title: "节奏星球",
    subtitle: "3D 太空演唱会音游",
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
    title: "琳琅宝阁",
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
    id: "snake",
    title: "方块贪吃蛇",
    subtitle: "3D 经典街机",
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
    title: "浪花滑道",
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
    title: "方块坠落",
    subtitle: "3D 固定视角方块堆叠",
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
    title: "星野大割草",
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
    title: "焰雷对决",
    subtitle: "3D 街机格斗",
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
    title: "楚河汉界",
    subtitle: "3D 中国象棋对弈",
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
  {
    id: "doudizhu",
    title: "茶馆斗地主",
    subtitle: "3D 牌桌经典斗地主",
    categories: ["board"],
    tags: ["3D", "斗地主", "棋牌", "扑克", "AI", "叫地主", "休闲", "触屏"],
    accent: "#d93a2b",
    accent2: "#f2c14e",
    cover: "covers/doudizhu.jpg",
    screenshots: screenshots("doudizhu"),
    description:
      "灯笼高挂的欢乐茶馆里，3D 牌桌、阿福与小翠两位牌友已就座：叫分抢地主、三张底牌、完整斗地主牌型（顺子、连对、飞机、四带二、炸弹与王炸）。三档牌力 AI 会拆牌、配合、记牌控场；炸弹王炸与春天反春层层翻倍，单局最高赢豆登上排行榜。",
    howToPlay:
      "叫分阶段点击 1 / 2 / 3 分或不叫（键盘 0–3），3 分直接成为地主；出牌时点击手牌选中或取消，再点「出牌」「不出」，拿不准就点「提示」循环推荐牌型；Enter 出牌、空格提示、Q 不出、Esc 暂停、M 静音。地主先出牌，跟牌必须同牌型、同张数且更大，炸弹压普通牌型、王炸最大；两家连续不出后由最后出牌者重新领出。可以随时点「托管」让 AI 代打。",
    input: ["mouse", "keyboard", "touch"],
    orientation: "landscape",
    scoring: { type: "high", unit: "欢乐豆", better: "higher" },
    entry: "games/doudizhu/index.html",
    adPlacements: ["coins"],
    supportsPause: true,
    featured: true,
    rating: 4.8,
    heat: 1620,
    sortWeight: 96,
    version: "1.0.0",
    online: true,
  },
  {
    id: "kart",
    title: "星环飞车",
    subtitle: "3D 反重力卡丁车大奖赛",
    categories: ["sports"],
    tags: ["3D", "竞速", "卡丁车", "反重力", "道具赛", "漂移", "大奖赛", "AI", "触屏"],
    accent: "#ff5a36",
    accent2: "#35e6ff",
    cover: "covers/kart.jpg",
    screenshots: screenshots("kart"),
    description:
      "驾驶卡丁车驰骋 16 条主题赛道：青柠、烈焰、星环、彩虹四座奖杯串联草原、熔岩、冰原、霓虹都市、云端、深海、星港与彩虹之路。弯道漂移攒出蓝 / 橙 / 紫三档 mini-turbo 涡轮，冲天跳台展开滑翔翼做 360° 特技，反重力区轮毂悬浮过弯还能碰出旋转加速；9 种道具（涡轮菇、三连涡轮、追踪飞弹、弹力飞盘、果冻陷阱、无敌星、闪电风暴、超级喇叭、陨石追击）按名次加权掉落，8 位属性各异的动物车手与三档引擎（50 / 100 / 150cc）陪你跑完单场竞速或四场积分大奖赛。",
    howToPlay:
      "默认自动油门：A / D 或 ← / → 转向，S / ↓ 刹车，W / ↑ 油门（倒计时结束前一瞬按下可触发火箭起步），弯道中按住空格 / Shift 并转向进入漂移，松开即释放蓝 / 橙 / 紫火涡轮；腾空时按漂移键做特技，落地自动加速；E / F 使用道具，C 复位，Esc / P 暂停，M 静音。手柄与触屏（左侧转向、右侧漂移 / 道具 / 油门 / 刹车）已适配。大奖赛四场名次积分 15·12·10·8·6·4·2·1，完赛得分 = 动作分 + 名次分 × 引擎倍率。",
    input: ["keyboard", "gamepad", "touch"],
    orientation: "landscape",
    scoring: { type: "high", unit: "分", better: "higher" },
    entry: "games/kart/index.html",
    adPlacements: ["coins"],
    supportsPause: true,
    featured: true,
    rating: 4.9,
    heat: 1680,
    sortWeight: 100,
    version: "1.0.0",
    online: true,
  },
  {
    id: "island",
    title: "荒岛英雄",
    subtitle: "3D 第一人称孤岛解放射击",
    categories: ["shooter"],
    tags: ["3D", "射击", "第一人称", "开放岛屿", "潜行", "动作", "Boss 战", "手柄", "触屏"],
    accent: "#14b8a6",
    accent2: "#ff8c42",
    cover: "covers/island.jpg",
    screenshots: screenshots("island"),
    description:
      "热带孤岛「翠潮岛」被海盗佣兵团黑鳍帮占据，军阀铁鲨盘踞铁鲨堡。第一人称孤岛解放射击：登岛侦察、举双筒望远镜标记守军，蹲入高草丛潜行或正面强攻，逐座清空珊瑚湾哨站、红树林伐木场、望海崖灯塔与铁鲨堡。打爆红色油桶、投掷燃烧瓶引燃草坡，火势顺风蔓延；敌人会奔向警报箱呼叫增援，提前击毁警报箱即可达成「寂静解放」。沿 XP 升级三选一（神枪手、潜行大师、纵火狂、消音器……），最后击败会召唤援军与投掷手雷的军阀铁鲨并升起义军旗帜；三档难度、激励广告复活与最高分排行。",
    howToPlay:
      "WASD 移动，鼠标视角（指针锁定），左键开火，右键瞄准，R 换弹，1-5 / Q / 滚轮切枪，E 互动 / 背后潜行击倒 / 升旗 / 开补给箱，F 近战，G 投掷燃烧瓶，H 使用医疗针，按住 V 举双筒望远镜标记敌人，C / Ctrl 蹲下（高草丛中蹲行可隐蔽），Shift 冲刺，Space 跳跃，Esc / P 暂停，M 静音。手柄与触屏已适配。清空据点守军后到旗杆升旗解放：未拉响警报即「寂静解放」额外加分，并解锁霰弹枪、狙击步枪或燃烧瓶容量与补给；解放三座前哨后攻入铁鲨堡。",
    input: ["keyboard", "mouse", "gamepad", "touch"],
    orientation: "landscape",
    scoring: { type: "high", unit: "分", better: "higher" },
    entry: "games/island/index.html",
    adPlacements: ["revive"],
    supportsPause: true,
    heavy: true,
    desktopRecommended: true,
    featured: true,
    rating: 4.8,
    heat: 1760,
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
