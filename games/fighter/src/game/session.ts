/** 对局会话：驱动引擎固定步进、AI、输入、音频、UI 快照与视觉事件队列 */
import { FightAi } from "./ai";
import { audio } from "./audio";
import { DT, MAX_HP, METER_START, ROUNDS_TO_WIN, emptyInput } from "./constants";
import { FightEngine } from "./engine";
import { input } from "./input";
import { saveBest, useGameStore } from "./store";
import type { BannerVar } from "./store";
import type { FighterId, GameEvent, InputFrame, MatchConfig } from "./types";

export interface FxEvent {
  ev: GameEvent;
  time: number;
}

const fxQueue: FxEvent[] = [];
export const cameraFx = {
  trauma: 0,
  add(n: number) {
    this.trauma = Math.min(1, this.trauma + n);
  },
  clear() {
    this.trauma = 0;
  },
};

export function drainFx(): FxEvent[] {
  if (fxQueue.length === 0) return [];
  return fxQueue.splice(0, fxQueue.length);
}

let engine: FightEngine | null = null;
let ai: FightAi | null = null;
let acc = 0;
let seedCounter = 20261230;
let aiPaused = false;
let debugFrozen = false;
let matchCount = 0;
let bannerSeq = 0;
let flashSeq = 0;
let cutSeq = 0;
let bannerTimer: number | null = null;
let resultTimer: number | null = null;
let cutTimer: number | null = null;
let prevUiSig = "";

export function getEngine(): FightEngine | null {
  return engine;
}

function stripEdges(inp: InputFrame): InputFrame {
  return { ...inp, light: false, heavy: false, kick: false, special: false, uppercut: false, super: false };
}

function showBanner(
  kind: "round" | "fight" | "ko" | "perfect" | "timeup" | "super" | "draw",
  text: string,
  ms: number,
  subKey?: string,
  subVars?: Record<string, BannerVar>,
): void {
  const id = ++bannerSeq;
  useGameStore.getState().patch({ banner: { id, kind, text, subKey, subVars } });
  if (bannerTimer !== null) window.clearTimeout(bannerTimer);
  bannerTimer = window.setTimeout(() => {
    if (useGameStore.getState().banner?.id === id) useGameStore.getState().patch({ banner: null });
    bannerTimer = null;
  }, ms);
}

function triggerFlash(kind: "heavy" | "ko" | "super" | "victory" | "defeat" | "clash"): void {
  useGameStore.getState().patch({ flash: { id: ++flashSeq, kind } });
}

function setCutIn(side: 0 | 1, fighter: FighterId | null): void {
  if (cutTimer !== null) { window.clearTimeout(cutTimer); cutTimer = null; }
  if (fighter === null) {
    useGameStore.getState().patch({ cutIn: null });
    return;
  }
  const id = ++cutSeq;
  useGameStore.getState().patch({ cutIn: { id, side, fighter } });
  cutTimer = window.setTimeout(() => {
    if (useGameStore.getState().cutIn?.id === id) useGameStore.getState().patch({ cutIn: null });
    cutTimer = null;
  }, 1150);
}

function updateMusicScene(): void {
  if (!engine) return;
  const ph = useGameStore.getState().phase;
  if (ph === "menu") { audio.setScene("menu"); return; }
  if (ph === "paused") { audio.setScene("paused"); return; }
  if (ph === "over" || engine.phase === "matchOver") { audio.setScene("over"); return; }
  const [a, b] = engine.fighters;
  const matchPoint = engine.round >= 2 && (a.roundsWon === ROUNDS_TO_WIN - 1 || b.roundsWon === ROUNDS_TO_WIN - 1);
  audio.setScene(matchPoint ? "final" : "fight");
}

function pushFx(ev: GameEvent): void {
  fxQueue.push({ ev, time: performance.now() });
  if (fxQueue.length > 240) fxQueue.splice(0, fxQueue.length - 240);
}

function handleEvents(): void {
  if (!engine) return;
  const events = engine.drainEvents();
  const store = useGameStore.getState();
  for (const ev of events) {
    pushFx(ev);
    switch (ev.type) {
      case "round-announce": {
        audio.sfx("gong");
        showBanner(
          "round",
          `ROUND ${ev.round}`,
          1050,
          ev.round === 1 ? "banner.round1" : ev.round === 2 ? "banner.round2" : "banner.roundFinal",
        );
        updateMusicScene();
        break;
      }
      case "fight": {
        audio.sfx("round_start");
        showBanner("fight", "FIGHT!", 950, "banner.fightSub", { round: ev.round });
        break;
      }
      case "whoosh": {
        if (ev.move === "heavy") audio.sfx("whoosh3");
        else if (ev.move === "kick" || ev.move === "sweep") audio.sfx("whoosh2");
        else if (ev.move === "uppercut") audio.sfx("uppercut");
        else if (ev.move === "fireball" || ev.move === "super") { /* handled by cast/super start */ }
        else audio.sfx("whoosh1");
        break;
      }
      case "hit": {
        if (ev.blocked) {
          audio.sfx(Math.random() < 0.5 ? "block1" : "block2");
          cameraFx.add(0.06);
        } else if (ev.move === "kick" || ev.move === "sweep" || ev.move === "airKick") {
          audio.sfx(Math.random() < 0.5 ? "kick1" : "kick2");
          cameraFx.add(ev.heavy ? 0.36 : 0.18);
        } else if (ev.heavy) {
          audio.sfx(Math.random() < 0.5 ? "hit_heavy1" : "hit_heavy2");
          cameraFx.add(0.4);
        } else {
          audio.sfx(`hit_light${1 + Math.floor(Math.random() * 3)}` as "hit_light1" | "hit_light2" | "hit_light3");
          cameraFx.add(0.16);
        }
        break;
      }
      case "projectile-spawn": {
        audio.sfx("fireball_cast");
        cameraFx.add(0.08);
        break;
      }
      case "projectile-clash": {
        audio.sfx("fireball_hit");
        triggerFlash("clash");
        cameraFx.add(0.3);
        break;
      }
      case "projectile-end": {
        break;
      }
      case "super-start": {
        const f = engine.fighters[ev.side];
        setCutIn(ev.side, f.id);
        audio.sfx("super_charge");
        audio.duck(1.7, 0.35);
        cameraFx.add(0.22);
        break;
      }
      case "super-hit": {
        audio.sfx(`super_hit${1 + (ev.index % 3)}` as "super_hit1" | "super_hit2" | "super_hit3");
        cameraFx.add(ev.heavy ? 0.7 : 0.2);
        if (ev.heavy) triggerFlash("super");
        break;
      }
      case "super-end": {
        setCutIn(ev.side, null);
        break;
      }
      case "jump": {
        audio.sfx("jump");
        break;
      }
      case "land": {
        audio.sfx("land");
        if (ev.hard) cameraFx.add(0.12);
        break;
      }
      case "dash": {
        audio.sfx("whoosh2");
        break;
      }
      case "guard": break;
      case "ko": {
        audio.sfx("ko");
        audio.duck(1.5, 0.28);
        triggerFlash("ko");
        cameraFx.add(0.85);
        const winId = ev.winner === null ? null : engine.fighters[ev.winner].id;
        const winVar = winId ? { name: { key: `fighter.${winId}.name` } } : undefined;
        if (ev.reason === "time") {
          showBanner("timeup", "TIME UP", 1500, ev.winner === null ? "banner.timeDraw" : "banner.timeWin", winVar);
        } else {
          showBanner("ko", "K.O.", 1500, ev.winner === null ? undefined : "banner.koSub", winVar);
        }
        setCutIn(0, null);
        break;
      }
      case "round-end": {
        audio.sfx("bell");
        if (ev.perfect && store.phase !== "over") {
          window.setTimeout(() => {
            if (useGameStore.getState().phase === "playing" || useGameStore.getState().phase === "paused") {
              showBanner("perfect", "PERFECT", 1100, "banner.perfectSub");
            }
          }, 700);
        }
        break;
      }
      case "match-end": {
        const res = ev.result;
        const best = saveBest(res.score);
        if (resultTimer !== null) window.clearTimeout(resultTimer);
        useGameStore.getState().patch({ phase: "over", result: res, resultReady: false, best, cutIn: null, combo: null });
        if (bannerTimer !== null) { window.clearTimeout(bannerTimer); bannerTimer = null; }
        useGameStore.getState().patch({ banner: null });
        updateMusicScene();
        audio.sfx(res.playerWon ? "victory" : "defeat");
        triggerFlash(res.playerWon ? "victory" : "defeat");
        cameraFx.add(0.35);
        resultTimer = window.setTimeout(() => {
          useGameStore.getState().patch({ resultReady: true });
          resultTimer = null;
        }, 1500);
        break;
      }
    }
  }
}

function syncUi(force = false): void {
  if (!engine) return;
  const [a, b] = engine.fighters;
  const combo = a.comboHits >= 2
    ? { side: 0 as const, hits: a.comboHits, damage: Math.round(a.comboDamage) }
    : b.comboHits >= 2
      ? { side: 1 as const, hits: b.comboHits, damage: Math.round(b.comboDamage) }
      : null;
  const sig = `${engine.round}|${Math.ceil(engine.timeLeft)}|${a.roundsWon}|${b.roundsWon}|${Math.ceil(a.hp)}|${Math.ceil(b.hp)}|${Math.ceil(a.meter)}|${Math.ceil(b.meter)}|${combo ? `${combo.side}:${combo.hits}:${combo.damage}` : ""}`;
  if (!force && sig === prevUiSig) return;
  prevUiSig = sig;
  useGameStore.getState().patch({
    round: engine.round,
    timeLeft: Math.ceil(engine.timeLeft),
    rounds: [a.roundsWon, b.roundsWon],
    hp: [Math.max(0, a.hp), Math.max(0, b.hp)],
    meter: [a.meter, b.meter],
    combo,
  });
}

/* ------------------------------------------------------------ public api */

export function initSession(): void {
  useGameStore.getState().loadBest();
}

export function startMatch(overrides?: Partial<MatchConfig>): void {
  const st = useGameStore.getState();
  if (bannerTimer !== null) { window.clearTimeout(bannerTimer); bannerTimer = null; }
  if (resultTimer !== null) { window.clearTimeout(resultTimer); resultTimer = null; }
  if (cutTimer !== null) { window.clearTimeout(cutTimer); cutTimer = null; }
  const cfg: MatchConfig = {
    mode: overrides?.mode ?? st.mode,
    difficulty: overrides?.difficulty ?? st.difficulty,
    playerId: overrides?.playerId ?? st.playerId,
    opponentId: overrides?.opponentId ?? (overrides?.playerId ? (overrides.playerId === "yan" ? "lei" : "yan") : st.opponentId),
  };
  if (overrides) {
    useGameStore.getState().setConfig({ mode: cfg.mode, difficulty: cfg.difficulty, playerId: cfg.playerId, opponentId: cfg.opponentId });
  }
  seedCounter += 977;
  matchCount++;
  engine = new FightEngine(cfg);
  ai = cfg.mode === "cpu" ? new FightAi(cfg.difficulty, seedCounter) : null;
  acc = 0;
  prevUiSig = "";
  fxQueue.length = 0;
  aiPaused = false;
  cameraFx.clear();
  input.clear();
  audio.unlock();
  audio.setScene("fight");
  useGameStore.getState().patch({
    phase: "playing",
    round: 1,
    timeLeft: 60,
    rounds: [0, 0],
    hp: [MAX_HP, MAX_HP],
    meter: [METER_START, METER_START],
    combo: null,
    result: null,
    resultReady: false,
    banner: null,
    flash: null,
    cutIn: null,
  });
  engine.startMatch();
  handleEvents();
  syncUi(true);
}

export function retryMatch(): void {
  startMatch();
}

export function toMenu(): void {
  if (bannerTimer !== null) { window.clearTimeout(bannerTimer); bannerTimer = null; }
  if (resultTimer !== null) { window.clearTimeout(resultTimer); resultTimer = null; }
  if (cutTimer !== null) { window.clearTimeout(cutTimer); cutTimer = null; }
  engine = null;
  ai = null;
  acc = 0;
  fxQueue.length = 0;
  cameraFx.clear();
  input.clear();
  audio.sfx("ui");
  audio.setScene("menu");
  useGameStore.getState().patch({
    phase: "menu", banner: null, flash: null, cutIn: null, combo: null, result: null, resultReady: false,
  });
}

export function togglePause(): void {
  const st = useGameStore.getState();
  if (!engine) return;
  if (st.phase === "playing") {
    useGameStore.getState().patch({ phase: "paused" });
    input.clear();
    audio.setScene("paused");
    audio.sfx("ui");
  } else if (st.phase === "paused") {
    useGameStore.getState().patch({ phase: "playing" });
    audio.sfx("ui");
    updateMusicScene();
    input.clear();
  }
}

export function setMuted(muted: boolean): void {
  audio.setMuted(muted);
  useGameStore.getState().setMuted(muted);
}

export function toggleMuted(): void {
  setMuted(!useGameStore.getState().muted);
}

/** 由 Scene 每帧调用：推进引擎与 UI；返回本帧 P1 输入（供场景做预测表现） */
export function tickSession(delta: number): void {
  const st = useGameStore.getState();
  const pair = input.sample(st.mode === "2p" && st.phase === "playing");
  if (input.consumePadStart()) {
    if (st.phase === "playing" || st.phase === "paused") togglePause();
  }
  if (!engine || st.phase !== "playing") return;
  if (debugFrozen) return;

  // KO / 决胜一击慢动作：只放慢前段，收尾恢复正常速度
  const slow = engine.phase === "ko" && engine.phaseTimer > 96 ? 0.34 : 1;
  acc += Math.min(0.066, delta) * slow;
  let steps = 0;
  let first = true;
  while (acc >= DT && steps < 5) {
    const p1 = first ? pair.p1 : stripEdges(pair.p1);
    let p2: InputFrame;
    if (engine.cfg.mode === "cpu" && ai) {
      p2 = aiPaused ? emptyInput() : ai.decide(engine);
    } else {
      p2 = first ? pair.p2 : stripEdges(pair.p2);
    }
    engine.step(p1, p2);
    acc -= DT;
    steps++;
    first = false;
    handleEvents();
    if (useGameStore.getState().phase !== "playing") break;
  }
  if (acc > DT * 6) acc = 0;
  syncUi();
}

/** Debug / QA 钩子（?debug=1） */
export const debugApi = {
  engine: () => engine,
  start: (opts?: Partial<MatchConfig>) => startMatch(opts),
  retry: () => retryMatch(),
  menu: () => toMenu(),
  pause: () => togglePause(),
  skipIntro: () => engine?.debugStartFight(),
  setPos: (x0: number, x1: number) => engine?.setPositions(x0, x1),
  move: (side: 0 | 1, id: Parameters<FightEngine["debugMove"]>[1]) => engine?.debugMove(side, id),
  hp: (side: 0 | 1, hp: number) => engine?.debugSetHp(side, hp),
  meter: (side: 0 | 1, m: number) => engine?.debugSetMeter(side, m),
  setAiPaused: (paused: boolean) => { aiPaused = paused; },
  freeze: (frozen = true) => { debugFrozen = frozen; },
  step: (n = 1) => {
    if (!engine) return;
    for (let i = 0; i < n; i++) { engine.step(emptyInput(), emptyInput()); handleEvents(); }
    syncUi(true);
  },
  startMove: (side: 0 | 1, id: Parameters<FightEngine["debugMove"]>[1]) => { engine?.debugMove(side, id); },
  jump: (side: 0 | 1) => { engine?.debugJump(side); },
  setTime: (t: number) => { if (engine) engine.timeLeft = t; },
  store: useGameStore,
};

export { matchCount };
