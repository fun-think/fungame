/** 角色、主题、奖杯与引擎级别等静态数据。 */
import type { CcClass, CharacterDef, CupDef, CupId, Mode, ThemeDef, ThemeId, TrackDef } from "./types";
import { TRACKS } from "./tracks";
export { TRACKS };

export const PLAYER_ID = "player";

export const CHARACTERS: CharacterDef[] = [
  {
    id: "fox",
    name: "小焰",
    en: "Blaze",
    title: "烈焰狐狸",
    animal: "fox",
    body: "#ff5a36",
    trim: "#fff4e8",
    fur: "#ff7a2f",
    accent: "#ffd23f",
    stars: { speed: 3, accel: 3, handling: 3, drift: 3, weight: 3 },
    mods: { speed: 1.0, accel: 1.0, handling: 1.0, drift: 1.0, weight: 1.0 },
    blurb: "热情似火的狐狸车手，攻守均衡的全能选手。",
  },
  {
    id: "panda",
    name: "团子",
    en: "Mochi",
    title: "竹林熊猫",
    animal: "panda",
    body: "#2f9e55",
    trim: "#f4ffe8",
    fur: "#ffffff",
    accent: "#1f2937",
    stars: { speed: 4, accel: 2, handling: 2, drift: 3, weight: 5 },
    mods: { speed: 1.04, accel: 0.9, handling: 0.94, drift: 0.98, weight: 1.25 },
    blurb: "沉稳的重量级选手，极速惊人，撞开对手不费吹灰之力。",
  },
  {
    id: "penguin",
    name: "波波",
    en: "Pip",
    title: "冰川企鹅",
    animal: "penguin",
    body: "#2f7df6",
    trim: "#e9f4ff",
    fur: "#1e3a8a",
    accent: "#ffd23f",
    stars: { speed: 2, accel: 4, handling: 4, drift: 4, weight: 2 },
    mods: { speed: 0.97, accel: 1.1, handling: 1.07, drift: 1.05, weight: 0.88 },
    blurb: "灵巧的冰上舞者，起步迅捷、漂移顺滑。",
  },
  {
    id: "frog",
    name: "呱呱",
    en: "Hoppy",
    title: "池塘青蛙",
    animal: "frog",
    body: "#7bd33a",
    trim: "#f6ffe8",
    fur: "#62c43a",
    accent: "#ff8a3d",
    stars: { speed: 2, accel: 5, handling: 4, drift: 3, weight: 1 },
    mods: { speed: 0.95, accel: 1.18, handling: 1.06, drift: 1.0, weight: 0.9 },
    blurb: "弹射起步的小青蛙，出弯提速快人一步。",
  },
  {
    id: "unicorn",
    name: "露娜",
    en: "Luna",
    title: "星梦独角兽",
    animal: "unicorn",
    body: "#ff70b8",
    trim: "#fff4fb",
    fur: "#ffffff",
    accent: "#a78bfa",
    stars: { speed: 3, accel: 3, handling: 3, drift: 5, weight: 2 },
    mods: { speed: 1.0, accel: 1.0, handling: 1.0, drift: 1.18, weight: 0.92 },
    blurb: "漂移充能最快的明星车手，紫火涡轮信手拈来。",
  },
  {
    id: "dino",
    name: "阿暴",
    en: "Rex",
    title: "暴走小恐龙",
    animal: "dino",
    body: "#14b8a6",
    trim: "#eafffb",
    fur: "#2dd4bf",
    accent: "#ff8a3d",
    stars: { speed: 5, accel: 2, handling: 2, drift: 3, weight: 4 },
    mods: { speed: 1.06, accel: 0.92, handling: 0.95, drift: 1.02, weight: 1.15 },
    blurb: "直线霸主，一旦冲起来就势不可挡。",
  },
  {
    id: "cat",
    name: "喵喵",
    en: "Mimi",
    title: "橘猫警长",
    animal: "cat",
    body: "#ffc233",
    trim: "#fff9e8",
    fur: "#fff4dd",
    accent: "#ff7a59",
    stars: { speed: 3, accel: 4, handling: 5, drift: 2, weight: 1 },
    mods: { speed: 0.98, accel: 1.1, handling: 1.1, drift: 0.95, weight: 0.86 },
    blurb: "反应敏捷的弯道高手，指哪打哪。",
  },
  {
    id: "robot",
    name: "铁蛋",
    en: "Bolt",
    title: "铁皮机器人",
    animal: "robot",
    body: "#8b5cf6",
    trim: "#e5e7eb",
    fur: "#cbd5e1",
    accent: "#35e6ff",
    stars: { speed: 4, accel: 1, handling: 2, drift: 2, weight: 5 },
    mods: { speed: 1.05, accel: 0.85, handling: 0.9, drift: 0.92, weight: 1.3 },
    blurb: "重型机械引擎，极速与吨位兼具，加速稍慢。",
  },
];

export const CHAR_BY_ID: Record<string, CharacterDef> = Object.fromEntries(
  CHARACTERS.map((c) => [c.id, c]),
);

export interface CcDef {
  cc: CcClass;
  name: string;
  en: string;
  desc: string;
  maxSpeed: number;
  aiSkill: number;
  scoreMul: number;
  color: string;
}

export const CC_CLASSES: CcDef[] = [
  { cc: 50, name: "50cc 新手", en: "50cc", desc: "轻松兜风，适合第一次握方向盘", maxSpeed: 27, aiSkill: 0.6, scoreMul: 1, color: "#4ade80" },
  { cc: 100, name: "100cc 标准", en: "100cc", desc: "旗鼓相当，AI 会走线也会漂移", maxSpeed: 32, aiSkill: 0.8, scoreMul: 1.25, color: "#38bdf8" },
  { cc: 150, name: "150cc 高手", en: "150cc", desc: "风驰电掣，对手毫不留情", maxSpeed: 37, aiSkill: 0.94, scoreMul: 1.5, color: "#fb7185" },
];

export const CC_BY_VALUE: Record<CcClass, CcDef> = Object.fromEntries(
  CC_CLASSES.map((c) => [c.cc, c]),
) as Record<CcClass, CcDef>;

export const CUP_ORDER: CupId[] = ["lime", "flame", "star", "rainbow"];

export const CUPS: CupDef[] = [
  {
    id: "lime",
    name: "青柠杯",
    en: "LIME CUP",
    tagline: "阳光、草地与糖果色的新手之旅",
    color: "#5ed44a",
    color2: "#ffd23f",
    image: "art/cups/cup_lime.jpg",
    tracks: ["sunny-meadow", "cookie-coast", "donut-town", "windmill-field"],
    bgm: "bgm_race1",
    icon: "leaf",
  },
  {
    id: "flame",
    name: "烈焰杯",
    en: "FLAME CUP",
    tagline: "熔岩、沙海、冰川与霓虹的极限穿梭",
    color: "#ff6a2a",
    color2: "#ffcf5c",
    image: "art/cups/cup_flame.jpg",
    tracks: ["lava-canyon", "pharaoh-dunes", "frost-crystal", "neon-artery"],
    bgm: "bgm_race2",
    icon: "flame",
  },
  {
    id: "star",
    name: "星环杯",
    en: "STAR CUP",
    tagline: "云端、深海、齿轮与星港的反重力狂想",
    color: "#35d6ff",
    color2: "#b388ff",
    image: "art/cups/cup_star.jpg",
    tracks: ["cloud-stair", "coral-tunnel", "clockwork-works", "star-harbor"],
    bgm: "bgm_race3",
    icon: "star",
  },
  {
    id: "rainbow",
    name: "彩虹杯",
    en: "RAINBOW CUP",
    tagline: "星环天路、极光、樱花与彩虹之路的终极考验",
    color: "#ff7ad9",
    color2: "#35e6ff",
    image: "art/cups/cup_rainbow.jpg",
    tracks: ["orbit-highway", "aurora-corridor", "sakura-pass", "rainbow-road"],
    bgm: "bgm_race3",
    icon: "rainbow",
  },
];

export const CUP_BY_ID: Record<CupId, CupDef> = Object.fromEntries(
  CUPS.map((c) => [c.id, c]),
) as Record<CupId, CupDef>;

export const TRACK_BY_ID: Record<string, TrackDef> = Object.fromEntries(
  TRACKS.map((t) => [t.id, t]),
);

export function cupTracks(cupId: CupId): TrackDef[] {
  return CUP_BY_ID[cupId].tracks.map((id) => TRACK_BY_ID[id]);
}

/* ------------------------------------------------------------------ */
/* 主题配色与布景                                                      */
/* ------------------------------------------------------------------ */

const T = (t: ThemeDef): ThemeDef => t;

export const THEMES: Record<ThemeId, ThemeDef> = {
  meadow: T({
    id: "meadow", name: "阳光草原",
    skyTop: "#2f95ff", skyMid: "#8fd8ff", skyBottom: "#ecfbff", fog: "#cfeeff", sun: "#fff6c8", sunDir: [30, 56, 24],
    ambient: "#fff4e0", hemisphereSky: "#bfe6ff", hemisphereGround: "#6cc25a",
    ground: "#5ec24b", groundAlt: "#3fa842", road: "#6b7280", roadDark: "#525965",
    curbA: "#ff4d4d", curbB: "#ffffff", wallA: "#f7f9fc", wallB: "#ef4444", shoulder: "#73cf55",
    accent: "#ffd23f", accent2: "#ff6b4a", props: ["tree", "mushroom", "windmill", "flower", "rock", "cloud", "gate"],
    particles: "leaf", night: false, roadShine: 0.2,
  }),
  beach: T({
    id: "beach", name: "饼干海岸",
    skyTop: "#1f9dff", skyMid: "#86e3ff", skyBottom: "#fff4d6", fog: "#d8f6ff", sun: "#fff2b0", sunDir: [26, 48, 30],
    ambient: "#fff6e6", hemisphereSky: "#a9e9ff", hemisphereGround: "#f1d38a",
    ground: "#f3d78a", groundAlt: "#e4bf69", road: "#6e7a8a", roadDark: "#586372",
    curbA: "#ff7a45", curbB: "#fff7e6", wallA: "#ffd27a", wallB: "#16b8cc", shoulder: "#f6e0a4",
    accent: "#ff9f43", accent2: "#22d3ee", props: ["palm", "hut", "rock", "lighthouse", "cloud", "coral", "gate"],
    particles: "firefly", night: false, roadShine: 0.3, water: "#18c3dd",
  }),
  candy: T({
    id: "candy", name: "甜甜圈镇",
    skyTop: "#ff7fce", skyMid: "#ffc0e6", skyBottom: "#fff4d6", fog: "#ffe4f3", sun: "#fff5d0", sunDir: [30, 48, 24],
    ambient: "#fff0fa", hemisphereSky: "#ffd1ef", hemisphereGround: "#ffb0d8",
    ground: "#ffb4dc", groundAlt: "#ff97c9", road: "#6d5a86", roadDark: "#57466e",
    curbA: "#ff4fa3", curbB: "#fffdf5", wallA: "#fff0f8", wallB: "#ff7cc4", shoulder: "#ffc7e6",
    accent: "#ff6fb5", accent2: "#ffe066", props: ["candy", "lollipop", "donut", "mushroom", "hut", "cloud"],
    particles: "petal", night: false, roadShine: 0.4,
  }),
  flower: T({
    id: "flower", name: "风车花田",
    skyTop: "#3ea9ff", skyMid: "#aee5ff", skyBottom: "#fff8e2", fog: "#e4f6ff", sun: "#fff5cc", sunDir: [30, 54, 26],
    ambient: "#fff5e4", hemisphereSky: "#bfe6ff", hemisphereGround: "#83d362",
    ground: "#7bd257", groundAlt: "#56c06b", road: "#6c7480", roadDark: "#565d69",
    curbA: "#ffcc33", curbB: "#ffffff", wallA: "#ffffff", wallB: "#38bdf8", shoulder: "#86dd60",
    accent: "#ff7eb6", accent2: "#ffd23f", props: ["tree", "windmill", "flower", "mushroom", "cloud", "rock", "gate"],
    particles: "petal", night: false, roadShine: 0.2,
  }),
  volcano: T({
    id: "volcano", name: "熔岩峡谷",
    skyTop: "#25102e", skyMid: "#7a1f33", skyBottom: "#ff7a3c", fog: "#c85a38", sun: "#ffd27a", sunDir: [-28, 38, -26],
    ambient: "#ffb48a", hemisphereSky: "#ff9a6b", hemisphereGround: "#4a2a26",
    ground: "#3b2626", groundAlt: "#28191a", road: "#4a4650", roadDark: "#35323b",
    curbA: "#ff6a2a", curbB: "#1b1418", wallA: "#3a2a2c", wallB: "#ff7a33", shoulder: "#4a2f2c",
    accent: "#ff7a2f", accent2: "#ffd23f", props: ["volcano", "rock", "obelisk", "crystal", "gate", "pipeline"],
    particles: "ember", night: false, roadShine: 0.3, water: "#ff5a1f",
  }),
  desert: T({
    id: "desert", name: "沙海遗迹",
    skyTop: "#2f7ad6", skyMid: "#ffcb84", skyBottom: "#ffe9bf", fog: "#ffdca8", sun: "#fff1c4", sunDir: [32, 50, 22],
    ambient: "#fff0d6", hemisphereSky: "#ffe0a8", hemisphereGround: "#d8a45a",
    ground: "#e8b866", groundAlt: "#d39c4b", road: "#7a6f68", roadDark: "#625851",
    curbA: "#ff9d3c", curbB: "#fff2d6", wallA: "#f4d398", wallB: "#c97a2c", shoulder: "#edc377",
    accent: "#ffb347", accent2: "#38bdf8", props: ["pyramid", "obelisk", "cactus", "palm", "rock", "gate", "ruin"],
    particles: "spark", night: false, roadShine: 0.18,
  }),
  ice: T({
    id: "ice", name: "极光冰原",
    skyTop: "#17457f", skyMid: "#67b1ec", skyBottom: "#e9f8ff", fog: "#d4efff", sun: "#ffffff", sunDir: [24, 44, 28],
    ambient: "#e8f6ff", hemisphereSky: "#a9d9ff", hemisphereGround: "#d6efff",
    ground: "#e7f5ff", groundAlt: "#c6e5fa", road: "#7a92ad", roadDark: "#5f7892",
    curbA: "#35c8ff", curbB: "#ffffff", wallA: "#eefaff", wallB: "#4cc4ff", shoulder: "#dff2fd",
    accent: "#35d6ff", accent2: "#b388ff", props: ["pine", "crystal", "rock", "cloud", "lighthouse", "gate"],
    particles: "snow", night: false, roadShine: 0.65, water: "#bfe9ff",
  }),
  neon: T({
    id: "neon", name: "霓虹都市",
    skyTop: "#070920", skyMid: "#27105c", skyBottom: "#ff4f9a", fog: "#2a1558", sun: "#ff7ac8", sunDir: [-24, 36, 24],
    ambient: "#b9a6ff", hemisphereSky: "#ff7ac8", hemisphereGround: "#1c1840",
    ground: "#181334", groundAlt: "#110e26", road: "#2e2c48", roadDark: "#201e35",
    curbA: "#35e6ff", curbB: "#ff3fae", wallA: "#1d1a36", wallB: "#35e6ff", shoulder: "#241d44",
    accent: "#35e6ff", accent2: "#ff3fae", props: ["building", "neonSign", "crystal", "gate", "planet", "satellite"],
    particles: "spark", night: true, roadShine: 0.6,
  }),
  sky: T({
    id: "sky", name: "云端天梯",
    skyTop: "#2a76df", skyMid: "#8fd4ff", skyBottom: "#ffe6f6", fog: "#e6f4ff", sun: "#fff5d6", sunDir: [28, 52, 22],
    ambient: "#fff4fb", hemisphereSky: "#c9ecff", hemisphereGround: "#e8f5ff",
    ground: "#dcefff", groundAlt: "#c3e2ff", road: "#8a80cc", roadDark: "#6b62aa",
    curbA: "#ffd23f", curbB: "#ffffff", wallA: "#ffffff", wallB: "#7dd3fc", shoulder: "#e8f4ff",
    accent: "#5eead4", accent2: "#c084fc", props: ["island", "cloud", "starPillar", "crystal", "gate", "planet"],
    particles: "star", night: false, roadShine: 0.45, water: "#f5fbff",
  }),
  ocean: T({
    id: "ocean", name: "珊瑚隧道",
    skyTop: "#04325c", skyMid: "#0a6a94", skyBottom: "#4fd1d9", fog: "#0a5b7a", sun: "#c4fff4", sunDir: [18, 46, 26],
    ambient: "#a8f2f4", hemisphereSky: "#7fe3ea", hemisphereGround: "#0b4e66",
    ground: "#0d6d86", groundAlt: "#0a5870", road: "#3c7e9c", roadDark: "#2d6682",
    curbA: "#ff8a5c", curbB: "#e6fffb", wallA: "#e8fffb", wallB: "#ff8a5c", shoulder: "#3d94ad",
    accent: "#ff9a6b", accent2: "#ffe66d", props: ["coral", "crystal", "planet", "rock", "hut", "gate", "bubbleTree"],
    particles: "bubble", night: false, roadShine: 0.65, water: "#10a3bd",
  }),
  factory: T({
    id: "factory", name: "齿轮车间",
    skyTop: "#2b2f4a", skyMid: "#5c4a6e", skyBottom: "#ff9f5a", fog: "#6b5a6e", sun: "#ffcf8a", sunDir: [-26, 42, -22],
    ambient: "#ffe0b8", hemisphereSky: "#ffb878", hemisphereGround: "#4a4650",
    ground: "#494550", groundAlt: "#38343e", road: "#5c5c6b", roadDark: "#44444f",
    curbA: "#ffd23f", curbB: "#2a2a33", wallA: "#4a4a55", wallB: "#ffb020", shoulder: "#55535c",
    accent: "#ffb020", accent2: "#35e6ff", props: ["gears", "pipe", "building", "neonSign", "crystal", "gate"],
    particles: "spark", night: false, roadShine: 0.4,
  }),
  space: T({
    id: "space", name: "星港轨道",
    skyTop: "#04051a", skyMid: "#14114a", skyBottom: "#3b2b8c", fog: "#141140", sun: "#bfd8ff", sunDir: [24, 40, 28],
    ambient: "#c4c8ff", hemisphereSky: "#7f8cff", hemisphereGround: "#1a1840",
    ground: "#1a1840", groundAlt: "#12102e", road: "#3c3c7c", roadDark: "#2a2a5c",
    curbA: "#35e6ff", curbB: "#ff5ad1", wallA: "#1e1e52", wallB: "#35e6ff", shoulder: "#24245e",
    accent: "#35e6ff", accent2: "#ffd23f", props: ["planet", "satellite", "starPillar", "crystal", "gate", "asteroid"],
    particles: "star", night: true, roadShine: 0.6,
  }),
  starway: T({
    id: "starway", name: "星环天路",
    skyTop: "#070a2c", skyMid: "#2a1b7a", skyBottom: "#ff6ad5", fog: "#311a78", sun: "#ffde9e", sunDir: [-22, 38, 30],
    ambient: "#d8c8ff", hemisphereSky: "#ff7ad9", hemisphereGround: "#1a1450",
    ground: "#1a1450", groundAlt: "#120e3a", road: "#493bc0", roadDark: "#372c9a",
    curbA: "#35e6ff", curbB: "#ffd23f", wallA: "#2a2370", wallB: "#35e6ff", shoulder: "#31287e",
    accent: "#35e6ff", accent2: "#ff5ad1", props: ["starPillar", "rainbowArch", "planet", "satellite", "crystal", "gate"],
    particles: "star", night: true, roadShine: 0.7, rainbow: true,
  }),
  aurora: T({
    id: "aurora", name: "极光回廊",
    skyTop: "#05162f", skyMid: "#0b476c", skyBottom: "#5ef0c9", fog: "#0c3a5a", sun: "#c4fff0", sunDir: [22, 44, 26],
    ambient: "#b8fff0", hemisphereSky: "#5ef0c9", hemisphereGround: "#123a56",
    ground: "#123a56", groundAlt: "#0c2d44", road: "#3d6a86", roadDark: "#2c5169",
    curbA: "#5ef0c9", curbB: "#ffffff", wallA: "#1a4a66", wallB: "#8b7bff", shoulder: "#1a4a66",
    accent: "#5ef0c9", accent2: "#b388ff", props: ["crystal", "starPillar", "pine", "planet", "rainbowArch", "gate"],
    particles: "star", night: true, roadShine: 0.65, water: "#0f5e7a",
  }),
  sakura: T({
    id: "sakura", name: "樱花山道",
    skyTop: "#4f86da", skyMid: "#ffb4cf", skyBottom: "#ffe9d6", fog: "#ffd3df", sun: "#fff3d0", sunDir: [28, 46, 24],
    ambient: "#fff0f2", hemisphereSky: "#ffd0e0", hemisphereGround: "#8fce74",
    ground: "#8fce74", groundAlt: "#6fb665", road: "#776c7c", roadDark: "#605666",
    curbA: "#ff6b9a", curbB: "#fff5f8", wallA: "#ffe1ea", wallB: "#ff7aa8", shoulder: "#9ad67e",
    accent: "#ff7aa8", accent2: "#ffd23f", props: ["tree", "torii", "lantern", "rock", "windmill", "flower", "gate"],
    particles: "petal", night: false, roadShine: 0.25,
  }),
  rainbow: T({
    id: "rainbow", name: "彩虹之路",
    skyTop: "#07082f", skyMid: "#351d88", skyBottom: "#ff9de6", fog: "#3a208a", sun: "#fff1c4", sunDir: [-20, 42, 24],
    ambient: "#e4d6ff", hemisphereSky: "#ff8ee0", hemisphereGround: "#130f48",
    ground: "#130f48", groundAlt: "#0d0a36", road: "#5b4bd6", roadDark: "#4638b8",
    curbA: "#ff5ad1", curbB: "#35e6ff", wallA: "#221a66", wallB: "#ffd23f", shoulder: "#2a2070",
    accent: "#ffd23f", accent2: "#35e6ff", props: ["rainbowArch", "starPillar", "crystal", "planet", "gate", "satellite"],
    particles: "star", night: true, roadShine: 0.85, rainbow: true,
  }),
};

export const MODE_LABEL: Record<Mode, string> = {
  gp: "大奖赛",
  single: "单场竞速",
};

/* ------------------------------------------------------------------ */
/* 计分                                                                */
/* ------------------------------------------------------------------ */

/** 大奖赛每场名次积分（8 位车手） */
export const PLACE_POINTS = [15, 12, 10, 8, 6, 4, 2, 1];

/** 名次基础得分（乘以引擎倍率） */
export const PLACE_SCORE = [1500, 1100, 850, 650, 500, 380, 280, 200];

export const SCORE_COIN = 15;
export const SCORE_DRIFT = [0, 30, 50, 80];
export const SCORE_TRICK = 60;
export const SCORE_HIT = 40;

/** 速度显示换算（m/s → 仪表 km/h） */
export const SPEED_DISPLAY = 5.4;

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "--:--.--";
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s < 10 ? "0" : ""}${s.toFixed(2)}`;
}

export function ordinal(place: number): string {
  return ["1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th"][place - 1] ?? `${place}th`;
}

export function placeZh(place: number): string {
  return ["冠军", "亚军", "季军", "第 4 名", "第 5 名", "第 6 名", "第 7 名", "第 8 名"][place - 1] ?? `第 ${place} 名`;
}
