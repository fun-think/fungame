/** 会话与比赛流程：倒计时、输入采样、事件反馈（音效 / 横幅 / 震动 / 计分）、大奖赛积分与结算。 */
import { audio, type BgmName } from "./audio";
import {
  CC_BY_VALUE,
  CHAR_BY_ID,
  CHARACTERS,
  CUPS,
  CUP_BY_ID,
  PLACE_POINTS,
  PLACE_SCORE,
  SCORE_COIN,
  SCORE_DRIFT,
  SCORE_HIT,
  SCORE_TRICK,
  TRACK_BY_ID,
  formatTime,
} from "./data";
import { RaceEngine, engineResultRows } from "./engine";
import { charName, i18n, itemName } from "./i18n";
import { feel } from "./feel";
import { clearFx, pushFx } from "./fx";
import { input } from "./input";
import { ITEMS } from "./items";
import { cancelDrift, grantBoost, type DriveInput, type SimEvent } from "./physics";
import { loadMuted, loadRecords, sanitizeRecords, saveMuted, saveRecords } from "./records";
import { getTrackRuntime } from "./runtime";
import { pushBanner, pushToast, useGame, type SessionStats } from "./store";
import type {
  CcClass,
  CupId,
  CupStanding,
  FinalResultInfo,
  HudSnapshot,
  Mode,
  RaceResultInfo,
  RaceResultRow,
  Records,
  TrackDef,
} from "./types";

interface CupTotals {
  drifts: number;
  tricks: number;
  hits: number;
  coins: number;
  topSpeed: number;
  bestLap: number;
}

interface Snapshot {
  standings: CupStanding[];
  totalScore: number;
  cupTotals: CupTotals;
  racesFinished: number;
  records: Records;
}

interface Live {
  engine: RaceEngine | null;
  trackId: string | null;
  countdown: number;
  cStage: number;
  rocketAt: number | null;
  prevAccel: boolean;
  stats: SessionStats;
  cupTotals: CupTotals;
  snapshot: Snapshot | null;
  finishedHandled: boolean;
  hudAcc: number;
  racesFinished: number;
  seedBase: number;
  raceSeed: number;
  boltSfxPlayed: boolean;
}

const emptyStats = (): SessionStats => ({
  drifts: 0,
  tricks: 0,
  hits: 0,
  coins: 0,
  topSpeed: 0,
  bestLap: 0,
  actionScore: 0,
});

const emptyTotals = (): CupTotals => ({ drifts: 0, tricks: 0, hits: 0, coins: 0, topSpeed: 0, bestLap: 0 });

const L: Live = {
  engine: null,
  trackId: null,
  countdown: 0,
  cStage: 0,
  rocketAt: null,
  prevAccel: false,
  stats: emptyStats(),
  cupTotals: emptyTotals(),
  snapshot: null,
  finishedHandled: false,
  hudAcc: 0,
  racesFinished: 0,
  seedBase: 1,
  raceSeed: 1,
  boltSfxPlayed: false,
};

let persistHook: ((data: unknown) => void) | null = null;
let debugFrozen = false;
export function setPersistHook(fn: (data: unknown) => void): void {
  persistHook = fn;
}

function persistRecords(records: Records): void {
  saveRecords(records);
  persistHook?.(exportSave(records));
}

export function exportSave(records?: Records): unknown {
  return { v: 1, records: records ?? useGame.getState().records };
}

export function importSave(data: unknown): void {
  const raw = (data as { records?: unknown } | null)?.records ?? data;
  if (!raw || typeof raw !== "object") return;
  const records = sanitizeRecords(raw);
  const st = useGame.getState();
  st.setRecords(records);
  st.setSetup({ characterId: records.characterId, cc: records.cc, autoAccel: records.autoAccel });
  saveRecords(records);
}

export function getLiveEngine(): RaceEngine | null {
  return L.engine;
}

export function getLiveRuntime() {
  return L.engine ? L.engine.tr : null;
}

export function getLiveStats(): SessionStats {
  return L.stats;
}

function randomSeed(): number {
  return ((Date.now() & 0x7fffffff) ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0 || 20261230;
}

function zeroStandings(playerCharId: string): CupStanding[] {
  const ids = [playerCharId, ...CHARACTERS.filter((c) => c.id !== playerCharId).map((c) => c.id)];
  return ids.map((id) => ({ id, pts: 0, racePts: [], bestPlace: 8 }));
}

function sortStandings(list: CupStanding[]): CupStanding[] {
  return [...list].sort((a, b) => b.pts - a.pts || a.bestPlace - b.bestPlace || b.racePts.length - a.racePts.length);
}

function cloneStandings(list: CupStanding[]): CupStanding[] {
  return list.map((s) => ({ ...s, racePts: [...s.racePts] }));
}

/* ------------------------------------------------------------------ */
/* 初始化与菜单配置                                                     */
/* ------------------------------------------------------------------ */

export function initSession(): void {
  const records = loadRecords();
  const muted = loadMuted();
  const st = useGame.getState();
  st.setRecords(records);
  st.patch({ muted, setup: { ...st.setup, characterId: records.characterId, cc: records.cc, autoAccel: records.autoAccel } });
  audio.setMuted(muted);
  audio.playBgm("bgm_menu");
  audio.setScene("menu");
}

export function unlockAudio(): void {
  audio.unlock();
}

export function applyHostMuted(muted: boolean): void {
  audio.setMuted(muted);
  useGame.getState().patch({ muted });
}

export function setMuted(muted: boolean): void {
  saveMuted(muted);
  applyHostMuted(muted);
}

export function toggleMute(): void {
  const st = useGame.getState();
  setMuted(!st.muted);
  if (!st.muted) {
    audio.unlock();
    audio.sfx("ui");
  }
}

function savePrefs(): void {
  const { records, setup } = useGame.getState();
  const next: Records = { ...records, characterId: setup.characterId, cc: setup.cc, autoAccel: setup.autoAccel };
  persistRecords(next);
  useGame.getState().setRecords(next);
}

export function setMode(mode: Mode): void {
  const st = useGame.getState();
  if (st.phase !== "menu") return;
  audio.sfx("ui");
  if (mode === "gp") {
    const cup = CUP_BY_ID[st.setup.cupId];
    st.setSetup({ mode, trackId: cup.tracks[0] });
  } else {
    const track = TRACK_BY_ID[st.setup.trackId] ?? TRACK_BY_ID[CUPS[0].tracks[0]];
    st.setSetup({ mode, trackId: track.id, cupId: track.cup });
  }
}

export function selectCup(cupId: CupId): void {
  const st = useGame.getState();
  if (st.phase !== "menu") return;
  audio.sfx("select");
  const cup = CUP_BY_ID[cupId];
  st.setSetup({ cupId, trackId: st.setup.mode === "gp" ? cup.tracks[0] : st.setup.trackId });
  if (st.setup.mode === "single") {
    // 单场模式选杯：默认跳到该杯第一条赛道
    st.setSetup({ trackId: cup.tracks[0] });
  }
  audio.playBgm("bgm_menu");
}

export function selectTrack(trackId: string): void {
  const st = useGame.getState();
  if (st.phase !== "menu") return;
  const track = TRACK_BY_ID[trackId];
  if (!track) return;
  audio.sfx("select");
  st.setSetup({ trackId: track.id, cupId: track.cup });
}

export function selectCharacter(id: string): void {
  const st = useGame.getState();
  if (st.phase !== "menu" || !CHAR_BY_ID[id]) return;
  audio.sfx("select");
  st.setSetup({ characterId: id });
  savePrefs();
}

export function selectCc(cc: CcClass): void {
  const st = useGame.getState();
  if (st.phase !== "menu") return;
  audio.sfx("select");
  st.setSetup({ cc });
  savePrefs();
}

export function toggleAutoAccel(): void {
  const st = useGame.getState();
  if (st.phase !== "menu") return;
  audio.sfx("ui");
  st.setSetup({ autoAccel: !st.setup.autoAccel });
  savePrefs();
}

/* ------------------------------------------------------------------ */
/* 开始比赛 / 大奖赛                                                   */
/* ------------------------------------------------------------------ */

export function startGrandPrix(cupId?: CupId, seed?: number): void {
  const st = useGame.getState();
  const cup = cupId ?? st.setup.cupId;
  const cupDef = CUP_BY_ID[cup];
  L.seedBase = seed ?? randomSeed();
  L.racesFinished = 0;
  L.cupTotals = emptyTotals();
  st.setSetup({ mode: "gp", cupId: cup, trackId: cupDef.tracks[0] });
  st.patch({
    raceIndex: 0,
    raceCount: cupDef.tracks.length,
    raceIds: [...cupDef.tracks],
    cupStandings: zeroStandings(st.setup.characterId),
    totalScore: 0,
    liveScore: 0,
    scoreBeforeRace: 0,
    raceResult: null,
    finalResult: null,
  });
  audio.unlock();
  beginRace();
}

export function startSingleRace(trackId?: string, seed?: number): void {
  const st = useGame.getState();
  const track = TRACK_BY_ID[trackId ?? st.setup.trackId] ?? TRACK_BY_ID[CUPS[0].tracks[0]];
  L.seedBase = seed ?? randomSeed();
  L.racesFinished = 0;
  L.cupTotals = emptyTotals();
  st.setSetup({ mode: "single", trackId: track.id, cupId: track.cup });
  st.patch({
    raceIndex: 0,
    raceCount: 1,
    raceIds: [track.id],
    cupStandings: zeroStandings(st.setup.characterId),
    totalScore: 0,
    liveScore: 0,
    scoreBeforeRace: 0,
    raceResult: null,
    finalResult: null,
  });
  audio.unlock();
  beginRace();
}

/** 当前模式的主按钮（菜单里的「开始大奖赛 / 开始竞速」） */
export function startFromMenu(): void {
  const st = useGame.getState();
  if (st.setup.mode === "gp") startGrandPrix(st.setup.cupId);
  else startSingleRace(st.setup.trackId);
}

function beginRace(): void {
  const st = useGame.getState();
  const setup = st.setup;
  const raceIndex = st.raceIndex;
  const trackId = st.raceIds[raceIndex] ?? setup.trackId;
  const track: TrackDef = TRACK_BY_ID[trackId];
  const tr = getTrackRuntime(trackId);
  const ccDef = CC_BY_VALUE[setup.cc];
  const seed = (L.seedBase + raceIndex * 7919) >>> 0;
  L.raceSeed = seed;
  L.trackId = trackId;
  L.engine = new RaceEngine({
    tr,
    cc: setup.cc,
    playerCharId: setup.characterId,
    seed,
    aiSkill: ccDef.aiSkill,
    autoPlayer: false,
  });
  L.countdown = 3.6;
  L.cStage = 0;
  L.rocketAt = null;
  L.prevAccel = false;
  L.stats = emptyStats();
  L.finishedHandled = false;
  L.hudAcc = 0;
  L.boltSfxPlayed = false;
  const snapRecords = useGame.getState().records;
  L.snapshot = {
    standings: cloneStandings(useGame.getState().cupStandings),
    totalScore: useGame.getState().totalScore,
    cupTotals: { ...L.cupTotals },
    racesFinished: L.racesFinished,
    records: { ...snapRecords, bestLapByTrack: { ...snapRecords.bestLapByTrack }, cupBest: { ...snapRecords.cupBest } },
  };
  feel.reset();
  clearFx();
  audio.unlock();
  audio.setScene("playing");
  audio.playBgm(CUP_BY_ID[track.cup].bgm as BgmName);
  audio.setEngine(false, 0, false, 0);

  const hud = L.engine.getHud();
  hud.countdown = 3.6;
  pushBanner({ kind: "countdown", title: "3", sub: i18n.t("banner.ready"), tone: "white" });
  audio.sfx("countdown");
  useGame.getState().patch({
    raceNonce: useGame.getState().raceNonce + 1,
    phase: "playing",
    screen: "countdown",
    setup: { ...setup, trackId, cupId: track.cup },
    raceResult: null,
    finalResult: null,
    hud,
    liveScore: useGame.getState().totalScore,
    scoreBeforeRace: useGame.getState().totalScore,
  });
  window.setTimeout(() => {
    const cur = useGame.getState().banner;
    if (cur && cur.kind === "countdown" && cur.title === "3") useGame.getState().clearBanner(cur.id);
  }, 1050);
}

/* ------------------------------------------------------------------ */
/* 流程控制                                                            */
/* ------------------------------------------------------------------ */

export function tickSession(rawDelta: number): void {
  input.pollGamepad();
  const st = useGame.getState();
  if (st.phase !== "playing") {
    clearEdges();
    audio.setEngine(false, 0, false, 0);
    audio.updateEngine();
    return;
  }
  const dt = Math.max(0, Math.min(rawDelta, 0.05));

  if (st.screen === "countdown") {
    tickCountdown(dt);
    clearEdges();
    audio.setEngine(false, 0, false, 0);
    audio.updateEngine();
    return;
  }
  if (st.screen !== "racing" || !L.engine) {
    clearEdges();
    return;
  }
  if (debugFrozen) {
    clearEdges();
    L.hudAcc += dt;
    if (L.hudAcc >= 0.045) {
      L.hudAcc = 0;
      pushHud();
    }
    audio.setEngine(false, 0, false, 0);
    audio.updateEngine();
    return;
  }

  const engine = L.engine;
  const steer = input.steer();
  const accelRaw = input.rawAccel();
  const brake = input.rawBrake();
  const driftRaw = input.rawDrift();
  const driftPressed = input.driftPressed();
  const itemPressed = input.itemPressed();
  clearEdges();

  const auto = st.setup.autoAccel;
  const drive: DriveInput = {
    throttle: auto ? 1 : accelRaw ? 1 : 0,
    brake,
    steer,
    drift: driftRaw,
    driftPressed,
    itemPressed,
  };
  engine.update(dt, drive);
  const events = engine.drainEvents();
  if (events.length) handleEvents(events);

  L.hudAcc += dt;
  if (L.hudAcc >= 0.045) {
    L.hudAcc = 0;
    pushHud();
  }

  const p = engine.racers[0];
  audio.setEngine(true, p.speed / (engine.ccSpeed * 1.55), p.drifting, p.boostTime > 0 ? 1 : 0);
  audio.updateEngine();

  if (engine.playerFinished && !L.finishedHandled) {
    L.finishedHandled = true;
    finishRace();
  }
}

function clearEdges(): void {
  input.clearPressed();
  input.touchDriftEdge = false;
  input.touchItemEdge = false;
  input.clearGamepadEdges();
}

function tickCountdown(dt: number): void {
  const engine = L.engine;
  if (!engine) return;
  const accelDown = input.isDown("KeyW", "ArrowUp") || input.touchGas || input.gamepadThrottle;
  if (accelDown && !L.prevAccel) L.rocketAt = L.countdown;
  L.prevAccel = accelDown;

  L.countdown -= dt;
  if (L.cStage === 0 && L.countdown <= 2.6) {
    L.cStage = 1;
    pushBanner({ kind: "countdown", title: "2", sub: i18n.t("banner.ready"), tone: "white" });
    audio.sfx("countdown");
    const cur = useGame.getState().banner;
    window.setTimeout(() => {
      const b = useGame.getState().banner;
      if (b && b.id === cur?.id) useGame.getState().clearBanner(b.id);
    }, 1050);
  } else if (L.cStage === 1 && L.countdown <= 1.6) {
    L.cStage = 2;
    pushBanner({ kind: "countdown", title: "1", sub: i18n.t("banner.fullThrottle"), tone: "cyan" });
    audio.sfx("countdown", { rate: 1.12 });
    const cur = useGame.getState().banner;
    window.setTimeout(() => {
      const b = useGame.getState().banner;
      if (b && b.id === cur?.id) useGame.getState().clearBanner(b.id);
    }, 1050);
  } else if (L.cStage === 2 && L.countdown <= 0.6) {
    L.cStage = 3;
    engine.start();
    const rocket = L.rocketAt !== null && L.rocketAt <= 1.38 && L.rocketAt >= 0.7;
    if (rocket) {
      grantBoost(engine.racers[0], 1.0, 1.32);
      pushBanner({ kind: "rocket", title: i18n.t("banner.rocket"), sub: i18n.t("banner.rocketSub"), tone: "gold" });
      audio.sfx("spinBoost");
      audio.sfx("go", { gain: 0.7 });
      feel.flashScreen("boost");
    } else {
      pushBanner({ kind: "go", title: i18n.t("banner.go"), sub: i18n.t("banner.goSub"), tone: "gold" });
      audio.sfx("go");
    }
    useGame.getState().patch({ screen: "racing" });
    pushHud();
    const cur = useGame.getState().banner;
    window.setTimeout(() => {
      const b = useGame.getState().banner;
      if (b && b.id === cur?.id) useGame.getState().clearBanner(b.id);
    }, 1200);
  }
  // 倒计时期间低频刷新 HUD 的倒计时数值
  L.hudAcc += dt;
  if (L.hudAcc >= 0.08) {
    L.hudAcc = 0;
    pushHud();
  }
}

function pushHud(): void {
  const engine = L.engine;
  if (!engine) return;
  const hud: HudSnapshot = engine.getHud();
  if (useGame.getState().screen === "countdown") hud.countdown = Math.max(0, L.countdown - 0.6);
  const ccMul = CC_BY_VALUE[useGame.getState().setup.cc].scoreMul;
  const liveScore = useGame.getState().scoreBeforeRace + Math.round(L.stats.actionScore * ccMul);
  useGame.getState().patch({ hud, liveScore });
}

export function pause(): void {
  const st = useGame.getState();
  if (st.phase !== "playing" || (st.screen !== "racing" && st.screen !== "countdown")) return;
  audio.sfx("ui");
  audio.setEngine(false, 0, false, 0);
  audio.setScene("paused");
  st.patch({ phase: "paused" });
}

export function resume(): void {
  const st = useGame.getState();
  if (st.phase !== "paused") return;
  audio.sfx("ui");
  audio.setScene("playing");
  st.patch({ phase: "playing" });
}

export function pauseOrResume(): void {
  const st = useGame.getState();
  if (st.phase === "paused") resume();
  else if (st.phase === "playing") pause();
}

/** 下一场大奖赛比赛（仅在中间场次结算面板可用） */
export function nextRace(): void {
  const st = useGame.getState();
  if (st.phase !== "playing" || st.screen !== "raceResult") return;
  if (st.raceIndex >= st.raceCount - 1) return;
  audio.sfx("start");
  useGame.getState().patch({ raceIndex: st.raceIndex + 1, raceResult: null });
  beginRace();
}

/** 结算界面「再来一次 / 同一杯赛」：以新的随机种子重新开始整个模式 */
export function retryRun(): void {
  const st = useGame.getState();
  if (st.setup.mode === "gp") startGrandPrix(st.setup.cupId);
  else startSingleRace(st.setup.trackId);
}

/** 重开当前这一场（回滚本场已结算的积分与得分） */
export function restartCurrentRace(): void {
  const st = useGame.getState();
  if (L.snapshot) {
    const snap = L.snapshot;
    const restoredRecords: Records = { ...snap.records, bestLapByTrack: { ...snap.records.bestLapByTrack }, cupBest: { ...snap.records.cupBest } };
    useGame.getState().patch({
      cupStandings: cloneStandings(snap.standings),
      totalScore: snap.totalScore,
      liveScore: snap.totalScore,
      scoreBeforeRace: snap.totalScore,
      raceResult: null,
      finalResult: null,
      records: restoredRecords,
    });
    persistRecords(restoredRecords);
    L.cupTotals = { ...snap.cupTotals };
    L.racesFinished = snap.racesFinished;
  }
  if (st.setup.mode === "single" || st.phase === "over") {
    if (st.phase === "over") {
      if (st.setup.mode === "gp") startGrandPrix(st.setup.cupId);
      else startSingleRace(st.setup.trackId);
      return;
    }
  }
  audio.sfx("start");
  useGame.getState().patch({ raceIndex: st.raceIndex, raceCount: st.raceCount });
  beginRace();
}

/** 宿主 restart 指令：比赛中重开本场；结束后按当前模式重新开始 */
export function hostRestart(): void {
  const st = useGame.getState();
  if (st.phase === "over" || st.phase === "menu") {
    if (st.phase === "menu") startFromMenu();
    else retryRun();
    return;
  }
  restartCurrentRace();
}

/** 宿主 nextLevel 指令：中间场次结算后进入下一场，否则同 restart */
export function hostNextLevel(): void {
  const st = useGame.getState();
  if (st.phase === "playing" && st.screen === "raceResult") nextRace();
  else hostRestart();
}

/** 卡住时复位到赛道中央（C 键 / 触屏不提供） */
export function resetPlayer(): void {
  const engine = L.engine;
  const st = useGame.getState();
  if (!engine || st.phase !== "playing" || st.screen !== "racing") return;
  const p = engine.racers[0];
  if (p.finished) return;
  cancelDrift(p);
  p.x = 0;
  p.vx = 0;
  p.yOff = 0;
  p.vy = 0;
  p.airborne = false;
  p.glider = false;
  p.gliderPending = false;
  p.speed = Math.min(p.speed, engine.ccSpeed * 0.55);
  audio.sfx("ui");
}

export function toMenu(): void {
  const st = useGame.getState();
  if (st.phase === "menu") return;
  audio.sfx("ui");
  audio.setEngine(false, 0, false, 0);
  audio.updateEngine();
  audio.setScene("menu");
  audio.playBgm("bgm_menu");
  feel.reset();
  clearFx();
  L.engine = null;
  L.trackId = null;
  clearEdges();
  // 清理残留的计时横幅
  const cur = useGame.getState().banner;
  if (cur) useGame.getState().clearBanner(cur.id);
  useGame.getState().patch({
    phase: "menu",
    screen: "countdown",
    hud: null,
    raceResult: null,
    finalResult: null,
    cupStandings: [],
    totalScore: 0,
    liveScore: 0,
    scoreBeforeRace: 0,
    raceIndex: 0,
  });
}

/* ------------------------------------------------------------------ */
/* 比赛结束与结算                                                      */
/* ------------------------------------------------------------------ */

function finishRace(): void {
  const engine = L.engine;
  if (!engine) return;
  const st = useGame.getState();
  const setup = st.setup;
  const ccDef = CC_BY_VALUE[setup.cc];
  const trackId = engine.tr.def.id;
  engine.finishRemaining();

  const rowsRaw = engineResultRows(engine);
  const player = engine.racers[0];
  const place = player.place;
  const pts = PLACE_POINTS[place - 1] ?? 0;
  const action = L.stats.actionScore;
  const raceScore = Math.round((action + PLACE_SCORE[place - 1]) * ccDef.scoreMul);
  const totalScore = st.scoreBeforeRace + raceScore;
  const isFinal = setup.mode === "single" || st.raceIndex >= st.raceCount - 1;

  // 大奖赛积分榜
  const standings = cloneStandings(st.cupStandings);
  for (const row of rowsRaw) {
    const entry = standings.find((s) => s.id === row.id);
    if (!entry) continue;
    const p = PLACE_POINTS[row.place - 1] ?? 0;
    entry.pts += p;
    entry.racePts.push(p);
    entry.bestPlace = Math.min(entry.bestPlace, row.place);
  }
  const sorted = sortStandings(standings);

  const rows: RaceResultRow[] = rowsRaw.map((r) => ({
    id: r.id,
    name: r.name,
    isPlayer: r.isPlayer,
    place: r.place,
    points: PLACE_POINTS[r.place - 1] ?? 0,
    score: r.isPlayer ? raceScore : 0,
    finishTime: r.finishTime,
    bestLap: r.bestLap,
    topSpeed: r.topSpeed,
    drifts: r.drifts,
    tricks: r.tricks,
    hits: r.hits,
    finished: r.finished,
  }));

  // 累计统计
  L.racesFinished += 1;
  L.cupTotals = {
    drifts: L.cupTotals.drifts + L.stats.drifts,
    tricks: L.cupTotals.tricks + L.stats.tricks,
    hits: L.cupTotals.hits + L.stats.hits,
    coins: L.cupTotals.coins + L.stats.coins,
    topSpeed: Math.max(L.cupTotals.topSpeed, player.topSpeed),
    bestLap: L.cupTotals.bestLap <= 0 ? player.bestLap : Math.min(L.cupTotals.bestLap, player.bestLap),
  };

  // 纪录
  const prevRecords = st.records;
  const nextRecords: Records = {
    ...prevRecords,
    bestLapByTrack: { ...prevRecords.bestLapByTrack },
    cupBest: { ...prevRecords.cupBest },
  };
  const prevLap = prevRecords.bestLapByTrack[trackId] ?? 0;
  const newBestLap = player.bestLap > 0 && (prevLap <= 0 || player.bestLap < prevLap - 1e-4);
  if (newBestLap) nextRecords.bestLapByTrack[trackId] = player.bestLap;
  nextRecords.races = prevRecords.races + 1;
  if (place === 1) nextRecords.wins = prevRecords.wins + 1;
  const finalScore = setup.mode === "gp" ? totalScore : raceScore;
  const prevBest = prevRecords.bestScore;
  const newRecord = finalScore > prevBest;
  if (isFinal) {
    if (newRecord) nextRecords.bestScore = finalScore;
    if (setup.mode === "gp") {
      nextRecords.bestGP = Math.max(prevRecords.bestGP, totalScore);
      nextRecords.cupBest[setup.cupId] = Math.max(prevRecords.cupBest[setup.cupId] ?? 0, totalScore);
    }
  }
  nextRecords.characterId = setup.characterId;
  nextRecords.cc = setup.cc;
  nextRecords.autoAccel = setup.autoAccel;

  const raceResult: RaceResultInfo = {
    trackId,
    trackName: engine.tr.def.name,
    cc: setup.cc,
    mode: setup.mode,
    rows,
    playerPlace: place,
    playerPoints: pts,
    playerScore: raceScore,
    playerBestLap: player.bestLap,
    playerTime: player.finishTime,
    playerNewBestLap: newBestLap,
    standings: sorted,
    raceIndex: st.raceIndex,
    raceCount: st.raceCount,
    isFinal,
    seed: L.raceSeed,
  };

  let finalResult: FinalResultInfo | null = null;
  if (isFinal) {
    finalResult = {
      mode: setup.mode,
      cupId: setup.cupId,
      cupName: CUP_BY_ID[setup.cupId].name,
      cc: setup.cc,
      place,
      totalScore: finalScore,
      rows: sorted,
      playerChar: setup.characterId,
      topSpeed: L.cupTotals.topSpeed,
      totalDrifts: L.cupTotals.drifts,
      totalTricks: L.cupTotals.tricks,
      totalHits: L.cupTotals.hits,
      totalCoins: L.cupTotals.coins,
      bestLap: L.cupTotals.bestLap,
      newRecord,
      prevBest,
    };
  }

  persistRecords(nextRecords);
  audio.setEngine(false, 0, false, 0);
  audio.updateEngine();
  audio.setScene(isFinal ? "over" : "playing");
  if (isFinal) audio.sfx(place <= 3 ? "win" : "lose");
  else audio.sfx("finish");
  feel.flashScreen("finish");

  const curBanner = useGame.getState().banner;
  if (curBanner) useGame.getState().clearBanner(curBanner.id);
  useGame.getState().patch({
    phase: isFinal ? "over" : "playing",
    screen: isFinal ? "cupResult" : "raceResult",
    raceResult,
    finalResult,
    cupStandings: sorted,
    totalScore,
    liveScore: totalScore,
    records: nextRecords,
    hud: null,
  });
}

/* ------------------------------------------------------------------ */
/* 比赛事件 → 音效 / 横幅 / 计分                                        */
/* ------------------------------------------------------------------ */

function addActionScore(base: number): number {
  const ccMul = CC_BY_VALUE[useGame.getState().setup.cc].scoreMul;
  const gained = Math.round(base * ccMul);
  L.stats.actionScore += base;
  return gained;
}

function itemLabel(kind: string): string {
  if (kind in ITEMS) return itemName(kind);
  if (kind === "star") return i18n.t("hitKind.star");
  if (kind === "bump") return i18n.t("hitKind.bump");
  return i18n.t("hitKind.attack");
}

function handleEvents(events: SimEvent[]): void {
  const engine = L.engine;
  if (!engine) return;
  const st = useGame.getState();
  const ccMul = CC_BY_VALUE[st.setup.cc].scoreMul;
  const playerDist = engine.racers[0].dist;
  let scoreDirty = false;
  let boltPlayed = L.boltSfxPlayed;

  for (const ev of events) {
    const isP = ev.racer === 0;
    const otherIsP = ev.other === 0;
    switch (ev.type) {
      case "driftStart":
        if (isP) audio.sfx("driftStart");
        break;
      case "driftTierUp":
        if (isP) {
          const tier = ev.tier ?? 1;
          audio.sfx("driftTier", { rate: 1 + tier * 0.14 });
        }
        break;
      case "driftBoost": {
        if (isP) {
          const tier = ev.tier ?? 1;
          L.stats.drifts += 1;
          const g = addActionScore(SCORE_DRIFT[tier] ?? SCORE_DRIFT[1]);
          scoreDirty = true;
          audio.sfx("driftBoost", { rate: 0.92 + tier * 0.1 });
          feel.flashScreen("boost");
          if (tier >= 3) pushToast(i18n.t("toast.driftPurple", { g }), "purple");
          else if (tier === 2) pushToast(i18n.t("toast.driftOrange", { g }), "gold");
          else pushToast(i18n.t("toast.driftBlue", { g }), "cyan");
        }
        break;
      }
      case "trick":
        if (isP) audio.sfx("trick");
        break;
      case "trickBoost": {
        if (isP) {
          L.stats.tricks += 1;
          const g = addActionScore(SCORE_TRICK);
          scoreDirty = true;
          audio.sfx("driftBoost", { rate: 1.18 });
          feel.flashScreen("boost");
          pushToast(i18n.t("toast.trickBoost", { g }), "cyan");
        }
        break;
      }
      case "land":
        if (isP) audio.sfx("land", { gain: 0.85 });
        break;
      case "wall":
        if (isP) {
          const strength = ev.value ?? 0.5;
          audio.sfx("wall", { gain: 0.65 + strength * 0.35 });
          if (!ev.anti) feel.addTrauma(0.22 + strength * 0.22);
        }
        break;
      case "ramp":
        if (isP) audio.sfx("ramp");
        break;
      case "boostPad":
        if (isP) {
          addActionScore(5);
          scoreDirty = true;
          audio.sfx("pad");
          feel.flashScreen("pad");
        }
        break;
      case "coin":
        if (isP) {
          addActionScore(SCORE_COIN);
          L.stats.coins += 1;
          scoreDirty = true;
          audio.sfx("coin", { rate: 0.92 + (ev.value ?? 0) * 0.045 });
        }
        break;
      case "box":
        if (isP) {
          audio.sfx("box");
          pushFx({ kind: "box", dist: ev.dist ?? 0, x: ev.x ?? 0, radius: 1.6, color: "#7df3ff" });
        }
        break;
      case "itemGet":
        if (isP) audio.sfx("itemGet");
        break;
      case "itemUse":
        if (isP) audio.sfx("itemUse");
        break;
      case "starStart":
        if (isP) {
          {
            const pr = engine.racers[ev.racer ?? 0];
            if (pr) pushFx({ kind: "star", dist: pr.dist, x: pr.x, radius: 3.2, color: "#ffe27a" });
          }
          audio.sfx("star");
          feel.flashScreen("star");
          pushBanner({ kind: "star", title: i18n.t("banner.star"), sub: i18n.t("banner.starSub"), tone: "gold" });
        }
        break;
      case "boltStrike":
        if (isP) {
          audio.sfx("bolt");
          feel.flashScreen("bolt");
          feel.addTrauma(0.35);
          audio.duck(1.0, 0.45);
          pushBanner({ kind: "bolt", title: i18n.t("banner.bolt"), sub: i18n.t("banner.boltHitSub"), tone: "purple" });
        } else if (otherIsP && !boltPlayed) {
          boltPlayed = true;
          audio.sfx("bolt");
          feel.flashScreen("bolt");
          pushBanner({ kind: "bolt", title: i18n.t("banner.bolt"), sub: i18n.t("banner.boltSub"), tone: "purple" });
        }
        break;
      case "horn":
        if (typeof ev.dist === "number") {
          pushFx({ kind: "horn", dist: ev.dist, x: ev.x ?? 0, radius: 3.4, color: "#ffb02e" });
        }
        if (isP) audio.sfx("horn");
        break;
      case "meteorExplode": {
        if (typeof ev.dist === "number") {
          const big = ev.other === 2 && ev.value === 0;
          pushFx({ kind: "explosion", dist: ev.dist, x: ev.x ?? 0, radius: big ? 2.6 : 5.4, color: big ? "#7df3ff" : "#ff8a3d" });
        }
        const near = typeof ev.dist === "number" ? Math.abs(ev.dist - playerDist) < 30 : false;
        if (near || ev.other === 0 || isP) audio.sfx("explosion", { gain: near ? 0.85 : 0.45 });
        if (near) feel.addTrauma(0.25);
        break;
      }
      case "hit": {
        const kind = ev.kind ?? "hit";
        if (isP) {
          if (kind === "blocked") {
            audio.sfx("blocked");
          } else {
            audio.sfx("crash");
            feel.addTrauma(kind === "bolt" ? 0.3 : 0.55);
            feel.flashScreen("hit");
            audio.duck(0.8, 0.45);
            pushToast(i18n.t("toast.hitBy", { name: itemLabel(kind) }), "red");
          }
        } else if (otherIsP) {
          const tr = engine.racers[ev.racer ?? -1];
          if (tr) pushFx({ kind: "hit", dist: tr.dist, x: tr.x, radius: 1.9, color: "#ff6a4a" });
          L.stats.hits += 1;
          const g = addActionScore(SCORE_HIT);
          scoreDirty = true;
          audio.sfx("hit");
          const victim = engine.racers[ev.racer ?? -1];
          const victimName = victim ? charName(victim.id, victim.name) : i18n.t("common.opponent");
          pushToast(i18n.t("toast.hit", { name: victimName, g }), "green");
        }
        break;
      }
      case "bump":
        if (isP || otherIsP) {
          if (ev.anti) {
            audio.sfx("spinBoost");
            if (isP) {
              feel.flashScreen("boost");
              pushToast(i18n.t("toast.antiSpin"), "cyan");
            }
          } else {
            audio.sfx("bump");
            if (isP) feel.addTrauma(0.18);
          }
        } else if (ev.value === 0 && typeof ev.dist === "number" && Math.abs(ev.dist - playerDist) < 25) {
          // 飞盘撞墙
          audio.sfx("bump", { gain: 0.35, rate: 1.3 });
        }
        break;
      case "lap": {
        if (isP) {
          const lapDone = ev.lap ?? 1;
          const laps = engine.laps;
          const t = ev.time ?? 0;
          if (lapDone < laps) {
            if (lapDone === laps - 1) {
              pushBanner({ kind: "finalLap", title: i18n.t("banner.finalLap"), sub: i18n.t("banner.lastLap", { time: formatTime(t) }), tone: "red" });
              audio.sfx("finalLap");
            } else {
              pushBanner({ kind: "lap", title: i18n.t("banner.lap", { n: lapDone + 1 }), sub: i18n.t("banner.lastLap", { time: formatTime(t) }), tone: "cyan" });
              audio.sfx("lap");
            }
          }
        }
        break;
      }
      case "finish":
        // 结算由 finishRace 统一处理
        break;
      case "overtake":
        break;
      default:
        break;
    }
  }
  L.boltSfxPlayed = boltPlayed;
  if (scoreDirty) {
    const liveScore = st.scoreBeforeRace + Math.round(L.stats.actionScore * ccMul);
    useGame.getState().patch({ liveScore });
  }
}

/** 调试 / 自动演示用：生成一次跳过倒计时的 AI 整场比赛 */
export function debugFastSim(trackId: string, cc: CcClass, charId: string, seed = 20261230): {
  rows: { id: string; name: string; place: number; finishTime: number; bestLap: number; drifts: number; tricks: number; hits: number }[];
  time: number;
  topSpeed: number;
} {
  const tr = getTrackRuntime(trackId);
  const engine = new RaceEngine({ tr, cc, playerCharId: charId, seed, aiSkill: CC_BY_VALUE[cc].aiSkill, autoPlayer: true });
  engine.start();
  const dummy: DriveInput = { throttle: 1, brake: false, steer: 0, drift: false, driftPressed: false, itemPressed: false };
  let guard = 0;
  while (!engine.allFinished && guard++ < 60 * 200) {
    engine.update(1 / 30, dummy);
    engine.drainEvents();
    if (engine.playerFinished && !engine.allFinished) {
      engine.finishRemaining();
      break;
    }
  }
  const rows = engineResultRows(engine).map((r) => ({
    id: r.id, name: r.name, place: r.place, finishTime: r.finishTime, bestLap: r.bestLap, drifts: r.drifts, tricks: r.tricks, hits: r.hits,
  }));
  return { rows, time: engine.raceTime, topSpeed: engine.racers[0].topSpeed };
}

export { CHAR_BY_ID };


/* ------------------------------------------------------------------ */
/* 调试 / 截图探针辅助                                                 */
/* ------------------------------------------------------------------ */

/** 直接开始一场单场竞速并跳过倒计时（供 ?debug=1 探针使用） */
export function debugStartRace(trackId: string, cc: CcClass, charId: string, mode: Mode = "single"): void {
  useGame.getState().setSetup({ characterId: charId, cc, mode: "single" });
  startSingleRace(trackId, 20261230);
  const engine = L.engine;
  if (!engine) return;
  engine.autoPlayer = true;
  L.cStage = 3;
  L.countdown = 0.6;
  engine.start();
  const cur = useGame.getState().banner;
  if (cur) useGame.getState().clearBanner(cur.id);
  useGame.getState().patch({ screen: "racing" });
  for (let i = 0; i < 30; i++) tickSession(1 / 60);
  void mode;
}

/** 以固定步长推进当前比赛若干秒（自动玩家由 AI 操控，供截图 / QA 使用） */
export function debugAdvance(seconds: number): void {
  const engine = L.engine;
  if (!engine) return;
  engine.autoPlayer = true;
  const steps = Math.max(1, Math.min(3600, Math.round(seconds * 60)));
  for (let i = 0; i < steps; i++) {
    tickSession(1 / 60);
    if (useGame.getState().screen !== "racing") break;
  }
}

/** 直接跳到最终结算（调试用） */
export function debugFinishRace(): void {
  const engine = L.engine;
  if (!engine) return;
  engine.autoPlayer = true;
  if (!engine.started) {
    engine.start();
    useGame.getState().patch({ screen: "racing" });
  }
  let guard = 0;
  while (!engine.playerFinished && guard++ < 60 * 240) {
    tickSession(1 / 60);
    if (useGame.getState().phase === "over") break;
  }
  if (engine.playerFinished && !L.finishedHandled) {
    L.finishedHandled = true;
    finishRace();
  }
}

export function debugNextRace(): void {
  nextRace();
}

export function debugSetAuto(v: boolean): void {
  if (L.engine) L.engine.autoPlayer = v;
}


/** 冻结 / 恢复模拟（调试截图：镜头与 HUD 仍可更新） */
export function debugFreeze(v: boolean): void {
  debugFrozen = v;
}

export type DebugUntilKind = "glider" | "airborne" | "drifting" | "anti" | "star" | "item" | "targeting";

/** 自动推进直到玩家进入指定状态（供 QA 截图与验证） */
export function debugAdvanceUntil(kind: DebugUntilKind, maxSeconds = 45, advanceFirst = 0): boolean {
  const engine = L.engine;
  if (!engine) return false;
  engine.autoPlayer = true;
  if (advanceFirst > 0) debugAdvance(advanceFirst);
  const pred = (): boolean => {
    const p = engine.racers[0];
    const e = engine;
    switch (kind) {
      case "glider": return p.glider && p.airborne;
      case "airborne": return p.airborne;
      case "drifting": return p.drifting && p.driftTier >= 1;
      case "anti": return p.inAnti && !p.airborne;
      case "star": return p.starTime > 0;
      case "item": return !!p.item;
      case "targeting": return e.projectiles.some((pr) => pr.target === 0 && pr.owner !== 0);
      default: return false;
    }
  };
  const steps = Math.round(maxSeconds * 60);
  for (let i = 0; i < steps; i++) {
    if (pred()) return true;
    tickSession(1 / 60);
    if (useGame.getState().screen !== "racing") break;
  }
  return pred();
}
