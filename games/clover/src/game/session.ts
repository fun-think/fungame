/** 会话控制：持有当前关卡引擎、固定步进循环、UI 阶段切换与音频 / 最高分同步。 */
import { audio } from "./audio";
import { TICK } from "./constants";
import { CloverEngine, type InputState } from "./engine";
import { buildLevel, LEVEL_COUNT, LEVEL_META } from "./levels";
import { useGameStore } from "./store";

export const input: InputState = { left: false, right: false, jump: false, run: false };

const BEST_KEY = "fungame.clover.best.v1";
const MUTED_KEY = "fungame.clover.muted.v1";
const INTRO_TIME = 1.25;

let engine: CloverEngine | null = null;
let acc = 0;
let introT = 0;
let clearHandled = false;
let gameoverHandled = false;
let hudAcc = 0;
let lastTimeShown = -1;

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

const initialBest = loadNum(BEST_KEY);

export function initSession(): void {
  const s = useGameStore.getState();
  const muted = audio.isMuted() || loadNum("fungame.clover.muted.v1") === 1;
  s.patch({ best: initialBest, muted });
  audio.setMuted(muted);
}

export function getEngine(): CloverEngine | null {
  return engine;
}

function beginLevel(index: number, carry: { lives: number; score: number; coinCount: number; big: boolean }, phase: "intro" | "playing" = "intro"): void {
  const meta = LEVEL_META[index];
  engine = new CloverEngine(buildLevel(index), index, {
    lives: carry.lives,
    score: carry.score,
    coinCount: carry.coinCount,
    big: carry.big,
  });
  introT = INTRO_TIME;
  acc = 0;
  input.left = false;
  input.right = false;
  input.jump = false;
  input.run = false;
  clearHandled = false;
  gameoverHandled = false;
  hudAcc = 0;
  lastTimeShown = -1;
  useGameStore.getState().patch({
    phase,
    levelIndex: index,
    levelId: meta.id,
    levelName: meta.name,
    levelNameEn: meta.nameEn,
    theme: meta.theme,
    score: carry.score,
    coins: carry.coinCount,
    lives: carry.lives,
    time: engine.level.time,
    big: carry.big,
    star: false,
    clearInfo: null,
  });
  audio.setScene("playing");
}

/** 从头开始一局（3 条命 / 0 分 / 第 1 关） */
export function startRun(levelIndex = 0): void {
  audio.unlock();
  audio.startBgm();
  audio.sfx("ui");
  beginLevel(levelIndex, { lives: 3, score: 0, coinCount: 0, big: false });
}

/** 继续当前游戏（从指定关卡开始但保留生命 / 分数） */
export function continueFrom(levelIndex: number, carry: { lives: number; score: number; coinCount: number; big: boolean }): void {
  beginLevel(levelIndex, carry);
}

/** 过关后进入下一关 */
export function nextLevel(): void {
  if (!engine) return;
  audio.sfx("ui");
  const next = engine.levelIndex + 1;
  if (next >= LEVEL_COUNT) return;
  beginLevel(next, {
    lives: engine.lives,
    score: engine.score,
    coinCount: engine.coinCount,
    big: engine.player.big,
  });
}

/** 游戏结束 / 通关后重新开始 */
export function retryRun(): void {
  startRun(0);
}

export function toMenu(): void {
  audio.sfx("ui");
  audio.setScene("menu");
  engine = null;
  useGameStore.getState().patch({ phase: "menu", clearInfo: null });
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
  const timeShown = Math.ceil(e.timeLeft);
  const p = e.player;
  const star = p.star > 0;
  if (
    !force &&
    s.score === e.score &&
    s.coins === e.coinCount &&
    s.lives === e.lives &&
    s.big === p.big &&
    s.star === star &&
    lastTimeShown === timeShown
  ) {
    return;
  }
  lastTimeShown = timeShown;
  s.patch({ score: e.score, coins: e.coinCount, lives: e.lives, time: timeShown, big: p.big, star });
}

function handleSfx(e: CloverEngine): void {
  for (const name of e.drainSfx()) {
    audio.sfx(name);
    if (name === "hurt") audio.duck(1.1, 0.07);
    else if (name === "flag") audio.duck(2.4, 0.06);
    else if (name === "gameover") audio.duck(2.4, 0.06);
  }
}

/** 每帧由渲染循环调用（dt 秒） */
export function tickSession(dt: number): void {
  const s = useGameStore.getState();
  if (!engine) return;
  if (s.phase === "intro") {
    introT -= dt;
    if (introT <= 0) s.setPhase("playing");
    return;
  }
  if (s.phase !== "playing") return;

  acc = Math.min(acc + dt, 0.12);
  let steps = 0;
  while (acc >= TICK && steps < 8) {
    acc -= TICK;
    steps += 1;
    engine.step(input);
  }
  handleSfx(engine);

  hudAcc += dt;
  if (hudAcc >= 0.08) {
    hudAcc = 0;
    pushHud();
  }

  const e = engine;
  if (e.status === "clear" && e.clearDone && !clearHandled) {
    clearHandled = true;
    pushHud(true);
    const final = e.levelIndex >= LEVEL_COUNT - 1;
    if (e.score > useGameStore.getState().best) {
      save(BEST_KEY, e.score);
      useGameStore.setState({ best: e.score });
    }
    s.patch({
      phase: final ? "victory" : "clear",
      clearInfo: { levelIndex: e.levelIndex, flagBonus: e.flagBonus, timeBonus: e.timeBonus, score: e.score, coins: e.coinCount, final },
    });
    audio.setScene(final ? "over" : "playing");
  } else if (e.status === "gameover" && !gameoverHandled) {
    gameoverHandled = true;
    pushHud(true);
    if (e.score > useGameStore.getState().best) {
      save(BEST_KEY, e.score);
      useGameStore.setState({ best: e.score });
    }
    s.setPhase("gameover");
    audio.setScene("over");
  }
}

/** 调试 / QA：跳过开场卡直接进入 playing */
export function skipIntro(): void {
  const s = useGameStore.getState();
  if (s.phase === "intro") {
    introT = 0;
    s.setPhase("playing");
  }
}
