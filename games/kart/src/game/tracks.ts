/** 16 条赛道定义：4 座奖杯 × 4 条赛道，布局由径向谐波闭合曲线生成，特色由进度比例描述。 */
import type { CupId, ThemeId, TrackDef, TrackFeatures, TrackShape } from "./types";

const F = (cfg: {
  boxes: number[];
  boosts: [number, number, number?][];
  ramps: [number, boolean?][];
  anti: [number, number][];
  offset?: number;
  beats?: number;
}): TrackFeatures => {
  const offset = cfg.offset ?? 0.035;
  const beats = cfg.beats ?? 8;
  const lanes = [0, 0.4, -0.4, 0.15, -0.2, 0.45, -0.45, 0.25];
  const coins: TrackFeatures["coins"] = [];
  for (let i = 0; i < beats; i++) {
    const at = offset + (i / beats) * (0.9 - 0.055);
    coins.push({
      at,
      len: 0.05,
      lane: lanes[(i + Math.round(offset * 100)) % lanes.length],
      wave: i % 2 === 0 ? 0.26 : -0.24,
      count: 7,
    });
  }
  return {
    boxes: cfg.boxes,
    coins,
    boosts: cfg.boosts.map(([at, lane, len]) => ({ at, lane, len: len ?? 4.6 })),
    ramps: cfg.ramps.map(([at, glider]) => ({ at, glider: glider ?? false })),
    anti: cfg.anti,
  };
};

function track(
  id: string,
  name: string,
  en: string,
  cup: CupId,
  theme: ThemeId,
  shape: TrackShape,
  difficulty: 1 | 2 | 3,
  blurb: string,
  features: TrackFeatures,
  halfWidth = 6.2,
): TrackDef {
  return { id, name, en, cup, theme, shape, halfWidth, laps: 3, difficulty, blurb, features };
}

export const TRACKS: TrackDef[] = [
  /* ---------------------------- 青柠杯 ---------------------------- */
  track(
    "sunny-meadow", "阳光草原", "Sunny Meadow", "lime", "meadow",
    { a2: 0.1, a3: 0.06, a4: 0.03, elev: 2.5, elevPhase: 0.3 },
    1,
    "和风拂过的大草坡，第一次踩下油门就会爱上的地方。",
    F({
      boxes: [0.12, 0.45, 0.76],
      boosts: [[0.065, 0, 5], [0.5, 0.35, 5], [0.86, -0.35, 5]],
      ramps: [[0.62, true]],
      anti: [[0.29, 0.41]],
      offset: 0.03,
    }),
  ),
  track(
    "cookie-coast", "饼干海岸", "Cookie Coast", "lime", "beach",
    { a2: -0.12, a3: 0.08, p3: 0.6, a4: 0.04, sx: 1.15, sz: 0.9, elev: 1.5, elevPhase: 0.8 },
    1,
    "棕榈树、灯塔与曲奇色的沙滩，海浪声一路相伴。",
    F({
      boxes: [0.14, 0.47, 0.78],
      boosts: [[0.08, 0.3, 5], [0.4, -0.35, 5], [0.7, 0.2, 5], [0.9, 0, 5]],
      ramps: [[0.27, true]],
      anti: [[0.52, 0.64]],
      offset: 0.06,
    }),
  ),
  track(
    "donut-town", "甜甜圈镇", "Donut Town", "lime", "candy",
    { a2: 0.08, a3: 0.1, p3: 1.2, a4: 0.05, p4: 0.4, a5: 0.02, elev: 2, elevPhase: 0.5 },
    1,
    "空气里都是糖霜味的粉色小镇，拐个弯就能看见棒棒糖。",
    F({
      boxes: [0.1, 0.43, 0.76],
      boosts: [[0.06, -0.3, 5], [0.36, 0.3, 5], [0.68, 0, 5], [0.9, 0.35, 5]],
      ramps: [[0.58, true]],
      anti: [[0.22, 0.34]],
      offset: 0.04,
    }),
  ),
  track(
    "windmill-field", "风车花田", "Windmill Fields", "lime", "flower",
    { a2: 0.06, a3: 0.12, p3: 0.3, a4: 0.06, p4: 1.2, points: 18, elev: 3, elevPhase: 0.4, elev2: 1.5 },
    2,
    "郁金香与风车铺满山坡，青柠杯的收官之战。",
    F({
      boxes: [0.11, 0.45, 0.77],
      boosts: [[0.07, 0.25, 5], [0.43, -0.3, 5], [0.7, 0.3, 5], [0.91, 0, 5]],
      ramps: [[0.25, true], [0.8, false]],
      anti: [[0.33, 0.44], [0.62, 0.7]],
      offset: 0.05,
    }),
  ),

  /* ---------------------------- 烈焰杯 ---------------------------- */
  track(
    "lava-canyon", "熔岩峡谷", "Lava Canyon", "flame", "volcano",
    { a2: 0.16, a3: 0.1, p3: 2, a4: 0.04, sx: 1.1, sz: 0.92, elev: 4, elevPhase: 0.2, elev2: 1.5 },
    2,
    "火山口喷出的火星照亮赛道，别被熔岩河分了神。",
    F({
      boxes: [0.1, 0.4, 0.68, 0.9],
      boosts: [[0.05, 0, 5.5], [0.34, -0.35, 5], [0.63, 0.35, 5], [0.9, 0, 5]],
      ramps: [[0.22, true], [0.81, false]],
      anti: [[0.46, 0.6]],
      offset: 0.03,
    }),
  ),
  track(
    "pharaoh-dunes", "沙海遗迹", "Pharaoh Dunes", "flame", "desert",
    { a2: -0.1, a3: 0.14, p3: 0.9, a4: 0.06, p4: 2, points: 18, sx: 1.2, sz: 0.85, elev: 2, elev2: 2.5 },
    2,
    "金字塔与方尖碑之间，流沙掩埋着古老的赛道。",
    F({
      boxes: [0.1, 0.41, 0.75],
      boosts: [[0.06, 0.35, 5], [0.3, 0, 5], [0.52, -0.3, 5], [0.9, 0.3, 5]],
      ramps: [[0.16, false], [0.57, true]],
      anti: [[0.35, 0.46]],
      offset: 0.045,
    }),
  ),
  track(
    "frost-crystal", "极光冰原", "Frost Crystal", "flame", "ice",
    { a2: 0.12, a3: -0.1, p3: 0.5, a4: 0.07, p4: 0.8, a5: 0.03, sx: 0.95, sz: 1.12, elev: 3, elev2: 2, elevPhase: 0.6 },
    2,
    "冰晶折射着极光，光滑的路面让漂移更加行云流水。",
    F({
      boxes: [0.12, 0.45, 0.78],
      boosts: [[0.07, -0.25, 5], [0.28, 0.3, 5], [0.6, -0.3, 5], [0.9, 0, 5]],
      ramps: [[0.36, true]],
      anti: [[0.52, 0.68]],
      offset: 0.03,
    }),
  ),
  track(
    "neon-artery", "霓虹都市", "Neon Artery", "flame", "neon",
    { a2: 0.14, a3: 0.08, p3: 1.5, a4: 0.06, p4: 0.2, points: 20, sx: 1.25, sz: 0.82, elev: 1.2, elev2: 1.8 },
    3,
    "午夜高架上的霓虹残影，烈焰杯最速赛道。",
    F({
      boxes: [0.07, 0.36, 0.8],
      boosts: [[0.05, 0.3, 5.5], [0.3, -0.35, 5], [0.56, 0.25, 5], [0.86, 0, 5]],
      ramps: [[0.43, true]],
      anti: [[0.14, 0.27], [0.63, 0.76]],
      offset: 0.035,
    }),
  ),

  /* ---------------------------- 星环杯 ---------------------------- */
  track(
    "cloud-stair", "云端天梯", "Cloud Stair", "star", "sky",
    { a2: -0.08, a3: 0.12, p3: 1.1, a4: 0.05, p4: 0.3, a5: 0.03, sx: 1.05, sz: 1.0, elev: 4, elevPhase: 0.4, elev2: 2.5 },
    2,
    "漂浮在云海上的天梯，两段滑翔翼带你飞跃浮岛。",
    F({
      boxes: [0.08, 0.33, 0.55, 0.89],
      boosts: [[0.05, 0, 5.5], [0.29, 0.3, 5], [0.5, -0.3, 5], [0.85, 0, 5]],
      ramps: [[0.19, true], [0.74, true]],
      anti: [[0.4, 0.49]],
      offset: 0.03,
    }),
  ),
  track(
    "coral-tunnel", "珊瑚隧道", "Coral Tunnel", "star", "ocean",
    { a2: 0.1, a3: 0.12, p3: 2.3, a4: -0.05, p4: 0.5, points: 18, sx: 1.1, sz: 0.95, elev: 2, elevPhase: 1.0, elev2: 2 },
    2,
    "穿梭在蔚蓝的珊瑚海，气泡与热带鱼在头顶盘旋。",
    F({
      boxes: [0.05, 0.32, 0.5, 0.83],
      boosts: [[0.03, 0.3, 5], [0.3, -0.3, 5], [0.52, 0.3, 5], [0.86, -0.25, 5]],
      ramps: [[0.39, true]],
      anti: [[0.1, 0.25], [0.6, 0.74]],
      offset: 0.02,
    }),
  ),
  track(
    "clockwork-works", "齿轮车间", "Clockwork Works", "star", "factory",
    { a2: 0.12, a3: 0.06, p3: 0.8, a4: 0.08, p4: 1.4, a5: 0.03, sx: 1.18, sz: 0.88, points: 20, elev: 1.5, elev2: 1.2, elevPhase: 0.7 },
    3,
    "巨型齿轮与蒸汽管道之间，反重力传送带嗡嗡作响。",
    F({
      boxes: [0.1, 0.36, 0.66, 0.93],
      boosts: [[0.06, -0.3, 5], [0.27, 0.35, 5], [0.52, 0, 5], [0.72, 0.3, 5]],
      ramps: [[0.56, true]],
      anti: [[0.3, 0.44], [0.79, 0.9]],
      offset: 0.035,
    }),
  ),
  track(
    "star-harbor", "星港轨道", "Star Harbor", "star", "space",
    { a2: -0.12, a3: 0.1, p3: 0.2, a4: 0.07, p4: 1.0, a5: 0.04, p5: 0.7, sx: 1.12, sz: 1.0, points: 20, elev: 5, elevPhase: 0.8, elev2: 2 },
    3,
    "星环列车与卫星掠过轨道，星环杯的最后一站。",
    F({
      boxes: [0.04, 0.3, 0.7, 0.92],
      boosts: [[0.02, 0.3, 5.5], [0.27, -0.3, 5], [0.68, 0, 5], [0.9, 0.3, 5]],
      ramps: [[0.33, true], [0.8, true]],
      anti: [[0.1, 0.22], [0.48, 0.62]],
      offset: 0.015,
    }),
  ),

  /* ---------------------------- 彩虹杯 ---------------------------- */
  track(
    "orbit-highway", "星环天路", "Orbit Highway", "rainbow", "starway",
    { a2: 0.14, a3: -0.08, p3: 1.2, a4: 0.07, p4: 0.5, a5: 0.03, p5: 1.8, sx: 1.0, sz: 1.1, elev: 5, elevPhase: 0.3, elev2: 2.5 },
    3,
    "几乎全程反重力的星环高速，路面的虹彩在脚下流淌。",
    F({
      boxes: [0.08, 0.46, 0.76, 0.92],
      boosts: [[0.06, 0, 5.5], [0.44, 0.3, 5], [0.72, -0.3, 5], [0.9, 0, 5]],
      ramps: [[0.36, true]],
      anti: [[0.02, 0.3], [0.44, 0.7], [0.84, 0.98]],
      offset: 0.035,
    }),
  ),
  track(
    "aurora-corridor", "极光回廊", "Aurora Corridor", "rainbow", "aurora",
    { a2: 0.08, a3: 0.14, p3: 0.7, a4: 0.06, p4: 2.2, a5: 0.03, sx: 1.08, sz: 0.94, points: 20, elev: 4, elevPhase: 1.4, elev2: 3 },
    3,
    "极光如丝带在头顶舞动，水晶长廊里每一步都是风景。",
    F({
      boxes: [0.08, 0.41, 0.6, 0.88],
      boosts: [[0.05, -0.3, 5.5], [0.38, 0.3, 5], [0.64, 0, 5], [0.86, 0.3, 5]],
      ramps: [[0.49, true]],
      anti: [[0.18, 0.34], [0.68, 0.82]],
      offset: 0.03,
    }),
  ),
  track(
    "sakura-pass", "樱花山道", "Sakura Pass", "rainbow", "sakura",
    { a2: 0.06, a3: 0.1, p3: 1.6, a4: 0.08, p4: 0.7, a5: 0.03, p5: 0.4, sx: 1.05, sz: 1.05, points: 20, elev: 6, elevPhase: 0.5, elev2: 2.5 },
    3,
    "黄昏的樱花山道，鸟居与石灯笼在花瓣雨中一路延伸。",
    F({
      boxes: [0.08, 0.32, 0.61, 0.88],
      boosts: [[0.05, 0.3, 5.5], [0.3, -0.3, 5], [0.58, 0.35, 5], [0.86, 0, 5]],
      ramps: [[0.15, false], [0.68, true]],
      anti: [[0.4, 0.52]],
      offset: 0.03,
    }),
  ),
  track(
    "rainbow-road", "彩虹之路", "Rainbow Road", "rainbow", "rainbow",
    { a2: 0.1, a3: 0.12, p3: 0.4, a4: 0.07, p4: 1.7, a5: 0.04, p5: 2.3, a6: 0.02, p6: 0.3, sx: 1.12, sz: 0.96, points: 24, elev: 6, elevPhase: 0.9, elev2: 3.5, elev3: 1.5 },
    3,
    "悬在星河之上的彩虹之路，反重力、滑翔翼与漫天星光。",
    F({
      boxes: [0.05, 0.42, 0.53, 0.94],
      boosts: [[0.03, 0, 6], [0.29, -0.3, 5.5], [0.48, 0.3, 5.5], [0.92, 0, 5.5]],
      ramps: [[0.3, true], [0.66, true]],
      anti: [[0.0, 0.25], [0.39, 0.61], [0.75, 0.9]],
      offset: 0.018,
    }),
    6.8,
  ),
];

export const TRACK_IDS = TRACKS.map((t) => t.id);
