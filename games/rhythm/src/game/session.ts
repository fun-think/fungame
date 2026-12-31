/** 会话控制：曲目选择、倒计时 / 暂停 / 结算、Web Audio 时钟同步、引擎事件分发与最高分持久化。 */
import { audio } from "./audio";
import { APPROACH, FEVER_TIME, FX_SCORE, LANES, SPEED, WINDOWS } from "./constants";
import { loadChart, loadManifest } from "./chart";
import { RhythmEngine, rankFor } from "./engine";
import { i18n } from "./i18n";
import { applyResult, loadMuted, loadOffset, loadPick, loadRecords, persistRecords, recordKey, saveMuted, saveOffset, savePick } from "./records";
import { useGameStore, type JudgePopup, type ResultInfo } from "./store";
import type { Chart, Difficulty, EngineEvent, EngineResult, PointKind, SongMeta } from "./types";

export const fxQueue: EngineEvent[] = [];
/** 每条轨最近一次命中的时间（performance.now() / 1000），供 3D 乐队与特效做脉冲 */
export const lanePulse: number[] = [0, 0, 0, 0];
/** 星拍命中脉冲（秒）与序号 */
export const starPulse = { at: -100, id: 0 };
/** 渲染用：当前谱面与引擎 */
let currentChart: Chart | null = null;
let engine: RhythmEngine | null = null;
let audioBuf: AudioBuffer | null = null;

const COUNTDOWN_LEAD = 1.75;
const COUNT_STEP = 0.4;
const GO_AT = 1.2;
const RESUME_LEAD = 0.12;

let playAtCtx = 0; // ctx 时间轴上 songTime = 0 的时刻
let countdownStartCtx = 0;
let pausedAt = 0;
let offset = 0;
let lastSongTime = 0;
let lastPopupId = 0;
let lastMilestone = 0;
let hudAcc = 0;
let startToken = 0;
let overHandled = false;
let countShown = -1;
let botEnabled = false;
let rafNow = 0;

export function getEngine(): RhythmEngine | null {
  return engine;
}

export function getChart(): Chart | null {
  return currentChart;
}

export function getAudioBuffer(): AudioBuffer | null {
  return audioBuf;
}

export function getOffset(): number {
  return offset;
}

export function setOffset(v: number): void {
  offset = Math.max(-0.2, Math.min(0.2, Math.round(v * 1000) / 1000));
  saveOffset(offset);
  useGameStore.getState().patch({ offset });
}

export function getSongTime(): number {
  return lastSongTime;
}

export function speedFor(difficulty: Difficulty): number {
  return SPEED[difficulty];
}

export function approachFor(difficulty: Difficulty): number {
  return APPROACH[difficulty];
}

// 初始化 / 菜单
let inited = false;

export function initSession(): void {
  if (inited) return;
  inited = true;
  const store = useGameStore.getState();
  offset = loadOffset();
  const muted = loadMuted();
  audio.setMuted(muted);
  const records = loadRecords();
  store.patch({ records, muted, offset });
  const pick = loadPick();
  if (pick) store.patch({ songId: pick.songId, difficulty: pick.difficulty });
  void loadManifest()
    .then((m) => {
      const s = useGameStore.getState();
      const songs = m.songs;
      const songId = songs.some((x) => x.id === s.songId) ? s.songId : (songs[0]?.id ?? "starlight");
      const meta = songs.find((x) => x.id === songId);
      const difficulty: Difficulty = pick?.difficulty === "hard" || (pick?.songId === songId && s.difficulty === "hard") ? "hard" : "easy";
      const dur = meta?.duration ?? 0;
      s.patch({ songs, songsReady: true, songsError: null, songId, difficulty, duration: dur });
      void warmSelection();
    })
    .catch((err) => {
      useGameStore.getState().patch({ songsReady: false, songsError: String(err?.message ?? err) });
    });
}

export function currentSong(): SongMeta | null {
  const s = useGameStore.getState();
  return s.songs.find((x) => x.id === s.songId) ?? null;
}

export function currentChartMeta() {
  const s = useGameStore.getState();
  const song = currentSong();
  return song?.charts.find((c) => c.difficulty === s.difficulty) ?? song?.charts[0] ?? null;
}

function warmSelection(): void {
  const s = useGameStore.getState();
  const meta = currentChartMeta();
  if (!meta) return;
  // 预取谱面与小音量试听（试听需要已解锁音频）
  void loadChart(meta.file).catch(() => {});
  if (s.phase === "menu" && audio.unlockedFlag) void audio.preview(s.songId);
}

export function selectSong(songId: string): void {
  const s = useGameStore.getState();
  if (s.phase !== "menu" || songId === s.songId) return;
  const song = s.songs.find((x) => x.id === songId);
  if (!song) return;
  audio.sfx("ui");
  s.patch({ songId, duration: song.duration });
  savePick(songId, s.difficulty);
  warmSelection();
}

export function selectDifficulty(difficulty: Difficulty): void {
  const s = useGameStore.getState();
  if (s.phase !== "menu" || difficulty === s.difficulty) return;
  audio.sfx("ui");
  s.patch({ difficulty });
  savePick(s.songId, difficulty);
  warmSelection();
}

export function stepSong(dir: number): void {
  const s = useGameStore.getState();
  if (!s.songs.length) return;
  const i = s.songs.findIndex((x) => x.id === s.songId);
  const next = s.songs[(i + dir + s.songs.length) % s.songs.length];
  selectSong(next.id);
}

export function stepDifficulty(dir: number): void {
  if (dir === 0) return;
  selectDifficulty(dir > 0 ? "hard" : "easy");
}

export function setMuted(muted: boolean): void {
  audio.setMuted(muted);
  saveMuted(muted);
  useGameStore.getState().patch({ muted });
}

/** 首次用户手势：解锁 AudioContext 并开始菜单试听 */
export function unlockAudio(): void {
  audio.unlock();
  const s = useGameStore.getState();
  if (s.phase === "menu" && s.songsReady) void audio.preview(s.songId);
}

// 开局 / 倒计时
export async function startSelected(): Promise<void> {
  const s = useGameStore.getState();
  if (s.phase !== "menu" || !s.songsReady) return;
  const meta = currentChartMeta();
  const song = currentSong();
  if (!meta || !song) return;
  audio.unlock();
  audio.sfx("ui");
  const token = ++startToken;
  s.patch({ loading: true });
  try {
    const [chart, buf] = await Promise.all([loadChart(meta.file).catch((e) => Promise.reject(e)), audio.loadSong(s.songId).catch((e) => Promise.reject(e) as never)]);
    if (token !== startToken) return;
    audioBuf = buf;
    currentChart = chart;
    beginCountdown();
  } catch (err) {
    if (token !== startToken) return;
    useGameStore.getState().patch({ loading: false });
    useGameStore.getState().say(i18n.t("toast.loadFailed", { error: String((err as Error)?.message ?? err) }), "red");
  }
}

function matchSongMeta(): SongMeta | null {
  return currentSong();
}

function beginCountdown(): void {
  const s = useGameStore.getState();
  if (!currentChart || !audioBuf) return;
  const ctx = audio.unlock();
  if (!ctx) return;
  overHandled = false;
  lastMilestone = 0;
  lastSongTime = 0;
  lastPopupId = 0;
  fxQueue.length = 0;
  engine = new RhythmEngine(currentChart);
  countShown = -1;
  countdownStartCtx = ctx.currentTime;
  playAtCtx = audio.startSong(audioBuf, 0, COUNTDOWN_LEAD);
  audio.setScene("playing");
  s.patch({
    phase: "countdown",
    loading: false,
    countdown: 3,
    score: 0,
    combo: 0,
    maxCombo: 0,
    mult: 1,
    accuracy: 100,
    energy: engine.energy,
    feverActive: false,
    feverRatio: 0,
    progress: 0,
    songTime: 0,
    duration: currentChart.duration,
    laneMask: [false, false, false, false],
    popup: null,
    toast: null,
    flash: null,
    result: null,
  });
}

export function retry(): void {
  const s = useGameStore.getState();
  if (s.phase !== "over" && s.phase !== "paused") return;
  if (!currentChart || !audioBuf) {
    toMenu();
    return;
  }
  audio.sfx("ui");
  beginCountdown();
}

export function toMenu(): void {
  startToken++;
  audio.stopSong();
  audio.setScene("menu");
  audio.sfx("ui");
  engine = null;
  currentChart = null;
  fxQueue.length = 0;
  lastSongTime = 0;
  pausedAt = 0;
  const s = useGameStore.getState();
  const song = currentSong();
  s.patch({
    phase: "menu",
    loading: false,
    popup: null,
    toast: null,
    flash: null,
    result: null,
    duration: song?.duration ?? s.duration,
    progress: 0,
    songTime: 0,
    laneMask: [false, false, false, false],
  });
  if (audio.unlockedFlag) void audio.preview(s.songId);
}

export function togglePause(): void {
  const s = useGameStore.getState();
  if (s.phase === "playing") {
    pausedAt = lastSongTime;
    audio.stopSong();
    audio.sfx("ui");
    s.patch({ phase: "paused", laneMask: [false, false, false, false] });
  } else if (s.phase === "paused") {
    resumeFromPause();
  }
}

function resumeFromPause(): void {
  const s = useGameStore.getState();
  if (s.phase !== "paused" || !audioBuf) return;
  const ctx = audio.unlock();
  if (!ctx) return;
  // 从 pausedAt（+ 0.12 s 小提前量）重新起播：引擎时钟不回退，画面短暂停顿后继续
  playAtCtx = audio.startSong(audioBuf, pausedAt + RESUME_LEAD, RESUME_LEAD);
  audio.setScene("playing");
  audio.sfx("ui");
  s.patch({ phase: "playing", laneMask: [false, false, false, false] });
}

export function cancelCountdown(): void {
  const s = useGameStore.getState();
  if (s.phase !== "countdown") return;
  toMenu();
}

// 输入
function sessionSongTime(): number {
  const ctx = audio.now();
  return ctx - playAtCtx - audio.latency() + offset;
}

function laneMaskOf(e: RhythmEngine): [boolean, boolean, boolean, boolean] {
  return [e.lanesDown[0], e.lanesDown[1], e.lanesDown[2], e.lanesDown[3]];
}

/** 输入时间戳直接用音频时钟：engine 会自行推进到该时刻，低帧率下判定仍与音乐对齐 */
function inputTime(): number {
  return Math.max(0, sessionSongTime());
}

export function pressLane(lane: number): void {
  const s = useGameStore.getState();
  if (s.phase !== "playing" || !engine) return;
  engine.press(lane, inputTime());
  s.patch({ laneMask: laneMaskOf(engine) });
}

export function releaseLane(lane: number): void {
  const s = useGameStore.getState();
  if (s.phase !== "playing" || !engine) return;
  engine.release(lane, inputTime());
  s.patch({ laneMask: laneMaskOf(engine) });
}

export function pressStar(): void {
  const s = useGameStore.getState();
  if (s.phase !== "playing" || !engine) return;
  engine.star(inputTime());
}

// 每帧驱动（由渲染循环调用）
export function tickSession(dt: number): void {
  const s = useGameStore.getState();
  const e = engine;
  if (!e) return;

  if (s.phase === "countdown") {
    const ctx = audio.now();
    const el = ctx - countdownStartCtx;
    const stage = el < COUNT_STEP ? 3 : el < COUNT_STEP * 2 ? 2 : el < GO_AT ? 1 : 0;
    if (stage !== countShown) {
      countShown = stage;
      audio.sfx(stage === 0 ? "go" : "count");
      s.patch({ countdown: stage });
    }
    if (ctx >= playAtCtx) s.patch({ phase: "playing" });
    return;
  }
  if (s.phase !== "playing") return;

  const now = Math.max(lastSongTime, sessionSongTime());
  lastSongTime = now;
  rafNow = performance.now() / 1000;

  if (botEnabled) driveBot(e, now);
  e.update(now);
  const events = e.drainEvents();
  handleEvents(e, events);

  hudAcc += dt;
  if (hudAcc >= 0.05 || e.finished) {
    hudAcc = 0;
    pushHud(e);
  }

  if (e.finished && !overHandled) finishRun(e);
}

function handleEvents(e: RhythmEngine, events: EngineEvent[]): void {
  const store = useGameStore.getState();
  for (const ev of events) {
    fxQueue.push(ev);
    if (ev.kind === "judge" && ev.judgment) {
      const lane = ev.lane ?? 0;
      const point = ev.point as PointKind;
      if (ev.judgment === "miss") {
        audio.sfx("miss", 0.8);
        store.patch({ flash: { id: (store.flash?.id ?? 0) + 1, kind: "miss" } });
      } else {
        if (point === "star") {
          audio.sfx("star");
          starPulse.at = rafNow;
          starPulse.id++;
          store.patch({ flash: { id: (store.flash?.id ?? 0) + 1, kind: "star" } });
        } else {
          audio.sfx(`hit${lane}` as "hit0" | "hit1" | "hit2" | "hit3", point === "holdTail" ? 0.8 : 1);
          lanePulse[lane] = rafNow;
          if (ev.judgment === "perfect") audio.sfx("perfect");
        }
      }
      const popup: JudgePopup = {
        id: ++lastPopupId,
        judgment: ev.judgment,
        point,
        lane,
        delta: ev.score ?? 0,
        combo: ev.combo ?? e.combo,
      };
      store.patch({ popup });
      if (ev.combo && ev.judgment !== "miss") {
        const ms = FX_SCORE.comboMilestones;
        let crossed = 0;
        for (const m of ms) if (ev.combo >= m && m > lastMilestone) crossed = m;
        if (crossed && crossed <= ms[ms.length - 1]) {
          lastMilestone = crossed;
          store.say(i18n.t("toast.comboMilestone", { n: crossed }), crossed >= 100 ? "gold" : "cyan");
        }
      }
    } else if (ev.kind === "feverStart") {
      audio.sfx("fever");
      store.patch({ flash: { id: (store.flash?.id ?? 0) + 1, kind: "fever" } });
      store.say(i18n.t("toast.feverStart"), "gold");
    } else if (ev.kind === "feverEnd") {
      store.say(i18n.t("toast.feverEnd"), "cyan");
    }
  }
}

function pushHud(e: RhythmEngine): void {
  const s = useGameStore.getState();
  const feverRatio = e.feverActive ? Math.max(0, Math.min(1, e.feverT / FEVER_TIME)) : 0;
  const acc = Math.round(e.liveAccuracy * 1000) / 10;
  const energy = Math.round(e.energy * 10) / 10;
  if (
    s.score === e.score &&
    s.combo === e.combo &&
    s.maxCombo === e.maxCombo &&
    s.mult === e.mult &&
    s.accuracy === acc &&
    s.energy === energy &&
    s.feverActive === e.feverActive &&
    s.feverRatio === feverRatio &&
    s.progress === e.progress &&
    s.songTime === e.time
  ) {
    return;
  }
  s.patch({
    score: e.score,
    combo: e.combo,
    maxCombo: e.maxCombo,
    mult: e.mult,
    accuracy: acc,
    energy,
    feverActive: e.feverActive,
    feverRatio,
    progress: e.progress,
    songTime: e.time,
  });
}

function finishRun(e: RhythmEngine): void {
  overHandled = true;
  audio.stopSong();
  pushHud(e);
  const store = useGameStore.getState();
  const result: EngineResult = e.result();
  const song = matchSongMeta();
  const rec = store.records[recordKey(result.songId, result.difficulty)];
  const { map, isNew, prevBest } = applyResult(store.records, result);
  if (isNew) persistRecords(map);
  store.patch({ records: map });
  const info: ResultInfo = {
    ...result,
    songTitle: song?.title ?? result.songId,
    songTitleEn: song?.titleEn ?? "",
    difficultyLabel: i18n.t(result.difficulty === "hard" ? "difficulty.hard" : "difficulty.easy"),
    newBest: isNew && result.status === "cleared",
    prevBest,
    record: !!rec,
  };
  audio.setScene("over");
  audio.sfx(result.status === "cleared" ? "win" : "fail");
  const flashKind = result.status === "cleared" ? "star" : "energy";
  store.patch({ phase: "over", result: info, flash: { id: (store.flash?.id ?? 0) + 1, kind: flashKind } });
}

// 自动演奏（仅调试 / QA 使用：?debug=1 的 window.__rhythm.bot(true)）
export function setBot(on: boolean): void {
  botEnabled = on;
  if (on && engine) {
    // 重置按住的轨道，避免残留
    for (let l = 0; l < LANES; l++) if (engine.lanesDown[l]) engine.release(l, Math.max(lastSongTime, engine.time));
  }
}

export function isBot(): boolean {
  return botEnabled;
}

const botReleaseAt = [0, 0, 0, 0];

function botTap(e: RhythmEngine, lane: number, t: number): void {
  if (e.lanesDown[lane]) e.release(lane, t);
  e.press(lane, t);
  const hold = e.notes.find((n) => n.type === "hold" && n.lane === lane && n.status === "active" && !n.tailJudged);
  botReleaseAt[lane] = hold ? hold.end - 0.045 : t + 0.04;
}

function driveBot(e: RhythmEngine, now: number): void {
  // 以帧时钟触发：在音符时间到达后的第一帧立刻按下（延迟 ≤ 1 帧 ≈ 16 ms，落在 PERFECT ±45 ms 内）
  const LEAD = 0.004;
  for (let l = 0; l < LANES; l++) {
    if (e.lanesDown[l] && now >= botReleaseAt[l]) e.release(l, now);
  }
  for (const n of e.notes) {
    if (n.t - now > 0.05) break;
    if (n.status === "pending" && now >= n.t - LEAD && now - n.t <= WINDOWS.miss) {
      if (n.type === "star") e.star(now);
      else botTap(e, n.lane, now);
    }
  }
  for (const n of e.notes) {
    if (n.status !== "active" || n.type !== "slide") continue;
    const a = n.anchors[n.nextAnchor];
    if (a && now >= a.abs - LEAD && now - a.abs <= WINDOWS.miss) botTap(e, a.lane, now);
  }
}

// QA 快照
export function snapshot(): Record<string, unknown> {
  const s = useGameStore.getState();
  const e = engine;
  const song = currentSong();
  return {
    phase: s.phase,
    songId: s.songId,
    difficulty: s.difficulty,
    countdown: s.countdown,
    score: s.score,
    combo: s.combo,
    maxCombo: s.maxCombo,
    mult: s.mult,
    accuracy: s.accuracy,
    energy: s.energy,
    feverActive: s.feverActive,
    feverRatio: s.feverRatio,
    progress: s.progress,
    songTime: Math.round(s.songTime * 1000) / 1000,
    loading: s.loading,
    muted: s.muted,
    offset: s.offset,
    popup: s.popup,
    result: s.result,
    records: s.records,
    songs: s.songs.map((x) => ({ id: x.id, title: x.title, charts: x.charts.map((c) => ({ difficulty: c.difficulty, noteCount: c.noteCount, maxScore: c.maxScore, level: c.level })) })),
    songTitle: song?.title ?? null,
    engine: e
      ? {
          time: Math.round(e.time * 1000) / 1000,
          status: e.status,
          failReason: e.failReason,
          score: e.score,
          baseScore: Math.round(e.baseScore),
          maxScore: e.maxScore,
          combo: e.combo,
          maxCombo: e.maxCombo,
          perfect: e.perfect,
          great: e.great,
          good: e.good,
          miss: e.miss,
          totalPoints: e.totalPoints,
          judgedPoints: e.judgedPoints,
          feverCount: e.feverCount,
          starHits: e.starHits,
          starTotal: e.starTotal,
          lanesDown: [...e.lanesDown],
          notes: e.notes
            .filter((n) => n.status !== "done" && n.t - e.time < approachFor(s.difficulty) + 0.2 && n.end + 0.4 > e.time)
            .slice(0, 14)
            .map((n) => ({ id: n.id, type: n.type, lane: n.lane, t: n.t, end: n.end, status: n.status, nextAnchor: n.nextAnchor })),
        }
      : null,
    audio: audio.audioInfo(),
    liveAccuracy: e ? Math.round(e.liveAccuracy * 1000) / 10 : null,
    rankHint: e ? (e.status === "failed" ? "-" : rankFor(e.accuracy)) : null,
    bot: botEnabled,
    nextMeta: metaForBot(),
  };
}

function metaForBot(): { nextT: number; nextType: string; nextLane: number }[] {
  const e = engine;
  if (!e) return [];
  const out: { nextT: number; nextType: string; nextLane: number }[] = [];
  for (const n of e.notes) {
    if (n.status === "done") continue;
    if (n.type === "slide" && n.status === "active") {
      const a = n.anchors[n.nextAnchor];
      if (a) out.push({ nextT: a.abs, nextType: "slideAnchor", nextLane: a.lane });
    } else if (n.status === "pending") {
      out.push({ nextT: n.t, nextType: n.type, nextLane: n.lane });
    } else if (n.type === "hold" && n.status === "active") {
      out.push({ nextT: n.end, nextType: "holdTail", nextLane: n.lane });
    }
    if (out.length >= 12) break;
  }
  return out.sort((a, b) => a.nextT - b.nextT);
}
