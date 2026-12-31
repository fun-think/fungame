/** 会话控制：持有当前引擎、固定 1/60 s 步进、UI 阶段、事件分发（音效 / 特效 / 提示）、最高分持久化。 */
import { audio } from "./audio";
import { TICK, rankOf, type RelicKind } from "./constants";
import { RelicEngine, type RelicEvent } from "./engine";
import { nav } from "./hover";
import { i18n } from "./i18n";
import type { CellPos, GridPoint } from "./path";
import { useGameStore, type IntermissionInfo, type ResultInfo } from "./store";

export type ViewFx =
  | { type: "match"; a: CellPos; b: CellPos; kind: RelicKind; gained: number; combo: number; mult: number }
  | { type: "hint"; a: CellPos; b: CellPos }
  | { type: "blocked"; a: CellPos; b: CellPos }
  | { type: "shuffle"; auto: boolean }
  | { type: "stageClear"; stage: number; bonus: number; timeLeft: number }
  | { type: "victory"; bonus: number; timeLeft: number }
  | { type: "timeout" };

export type PathEvent = { type: "match" | "hint"; path: GridPoint[]; a: CellPos; b: CellPos };

/** 特效队列：Effects 每帧消费。 */
export const fxQueue: ViewFx[] = [];
/** 连线光带队列：PathRibbon 每帧消费。 */
export const pathQueue: PathEvent[] = [];
/** 镜头震动能量（0..1），CameraRig 每帧衰减读取。 */
export const cameraKick = { value: 0 };

export function kickCamera(amount: number): void {
  cameraKick.value = Math.min(1, Math.max(cameraKick.value, amount));
}

const BEST_KEY = "fungame.relic.best.v1";
const MUTED_KEY = "fungame.relic.muted.v1";

let engine: RelicEngine | null = null;
let acc = 0;
let hudAcc = 0;
let overHandled = false;
let intermissionInfo: IntermissionInfo | null = null;
let initialBest = 0;

function loadNum(key: string, fallback = 0): number {
  try {
    const raw = localStorage.getItem(key);
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? n : fallback;
  } catch {
    return fallback;
  }
}

function save(key: string, value: string | number): void {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    // ignore
  }
}

export function initSession(): void {
  initialBest = loadNum(BEST_KEY);
  const muted = loadNum(MUTED_KEY) === 1;
  useGameStore.getState().patch({ best: initialBest, muted });
  audio.setMuted(muted);
}

export function getEngine(): RelicEngine | null {
  return engine;
}

export function startRun(seed?: number): void {
  audio.unlock();
  audio.startBgm();
  audio.sfx("ui");
  engine = new RelicEngine(seed);
  engine.drainEvents();
  acc = 0;
  hudAcc = 0;
  overHandled = false;
  intermissionInfo = null;
  fxQueue.length = 0;
  pathQueue.length = 0;
  cameraKick.value = 0;
  nav.r = -1;
  nav.c = -1;
  nav.mode = "pointer";
  useGameStore.getState().patch({
    phase: "playing",
    score: 0,
    combo: 0,
    mult: 1,
    comboTimer: 0,
    result: null,
    toast: null,
    flash: null,
    intermission: 0,
    intermissionInfo: null,
  });
  pushHud(true);
  audio.setScene("playing");
}

export function retryRun(): void {
  startRun();
}

export function toMenu(): void {
  audio.sfx("ui");
  audio.setScene("menu");
  engine = null;
  intermissionInfo = null;
  fxQueue.length = 0;
  pathQueue.length = 0;
  useGameStore.getState().patch({ phase: "menu", result: null, toast: null, flash: null, intermission: 0, intermissionInfo: null });
}

export function togglePause(): void {
  const s = useGameStore.getState();
  if (s.phase === "playing" && !engine?.intermission) {
    s.patch({ phase: "paused" });
    audio.setScene("paused");
    audio.sfx("ui");
  } else if (s.phase === "paused") {
    s.patch({ phase: "playing" });
    audio.setScene("playing");
    audio.sfx("ui");
  }
}

export function setMuted(muted: boolean): void {
  audio.setMuted(muted);
  save(MUTED_KEY, muted ? 1 : 0);
  useGameStore.getState().patch({ muted });
}

/** 玩家选中一个格子（真实棋盘坐标）。 */
export function pickCell(r: number, c: number): boolean {
  if (useGameStore.getState().phase !== "playing") return false;
  if (!engine) return false;
  return engine.selectCell(r, c);
}

export function requestHint(): boolean {
  if (useGameStore.getState().phase !== "playing" || !engine) return false;
  return engine.hint();
}

export function requestShuffle(): boolean {
  if (useGameStore.getState().phase !== "playing" || !engine) return false;
  return engine.shuffle();
}

export function continueNow(): boolean {
  if (useGameStore.getState().phase !== "playing" || !engine) return false;
  return engine.continueNow();
}

function pushHud(force = false): void {
  const e = engine;
  if (!e) return;
  const s = useGameStore.getState();
  const timeShown = Math.max(0, Math.ceil(e.timeLeft));
  const comboShown = Math.round(e.comboTimer * 20) / 20;
  const interShown = Math.round(e.intermission * 10) / 10;
  if (
    !force &&
    s.stageIndex === e.stageIndex &&
    s.layoutVersion === e.layoutVersion &&
    s.score === e.score &&
    s.combo === e.combo &&
    s.mult === e.mult &&
    s.comboTimer === comboShown &&
    s.time === timeShown &&
    s.remainingPairs === e.remainingPairs &&
    s.hintsLeft === e.hintsLeft &&
    s.shufflesLeft === e.shufflesLeft &&
    s.intermission === interShown &&
    s.intermissionInfo === intermissionInfo
  ) {
    return;
  }
  s.patch({
    stageIndex: e.stageIndex,
    layoutVersion: e.layoutVersion,
    rows: e.rows,
    cols: e.cols,
    score: e.score,
    combo: e.combo,
    mult: e.mult,
    comboTimer: comboShown,
    comboWindow: 5,
    time: timeShown,
    timeTotal: e.timeTotal,
    remainingPairs: e.remainingPairs,
    totalPairs: e.totalPairs,
    hintsLeft: e.hintsLeft,
    hintsTotal: e.stage.hints,
    shufflesLeft: e.shufflesLeft,
    shufflesTotal: e.stage.shuffles,
    intermission: interShown,
    intermissionInfo,
  });
}

function handleEvents(e: RelicEngine): void {
  const store = useGameStore.getState();
  const events: RelicEvent[] = e.drainEvents();
  for (const ev of events) {
    switch (ev.type) {
      case "sfx":
        audio.sfx(ev.name);
        break;
      case "match":
        fxQueue.push({ type: "match", a: ev.a, b: ev.b, kind: ev.kind, gained: ev.gained, combo: ev.combo, mult: ev.mult });
        pathQueue.push({ type: "match", a: ev.a, b: ev.b, path: ev.path });
        break;
      case "comboTier":
        store.say(i18n.t("toast.comboTier", { tier: i18n.t(ev.tier.labelKey), mult: ev.tier.mult }), "gold");
        store.patch({ flash: { id: (store.flash?.id ?? 0) + 1, kind: "gold" } });
        kickCamera(ev.tier.mult >= 2.5 ? 0.3 : 0.16);
        break;
      case "hint":
        fxQueue.push({ type: "hint", a: ev.a, b: ev.b });
        pathQueue.push({ type: "hint", a: ev.a, b: ev.b, path: ev.path });
        break;
      case "blocked":
        fxQueue.push({ type: "blocked", a: ev.a, b: ev.b });
        break;
      case "shuffle":
        fxQueue.push({ type: "shuffle", auto: ev.auto });
        store.say(ev.auto ? i18n.t("toast.autoShuffle") : i18n.t("toast.shuffled"), ev.auto ? "green" : "gold");
        break;
      case "stageClear":
        fxQueue.push({ type: "stageClear", stage: ev.stage, bonus: ev.bonus, timeLeft: ev.timeLeft });
        store.patch({ flash: { id: (store.flash?.id ?? 0) + 1, kind: "gold" } });
        kickCamera(0.45);
        audio.duck(2.0, 0.07);
        if (ev.stage < 2) {
          intermissionInfo = { stage: ev.stage, bonus: ev.bonus, timeLeft: ev.timeLeft };
        } else {
          intermissionInfo = null;
        }
        break;
      case "victory":
        fxQueue.push({ type: "victory", bonus: ev.bonus, timeLeft: ev.timeLeft });
        kickCamera(0.75);
        audio.duck(3.2, 0.05);
        break;
      case "timeout":
        fxQueue.push({ type: "timeout" });
        store.patch({ flash: { id: (store.flash?.id ?? 0) + 1, kind: "red" } });
        break;
      case "stageStart":
      case "select":
      case "deselect":
      case "tick":
        break;
    }
  }
}

function finishRun(e: RelicEngine): void {
  overHandled = true;
  pushHud(true);
  const s = useGameStore.getState();
  const newBest = e.score > s.best;
  const best = Math.max(s.best, e.score);
  if (newBest) {
    save(BEST_KEY, best);
    initialBest = best;
  }
  const rk = rankOf(e.won, e.score, e.stagesCleared);
  const result: ResultInfo = {
    won: e.won,
    reason: e.overReason ?? "timeout",
    score: e.score,
    best,
    newBest: newBest && e.score > 0,
    rank: rk.rank,
    rankTitle: rk.title,
    rankTitleEn: rk.titleEn,
    stagesCleared: e.stagesCleared,
    stageReached: e.stageIndex + 1,
    matches: e.matches,
    totalPairs: 24 + 40 + 48,
    maxCombo: e.maxCombo,
    hintsUsed: e.hintsUsed,
    shufflesUsed: e.shufflesUsed,
    autoShuffles: e.autoShuffles,
    invalidTries: e.invalidTries,
    timeLeft: Math.max(0, Math.ceil(e.timeLeft)),
    clearBonus: e.clearBonus,
    victoryBonus: e.victoryBonus,
    elapsed: Math.round(e.elapsed * 10) / 10,
  };
  intermissionInfo = null;
  s.patch({ phase: "over", best, result, intermission: 0, intermissionInfo: null });
  audio.setScene("over");
}

/** 每帧由渲染循环调用（dt 秒）。 */
export function tickSession(dt: number): void {
  const s = useGameStore.getState();
  const e = engine;
  if (!e) return;
  if (s.phase !== "playing") return;
  acc = Math.min(acc + dt, 0.12);
  let steps = 0;
  while (acc >= TICK && steps < 8) {
    acc -= TICK;
    steps += 1;
    e.update(TICK);
    if (e.status === "over") break;
  }
  handleEvents(e);
  hudAcc += dt;
  if (hudAcc >= 0.05) {
    hudAcc = 0;
    pushHud();
  }
  if (e.status === "over" && !overHandled) finishRun(e);
}

/** QA：直接替换引擎（仅 ?debug=1 调试钩子使用）。 */
export function debugSetEngine(next: RelicEngine | null): void {
  engine = next;
  acc = 0;
  hudAcc = 0;
  overHandled = false;
  intermissionInfo = null;
  fxQueue.length = 0;
  pathQueue.length = 0;
  pushHud(true);
}
