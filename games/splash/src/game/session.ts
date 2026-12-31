/** 会话控制：把玩法引擎、音频、手感、特效队列、zustand UI 状态和最高分串起来。 */
import { audio } from "./audio";
import { decideBot } from "./bot";
import { MAX_HEARTS, OVER_PANEL_DELAY, tierProgress as tierProg } from "./constants";
import { engine } from "./engine";
import { feel } from "./feel";
import { i18n } from "./i18n";
import { loadBest, loadMuted, saveBest, saveMuted } from "./records";
import { pushCallout, pushFlash, useGameStore, type ResultInfo } from "./store";
import type { EngineSnapshot, GameEvent, HudSnapshot } from "./types";
import { pushVfx, VFX_COLORS, vfxQueue } from "./vfx";

let inited = false;
let overHandled = false;
let overDelay = 0;
let pendingResult: ResultInfo | null = null;
let botEnabled = false;

function applyHud(h: HudSnapshot): void {
  const s = useGameStore.getState();
  const speedTierName = i18n.t(`tier.${h.speedTier}`);
  const tierProgress = Math.round(tierProg(h.speed, h.speedTier) * 1000) / 1000;
  const comboRatio = Math.round(h.comboRatio * 50) / 50;
  if (
    s.score === h.score &&
    s.distance === h.distance &&
    s.starfish === h.starfish &&
    s.ducks === h.ducks &&
    s.hearts === h.hearts &&
    s.combo === h.combo &&
    s.mult === h.mult &&
    s.comboRatio === comboRatio &&
    s.speedTier === h.speedTier &&
    s.maxCombo === h.maxCombo &&
    s.speedTierName === speedTierName &&
    s.tierProgress === tierProgress
  ) {
    return;
  }
  s.patch({
    score: h.score,
    distance: h.distance,
    starfish: h.starfish,
    ducks: h.ducks,
    hearts: h.hearts,
    combo: h.combo,
    mult: h.mult,
    comboRatio,
    speedTier: h.speedTier,
    speedTierName,
    tierProgress,
    maxCombo: h.maxCombo,
  });
}

function finalizeRun(snap: EngineSnapshot): void {
  if (overHandled) return;
  overHandled = true;
  const s = useGameStore.getState();
  const prevBest = s.best;
  const isRecord = snap.score > prevBest.score;
  let nextBest = prevBest;
  if (isRecord) {
    nextBest = { score: snap.score, distance: snap.distance, starfish: snap.starfish, maxCombo: snap.maxCombo };
    saveBest(nextBest);
  }
  pendingResult = {
    score: snap.score,
    distance: snap.distance,
    starfish: snap.starfish,
    ducks: snap.ducks,
    maxCombo: snap.maxCombo,
    best: nextBest.score,
    prevBest: prevBest.score,
    isRecord,
    tier: snap.maxSpeedTier,
    tierName: i18n.t(`tier.${snap.maxSpeedTier}`),
    heartsLost: MAX_HEARTS - snap.hearts,
  };
  overDelay = OVER_PANEL_DELAY;
  useGameStore.getState().patch({
    phase: "over",
    overReady: false,
    result: pendingResult,
    best: nextBest,
    score: snap.score,
    distance: snap.distance,
    starfish: snap.starfish,
    ducks: snap.ducks,
    hearts: snap.hearts,
    combo: 0,
    mult: 1,
    maxCombo: snap.maxCombo,
  });
  audio.setScene("over");
}

function handleEvent(ev: GameEvent): void {
  switch (ev.type) {
    case "lane": {
      audio.sfx("lane", { rate: ev.dir > 0 ? 1.08 : 0.92 });
      feel.kickDip(0.035);
      pushVfx({ type: "wake", x: ev.from === 0 ? -1.5 : 1.5, y: 0.06, z: 0.4, power: 1.1 });
      break;
    }
    case "jump": {
      audio.sfx("jump", { rate: 0.97 + Math.random() * 0.06 });
      feel.punchFov(1.8);
      pushVfx({ type: "ring", x: ev.x, y: 0.06, z: 0.1, color: VFX_COLORS.water, radius: 0.45, grow: 1.6, life: 0.32 });
      pushVfx({ type: "splash", x: ev.x, y: 0.08, z: 0.25, count: 9, power: 2.8, color: VFX_COLORS.water });
      break;
    }
    case "land": {
      audio.sfx("land", { gain: ev.heavy ? 1.15 : 0.75 });
      feel.addTrauma(ev.heavy ? 0.16 : 0.05);
      feel.kickDip(ev.heavy ? 0.24 : 0.1);
      const count = ev.heavy ? 16 : 8;
      pushVfx({ type: "ring", x: ev.x, y: 0.06, z: 0.15, color: VFX_COLORS.white, radius: 0.5, grow: ev.heavy ? 2.8 : 1.8, life: 0.36 });
      pushVfx({ type: "splash", x: ev.x, y: 0.08, z: 0.2, count, power: ev.heavy ? 4.2 : 2.6, color: VFX_COLORS.water });
      break;
    }
    case "collect": {
      if (ev.kind === "starfish") {
        const rate = 1 + Math.min(ev.combo - 1, 14) * 0.045;
        audio.sfx("collect", { rate, gain: 0.9 + Math.min(ev.combo, 15) * 0.012 });
        pushVfx({ type: "sparkle", x: ev.x, y: ev.y, z: 0.15, count: 9 + Math.min(ev.combo, 8), power: 3.4, color: VFX_COLORS.gold });
        pushVfx({ type: "ring", x: ev.x, y: ev.y, z: 0.1, color: VFX_COLORS.gold, radius: 0.16, grow: 1.25 + Math.min(ev.combo, 10) * 0.035, life: 0.24, vertical: true });
        feel.punchFov(0.5);
        if (ev.milestone > 0) {
          audio.sfx("combo");
          pushCallout(
            i18n.t("callout.comboTitle", { combo: ev.combo }),
            i18n.t("callout.comboSub", { mult: ev.mult.toFixed(1) }),
            "gold",
          );
          pushFlash("collect");
          feel.addTrauma(0.07);
          feel.punchFov(1.6);
        }
      } else {
        audio.sfx("duck");
        pushVfx({ type: "sparkle", x: ev.x, y: ev.y, z: 0.15, count: 26, power: 5, color: VFX_COLORS.gold });
        pushVfx({ type: "confetti", x: ev.x, y: ev.y + 0.3, z: 0.2, count: 28, power: 5.5 });
        pushVfx({ type: "ring", x: ev.x, y: ev.y, z: 0.1, color: VFX_COLORS.gold, radius: 0.4, grow: 5.2, life: 0.5, vertical: true });
        feel.addTrauma(0.12);
        feel.punchFov(2.6);
        pushCallout(
          i18n.t("callout.duckTitle"),
          i18n.t(ev.healed ? "callout.duckHealed" : "callout.duckCombo"),
          "gold",
        );
        pushFlash("duck");
      }
      break;
    }
    case "hit": {
      audio.sfx("hit");
      audio.duck(1.15, 0.08);
      feel.addTrauma(0.62);
      feel.punchFov(5.5);
      feel.kickDip(0.28);
      pushFlash("hit");
      pushVfx({ type: "splash", x: ev.x, y: ev.y + 0.55, z: 0.45, count: 30, power: 5.4, color: VFX_COLORS.water });
      pushVfx({ type: "confetti", x: ev.x, y: ev.y + 0.8, z: 0.4, count: 14, power: 4.2 });
      pushVfx({ type: "ring", x: ev.x, y: 0.08, z: 0.3, color: VFX_COLORS.coral, radius: 0.5, grow: 4.5, life: 0.45 });
      if (ev.hearts > 0) {
        pushCallout(
          i18n.t("callout.hitTitle", { obstacle: i18n.t(`obstacle.${ev.kind}`) }),
          i18n.t("callout.hitSub", { hearts: ev.hearts }),
          "coral",
        );
      }
      break;
    }
    case "crash": {
      audio.sfx("crash");
      audio.duck(2.0, 0.04);
      feel.addTrauma(1);
      feel.punchFov(8);
      pushFlash("crash");
      pushVfx({ type: "splash", x: ev.x, y: 0.9, z: 0.5, count: 60, power: 7, color: VFX_COLORS.water });
      pushVfx({ type: "confetti", x: ev.x, y: 1.2, z: 0.5, count: 30, power: 6.5 });
      pushVfx({ type: "ring", x: ev.x, y: 0.08, z: 0.3, color: VFX_COLORS.coral, radius: 0.6, grow: 7, life: 0.6 });
      pushVfx({ type: "ring", x: ev.x, y: 0.08, z: 0.3, color: VFX_COLORS.white, radius: 0.4, grow: 5, life: 0.75 });
      break;
    }
    case "speedup": {
      audio.sfx("speedup");
      feel.punchFov(5.5);
      feel.addTrauma(0.16);
      pushCallout(i18n.t(`tier.${ev.tier}`), i18n.t("callout.speedSub", { tier: ev.tier + 1 }), "cyan");
      pushFlash("speedup");
      pushVfx({ type: "ring", x: 0, y: 0.07, z: -2, color: VFX_COLORS.cyan, radius: 1, grow: 8, life: 0.6 });
      pushVfx({ type: "confetti", x: 0, y: 2.2, z: 2, count: 30, power: 5.5 });
      pushVfx({ type: "sparkle", x: 0, y: 1.4, z: -4, count: 24, power: 5, color: VFX_COLORS.cyan });
      break;
    }
    case "combo-lost":
      break;
    case "start":
      break;
  }
}

export function initSession(): void {
  if (inited) return;
  inited = true;
  const best = loadBest();
  const muted = loadMuted();
  audio.setMuted(muted);
  useGameStore.getState().patch({ best, muted });
  engine.onHud = applyHud;
  engine.onGameOver = finalizeRun;
  engine.subscribe(handleEvent);
  engine.reset(20261229);
}

export function getEngine() {
  return engine;
}

/** 首次用户手势：解锁 AudioContext，开始循环 BGM */
export function unlockAudio(): void {
  audio.unlock();
  audio.startBgm();
}

export function startRun(seed?: number): void {
  audio.unlock();
  audio.startBgm();
  overHandled = false;
  overDelay = 0;
  pendingResult = null;
  feel.reset();
  vfxQueue.length = 0;
  botEnabled = false;
  engine.start(seed);
  useGameStore.getState().patch({
    phase: "playing",
    result: null,
    overReady: false,
    callout: null,
    flash: null,
    score: 0,
    distance: 0,
    starfish: 0,
    ducks: 0,
    hearts: MAX_HEARTS,
    combo: 0,
    mult: 1,
    maxCombo: 0,
    speedTier: 0,
    speedTierName: i18n.t("tier.0"),
    tierProgress: 0,
  });
  audio.setScene("playing");
  audio.sfx("start");
  pushCallout(i18n.t("callout.startTitle"), i18n.t("callout.startSub"), "cyan");
}

export function retryRun(): void {
  startRun();
}

export function toMenu(): void {
  audio.unlock();
  audio.startBgm();
  audio.sfx("ui");
  overHandled = false;
  pendingResult = null;
  botEnabled = false;
  engine.toMenu();
  feel.reset();
  vfxQueue.length = 0;
  useGameStore.getState().patch({
    phase: "menu",
    result: null,
    overReady: false,
    callout: null,
    flash: null,
    score: 0,
    distance: 0,
    starfish: 0,
    ducks: 0,
    combo: 0,
    mult: 1,
    maxCombo: 0,
  });
  audio.setScene("menu");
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
  saveMuted(muted);
  useGameStore.getState().patch({ muted });
}

/** 每帧由渲染循环调用（dt 秒，真实时间） */
export function tickSession(dt: number): void {
  const delta = Math.max(0, Math.min(dt, 0.1));
  feel.update(delta);
  const phase = useGameStore.getState().phase;
  if (phase === "playing") {
    if (botEnabled) {
      const act = decideBot(engine);
      if (act) engine.action(act);
    }
    engine.update(delta);
  } else if (phase === "over") {
    engine.update(delta);
    if (!useGameStore.getState().overReady) {
      overDelay -= delta;
      if (overDelay <= 0) {
        useGameStore.getState().patch({ overReady: true });
        const res = pendingResult;
        if (res) {
          audio.sfx(res.isRecord ? "record" : "gameover");
          if (res.isRecord) audio.duck(2.2, 0.04);
        }
      }
    }
  }
}

/** 调试 / QA：自动试玩开关（只通过 engine.action 操作） */
export function setBot(enabled: boolean): void {
  botEnabled = enabled;
}

/** 调试 / QA：立即显示结算面板（跳过撞击慢动作等待） */
export function revealOverNow(): void {
  if (useGameStore.getState().phase === "over" && !useGameStore.getState().overReady) {
    overDelay = 0;
  }
}

export function isBotEnabled(): boolean {
  return botEnabled;
}
