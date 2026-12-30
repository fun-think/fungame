import type { ItemKind } from "./items";
import type { Level, LevelItem } from "./rooms";

export const TRAY_CAPACITY = 7;
export const BASE_CLEAR_SCORE = 100;
export const COMBO_WINDOW_MS = 5000;
export const MAX_COMBO = 5;
export const ROOM_CLEAR_BONUS = 300;

export type Phase = "menu" | "playing" | "paused" | "roomClear" | "won" | "lost";

export interface GameState {
  phase: Phase;
  roomIndex: number;
  roomCount: number;
  level: Level;
  /** 仍在场景中的物品 id */
  remaining: string[];
  /** 收纳盒中的物品 id，同类相邻排列 */
  tray: string[];
  score: number;
  /** 进入当前房间前已累计的分数（重开本间时回退到这里） */
  bankedScore: number;
  /** 最近一次消除达到的连击倍率（1..MAX_COMBO） */
  combo: number;
  lastClearAt: number | null;
  /** 已消除（归位）的物品数 */
  cleared: number;
  moves: number;
}

export interface MatchedInfo {
  kind: ItemKind;
  /** 被消除的 3 个物品 id，按它们在托盘中的先后顺序 */
  ids: string[];
  /** 消除前它们所在的托盘槽位下标 */
  slots: number[];
  score: number;
  combo: number;
}

export interface PickOutcome {
  ok: boolean;
  itemId: string;
  reason?: "blocked" | "invalid" | "not-playing";
  /** 失败原因为 blocked 时，当前压在该物品上方的物品 id */
  blockers?: string[];
  kind?: ItemKind;
  /** 放入托盘后的槽位（消除前） */
  trayIndex?: number;
  matched?: MatchedInfo;
  scoreGained?: number;
  bonus?: number;
  phase: Phase;
}

const levelItemCache = new WeakMap<Level, Map<string, LevelItem>>();

export function itemLookup(level: Level): Map<string, LevelItem> {
  let map = levelItemCache.get(level);
  if (!map) {
    map = new Map(level.items.map((item) => [item.id, item]));
    levelItemCache.set(level, map);
  }
  return map;
}

function itemOf(level: Level, id: string): LevelItem | undefined {
  return itemLookup(level).get(id);
}

export function createGame(
  levels: Level[],
  roomIndex = 0,
  bankedScore = 0,
  phase: Phase = "playing",
): GameState {
  const level = levels[roomIndex];
  if (!level) throw new Error(`无效的房间序号：${roomIndex}`);
  return {
    phase,
    roomIndex,
    roomCount: levels.length,
    level,
    remaining: level.items.map((item) => item.id),
    tray: [],
    score: bankedScore,
    bankedScore,
    combo: 1,
    lastClearAt: null,
    cleared: 0,
    moves: 0,
  };
}

/** 主菜单背景展示第一间房，但尚未开始 */
export function createMenuState(levels: Level[]): GameState {
  return createGame(levels, 0, 0, "menu");
}

export function startFromMenu(state: GameState): GameState {
  if (state.phase !== "menu") return state;
  return { ...state, phase: "playing" };
}

export function pauseGame(state: GameState): GameState {
  return state.phase === "playing" ? { ...state, phase: "paused" } : state;
}

export function resumeGame(state: GameState): GameState {
  return state.phase === "paused" ? { ...state, phase: "playing" } : state;
}

/** 当前仍压在指定物品上方的物品（从 blockedBy 中过滤掉已不在场的） */
export function getBlockers(state: GameState, itemId: string): string[] {
  if (!state.remaining.includes(itemId)) return [];
  const item = itemOf(state.level, itemId);
  if (!item || item.blockedBy.length === 0) return [];
  const remaining = new Set(state.remaining);
  return item.blockedBy.filter((id) => remaining.has(id));
}

export function isAccessible(state: GameState, itemId: string): boolean {
  if (!state.remaining.includes(itemId)) return false;
  const item = itemOf(state.level, itemId);
  if (!item) return false;
  if (item.blockedBy.length === 0) return true;
  const remaining = new Set(state.remaining);
  return item.blockedBy.every((id) => !remaining.has(id));
}

export function getAccessibleIds(state: GameState): string[] {
  const remaining = new Set(state.remaining);
  return state.level.items
    .filter((item) => remaining.has(item.id) && item.blockedBy.every((id) => !remaining.has(id)))
    .map((item) => item.id);
}

export interface PickResult {
  state: GameState;
  outcome: PickOutcome;
}

/** 尝试拾取一件物品放进收纳盒（纯函数）。 */
export function pickItem(state: GameState, itemId: string, now: number): PickResult {
  if (state.phase !== "playing") {
    return { state, outcome: { ok: false, itemId, reason: "not-playing", phase: state.phase } };
  }
  const item = itemOf(state.level, itemId);
  if (!item || !state.remaining.includes(itemId)) {
    return { state, outcome: { ok: false, itemId, reason: "invalid", phase: state.phase } };
  }

  const blockers = getBlockers(state, itemId);
  if (blockers.length > 0) {
    return {
      state,
      outcome: { ok: false, itemId, reason: "blocked", blockers, kind: item.kind, phase: state.phase },
    };
  }

  const { level } = state;
  const kindOf = (id: string): ItemKind => (itemOf(level, id) as LevelItem).kind;
  const kind = item.kind;

  // 从场景移除
  const remaining = state.remaining.filter((id) => id !== itemId);

  // 插入托盘：紧跟在同类的最后一件之后，否则放在末尾
  let insertAt = state.tray.length;
  for (let i = state.tray.length - 1; i >= 0; i--) {
    if (kindOf(state.tray[i]) === kind) {
      insertAt = i + 1;
      break;
    }
  }
  const trayWithNew = [...state.tray.slice(0, insertAt), itemId, ...state.tray.slice(insertAt)];

  // 消除判定（同类凑满 3 件）
  const sameKindSlots: number[] = [];
  trayWithNew.forEach((id, index) => {
    if (kindOf(id) === kind) sameKindSlots.push(index);
  });

  let tray = trayWithNew;
  let matched: MatchedInfo | undefined;
  let scoreGained = 0;
  let combo = state.combo;
  let lastClearAt = state.lastClearAt;
  let cleared = state.cleared;

  if (sameKindSlots.length >= 3) {
    const slots = sameKindSlots.slice(0, 3);
    const ids = slots.map((index) => trayWithNew[index]);
    const inWindow =
      state.lastClearAt !== null && now - state.lastClearAt <= COMBO_WINDOW_MS;
    combo = inWindow ? Math.min(state.combo + 1, MAX_COMBO) : 1;
    scoreGained = BASE_CLEAR_SCORE * combo;
    const removedSlots = new Set(slots);
    tray = trayWithNew.filter((_, index) => !removedSlots.has(index));
    matched = { kind, ids, slots, score: scoreGained, combo };
    lastClearAt = now;
    cleared += ids.length;
  }

  let score = state.score + scoreGained;
  let bonus = 0;
  let phase: Phase = state.phase;

  if (remaining.length === 0) {
    bonus = ROOM_CLEAR_BONUS;
    score += bonus;
    phase = state.roomIndex >= state.roomCount - 1 ? "won" : "roomClear";
  } else if (!matched && tray.length >= TRAY_CAPACITY) {
    phase = "lost";
  }

  const next: GameState = {
    ...state,
    phase,
    remaining,
    tray,
    score,
    combo,
    lastClearAt,
    cleared,
    moves: state.moves + 1,
  };

  return {
    state: next,
    outcome: {
      ok: true,
      itemId,
      kind,
      trayIndex: insertAt,
      matched,
      scoreGained: scoreGained || undefined,
      bonus: bonus || undefined,
      phase,
    },
  };
}

/** 通过本间后进入下一间（分数与房间计数延续） */
export function advanceRoom(state: GameState, levels: Level[]): GameState {
  if (state.phase !== "roomClear" || state.roomIndex + 1 >= levels.length) return state;
  return createGame(levels, state.roomIndex + 1, state.score, "playing");
}

/** 重开当前房间（回到进入本间前的分数） */
export function restartRoom(state: GameState, levels: Level[]): GameState {
  return createGame(levels, state.roomIndex, state.bankedScore, "playing");
}

/** 是否仍在连击有效窗口内 */
export function isComboActive(state: GameState, now: number): boolean {
  return (
    state.combo > 1 &&
    state.lastClearAt !== null &&
    now - state.lastClearAt <= COMBO_WINDOW_MS
  );
}
