/** 会话控制：持有当前引擎、固定步进循环（含命中定格）、UI 阶段切换、事件分发与最高分同步。 */
import { audio } from "./audio";
import { PHASES, TICK, type PhaseDef } from "./constants";
import { MoleEngine, type FxEvent, type InputState } from "./engine";
import { useGameStore, type ResultInfo } from "./store";

export const input: InputState = { swingSlot: -1, frenzy: false };

/** 会话层把引擎 fx 事件转发到这里，由场景的 Effects 组件每帧消费（渲染特效）。 */
export const fxQueue: FxEvent[] = [];
/** 铁盔被敲飞的事件（槽位 + 方向），由 MoleViews 消费做头盔飞行表现。 */
export const helmetFlies: { slot: number; dir: number }[] = [];
/** 星锤狂热里的自动敲击（由 Hammer 消费，让锤子自己甩向被敲飞的洞）。 */
export const autoSwings: { slot: number }[] = [];

const BEST_KEY = "fungame.mole.best.v1";
const COMBO_KEY = "fungame.mole.bestcombo.v1";
const MUTED_KEY = "fungame.mole.muted.v1";

let engine: MoleEngine | null = null;
let acc = 0;
let hudAcc = 0;
let overHandled = false;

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

let initialBest = 0;
let initialBestCombo = 0;

export function initSession(): void {
  initialBest = loadNum(BEST_KEY);
  initialBestCombo = loadNum(COMBO_KEY);
  const muted = loadNum(MUTED_KEY) === 1;
  useGameStore.getState().patch({
    best: initialBest,
    muted,
    phaseIndex: 0,
    phaseName: PHASES[0].name,
    phaseNameEn: PHASES[0].nameEn,
    time: 60,
    hearts: 3,
  });
  audio.setMuted(muted);
}

export function getEngine(): MoleEngine | null {
  return engine;
}

export function bestComboRecord(): number {
  return initialBestCombo;
}

export function startRun(seed?: number): void {
  audio.unlock();
  audio.startBgm();
  audio.sfx("ui");
  engine = new MoleEngine(seed);
  acc = 0;
  hudAcc = 0;
  overHandled = false;
  input.swingSlot = -1;
  input.frenzy = false;
  fxQueue.length = 0;
  helmetFlies.length = 0;
  autoSwings.length = 0;
  useGameStore.getState().patch({
    phase: "playing",
    score: 0,
    combo: 0,
    mult: 1,
    hearts: engine.hearts,
    time: engine.timeLeft,
    star: 0,
    starReady: false,
    frenzy: 0,
    phaseIndex: 0,
    phaseName: PHASES[0].name,
    phaseNameEn: PHASES[0].nameEn,
    result: null,
    toast: null,
    flash: null,
  });
  audio.setScene("playing");
}

export function retryRun(): void {
  startRun();
}

export function toMenu(): void {
  audio.sfx("ui");
  audio.setScene("menu");
  engine = null;
  fxQueue.length = 0;
  helmetFlies.length = 0;
  autoSwings.length = 0;
  useGameStore.getState().patch({ phase: "menu", result: null, toast: null, flash: null });
}

export function togglePause(): void {
  const s = useGameStore.getState();
  if (s.phase === "playing") {
    s.setPhase("paused");
    audio.setScene("paused");
    audio.sfx("ui");
  } else if (s.phase === "paused") {
    s.setPhase("playing");
    audio.setScene("playing");
    audio.sfx("ui");
  }
}

export function setMuted(muted: boolean): void {
  audio.setMuted(muted);
  save(MUTED_KEY, muted ? 1 : 0);
  useGameStore.getState().patch({ muted });
}

function pushHud(force = false): void {
  const e = engine;
  if (!e) return;
  const s = useGameStore.getState();
  const timeShown = Math.max(0, Math.ceil(e.timeLeft));
  const ph: PhaseDef = e.phase;
  const frenzyShown = Math.round(e.frenzyT * 10) / 10;
  if (
    !force &&
    s.score === e.score &&
    s.combo === e.combo &&
    s.mult === e.mult &&
    s.hearts === e.hearts &&
    s.time === timeShown &&
    s.star === e.star &&
    s.starReady === e.starReady &&
    s.frenzy === frenzyShown &&
    s.phaseIndex === e.phaseIndex
  ) {
    return;
  }
  s.patch({
    score: e.score,
    combo: e.combo,
    mult: e.mult,
    hearts: e.hearts,
    time: timeShown,
    star: e.star,
    starReady: e.starReady,
    frenzy: frenzyShown,
    phaseIndex: e.phaseIndex,
    phaseName: ph.name,
    phaseNameEn: ph.nameEn,
  });
}

function handleEvents(e: MoleEngine): void {
  const store = useGameStore.getState();
  for (const name of e.drainSfx()) {
    audio.sfx(name);
    if (name === "bomb") audio.duck(1.1, 0.05);
    else if (name === "star") audio.duck(0.7, 0.09);
    else if (name === "win" || name === "gameover") audio.duck(2.4, 0.05);
  }
  for (const ev of e.drainFx()) {
    fxQueue.push(ev);
    if (ev.kind === "clang") helmetFlies.push({ slot: ev.slot, dir: ev.dir ?? 1 });
    if (!e.swing && e.frenzyActive && (ev.kind === "bonk" || ev.kind === "golden" || ev.kind === "clang")) autoSwings.push({ slot: ev.slot });
    const fid = (store.flash?.id ?? 0) + 1;
    if (ev.kind === "bomb") store.patch({ flash: { id: fid, kind: "bomb" } });
    else if (ev.kind === "frenzy") store.patch({ flash: { id: fid, kind: "gold" } });
    else if (ev.kind === "over") store.patch({ flash: { id: fid, kind: ev.tone === "red" ? "red" : "gold" } });
    if (ev.kind === "phase") store.say(`阶段 ${(ev.n ?? 0) + 1} · ${ev.text ?? ""}`, "green");
    else if (ev.kind === "frenzy") store.say("星锤狂热！全部敲飞！", "gold");
  }
}

function finishRun(e: MoleEngine): void {
  overHandled = true;
  pushHud(true);
  const s = useGameStore.getState();
  const newBest = e.score > s.best;
  const best = Math.max(s.best, e.score);
  if (newBest) {
    save(BEST_KEY, best);
    initialBest = best;
  }
  if (e.maxCombo > initialBestCombo) {
    initialBestCombo = e.maxCombo;
    save(COMBO_KEY, initialBestCombo);
  }
  const result: ResultInfo = {
    score: e.score,
    best,
    newBest: newBest && e.score > 0,
    reason: e.overReason ?? "time",
    maxCombo: e.maxCombo,
    bonks: e.bonks,
    goldens: e.goldens,
    accuracy: e.accuracy,
    frenzyUses: e.frenzyUses,
    hearts: e.hearts,
    timeLeft: Math.max(0, Math.ceil(e.timeLeft)),
    escaped: e.escaped,
    bombsHit: e.bombsHit,
    phaseReached: e.phaseIndex + 1,
  };
  s.patch({ phase: "over", best, result });
  audio.setScene("over");
}

/** 每帧由渲染循环调用（dt 秒） */
export function tickSession(dt: number): void {
  const s = useGameStore.getState();
  const e = engine;
  if (!e) return;
  if (s.phase !== "playing") return;

  if (e.hitstop > 0) {
    e.hitstop = Math.max(0, e.hitstop - dt);
  } else {
    acc = Math.min(acc + dt, 0.12);
    let steps = 0;
    while (acc >= TICK && steps < 8) {
      acc -= TICK;
      steps += 1;
      e.step(input);
      if (e.hitstop > 0) break;
    }
  }
  handleEvents(e);

  hudAcc += dt;
  if (hudAcc >= 0.05) {
    hudAcc = 0;
    pushHud();
  }

  if (e.status === "over" && !overHandled) finishRun(e);
}

/** QA：直接替换引擎（仅 ?debug=1 调试钩子使用） */
export function debugSetEngine(next: MoleEngine | null): void {
  engine = next;
  acc = 0;
  overHandled = false;
}
