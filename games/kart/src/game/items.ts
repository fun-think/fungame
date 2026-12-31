/** 道具定义与按名次加权的道具轮盘。 */

export type ItemId =
  | "mushroom"
  | "triple"
  | "homing"
  | "bouncer"
  | "slick"
  | "star"
  | "bolt"
  | "horn"
  | "meteor";

export interface ItemDef {
  id: ItemId;
  name: string;
  en: string;
  desc: string;
  color: string;
  color2: string;
  /** 大致用途：boost / attack / defense / trap / aoe */
  kind: "boost" | "attack" | "defense" | "trap" | "aoe";
}

export const ITEM_ORDER: ItemId[] = [
  "mushroom",
  "triple",
  "homing",
  "bouncer",
  "slick",
  "star",
  "bolt",
  "horn",
  "meteor",
];

export const ITEMS: Record<ItemId, ItemDef> = {
  mushroom: {
    id: "mushroom", name: "涡轮菇", en: "Turbo Shroom", kind: "boost",
    desc: "立即喷出一段强劲涡轮加速。",
    color: "#ff4f4f", color2: "#ffe1d6",
  },
  triple: {
    id: "triple", name: "三连涡轮", en: "Triple Turbo", kind: "boost",
    desc: "连续三次涡轮加速，每次按下道具键用掉一个。",
    color: "#ff5f8f", color2: "#ffe6ef",
  },
  homing: {
    id: "homing", name: "追踪飞弹", en: "Homing Rocket", kind: "attack",
    desc: "自动锁定并追击前一名对手，命中后将其转飞。",
    color: "#22c55e", color2: "#d8ffe8",
  },
  bouncer: {
    id: "bouncer", name: "弹力飞盘", en: "Bounce Disc", kind: "attack",
    desc: "向前飞出并在赛道两侧来回弹射，击中最先遇到的对手。",
    color: "#38bdf8", color2: "#dff6ff",
  },
  slick: {
    id: "slick", name: "果冻陷阱", en: "Jelly Trap", kind: "trap",
    desc: "丢在身后，踩到的对手会原地打滑。",
    color: "#f472b6", color2: "#ffe4f3",
  },
  star: {
    id: "star", name: "无敌星", en: "Super Star", kind: "defense",
    desc: "短暂无敌并加速，撞飞沿途所有对手，无视一切陷阱。",
    color: "#facc15", color2: "#fff7cc",
  },
  bolt: {
    id: "bolt", name: "闪电风暴", en: "Thunder Storm", kind: "aoe",
    desc: "落雷击中其余全部车手，让他们转圈并大幅减速。",
    color: "#a78bfa", color2: "#ece7ff",
  },
  horn: {
    id: "horn", name: "超级喇叭", en: "Super Horn", kind: "defense",
    desc: "释放环形音爆，震飞身边对手并清除附近飞行道具与陷阱。",
    color: "#fb923c", color2: "#ffedd5",
  },
  meteor: {
    id: "meteor", name: "陨石追击", en: "Meteor Strike", kind: "aoe",
    desc: "召唤陨石砸向当前第一名的对手，爆炸波及周围车手。",
    color: "#f97316", color2: "#ffe1c4",
  },
};

type WeightTable = Partial<Record<ItemId, number>>;

const LEADER: WeightTable = { slick: 30, bouncer: 26, horn: 16, mushroom: 22, triple: 4, star: 2 };
const TOP3: WeightTable = { slick: 16, bouncer: 16, horn: 12, mushroom: 18, triple: 12, homing: 14, star: 6, bolt: 3, meteor: 3 };
const MID: WeightTable = { mushroom: 14, triple: 14, homing: 22, bouncer: 14, slick: 8, horn: 8, star: 8, bolt: 6, meteor: 6 };
const BACK: WeightTable = { mushroom: 8, triple: 22, homing: 16, bouncer: 4, slick: 2, star: 14, bolt: 12, meteor: 16, horn: 6 };

export function weightsForPlace(place: number, total: number): WeightTable {
  if (place <= 1) return LEADER;
  if (place <= Math.max(3, Math.ceil(total * 0.375))) return TOP3;
  if (place <= Math.max(5, Math.ceil(total * 0.625))) return MID;
  return BACK;
}

/** 按名次加权抽一个道具；rng 返回 [0,1) */
export function rollItem(place: number, total: number, rng: () => number): ItemId {
  const table = weightsForPlace(place, total);
  const entries = ITEM_ORDER.filter((id) => (table[id] ?? 0) > 0);
  let sum = 0;
  for (const id of entries) sum += table[id] ?? 0;
  let r = rng() * sum;
  for (const id of entries) {
    r -= table[id] ?? 0;
    if (r < 0) return id;
  }
  return entries[entries.length - 1] ?? "mushroom";
}

export function itemForRoulette(rng: () => number): ItemId {
  return ITEM_ORDER[Math.floor(rng() * ITEM_ORDER.length) % ITEM_ORDER.length];
}
