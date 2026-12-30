/** 会话控制：固定步进（命中定格 / 慢动作 / 升级暂停）、HUD 推送、事件分发、最高分与调试机器人。 */
import { audio, type AudioScene } from "./audio";
import { RUN_DURATION, TICK, chapterAt, type SfxName } from "./constants";
import { MowEngine, type FxEvent, type InputState } from "./engine";
import { useGameStore, type FlashKind, type ResultInfo, type ToastTone } from "./store";

export const input: InputState = { moveX: 0, moveZ: 0, dash: false, ult: false };

/** 渲染层每帧消费的特效队列（由 Effects 组件读取并置空）。 */
export const fxQueue: FxEvent[] = [];

const BEST_KEY = "fungame.topdown.best.v1";
const MUTED_KEY = "fungame.topdown.muted.v1";

let engine: MowEngine | null = null;
let acc = 0;
let hudAcc = 0;
let overHandled = false;
let bestBaseline = 0;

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
  bestBaseline = loadNum(BEST_KEY);
  const muted = loadNum(MUTED_KEY) === 1;
  audio.setMuted(muted);
  useGameStore.getState().patch({
    best: bestBaseline,
    muted,
    phase: "menu",
    result: null,
    cards: [],
    levelUpOpen: false,
    boss: null,
  });
}

export function getEngine(): MowEngine | null {
  return engine;
}

export function startRun(seed?: number): void {
  audio.unlock();
  audio.sfx("ui");
  engine = new MowEngine(seed);
  acc = 0;
  hudAcc = 0;
  overHandled = false;
  input.moveX = 0;
  input.moveZ = 0;
  input.dash = false;
  input.ult = false;
  fxQueue.length = 0;
  const ch = chapterAt(0);
  useGameStore.getState().patch({
    phase: "playing",
    score: 0,
    time: 0,
    chapter: ch.index,
    chapterName: ch.name,
    chapterEn: ch.en,
    chapterColor: ch.color,
    hp: engine.player.hp,
    maxHp: engine.player.maxHp,
    level: 1,
    xp: 0,
    xpNeed: engine.player.xpNeed,
    kills: 0,
    combo: 0,
    comboT: 0,
    comboMult: 1,
    ult: 0,
    ultReady: false,
    dashCd: 0,
    dashCdMax: engine.dashCdMax,
    dashActive: false,
    enemies: engine.enemies.length,
    boss: null,
    weapons: { ...engine.weaponLv },
    passives: { ...engine.passiveLv },
    cards: [],
    levelUpOpen: false,
    pendingLevelUps: 0,
    toast: null,
    flash: null,
    result: null,
  });
  audio.setScene("playing");
  pushHud(true);
}

export function retryRun(seed?: number): void {
  startRun(seed);
}

export function toMenu(): void {
  audio.sfx("ui");
  audio.setScene("menu");
  engine = null;
  fxQueue.length = 0;
  useGameStore.getState().patch({ phase: "menu", result: null, cards: [], levelUpOpen: false, boss: null, toast: null, flash: null });
}

export function togglePause(): void {
  const s = useGameStore.getState();
  if (s.phase === "playing") {
    // can't open pause while choosing a card — finish the upgrade first
    if (engine?.mode === "levelup") return;
    s.setPhase("paused");
    audio.setScene("paused");
    audio.sfx("ui");
  } else if (s.phase === "paused") {
    s.setPhase("playing");
    audio.setScene(engine?.activeBoss ? "boss" : "playing");
    audio.sfx("ui");
  }
}

export function setMuted(muted: boolean): void {
  audio.setMuted(muted);
  save(MUTED_KEY, muted ? 1 : 0);
  useGameStore.getState().patch({ muted });
}

export function triggerUlt(): void {
  input.ult = true;
}

export function triggerDash(): void {
  input.dash = true;
}

export function chooseCard(index: number): boolean {
  const e = engine;
  if (!e || useGameStore.getState().phase !== "playing" || e.mode !== "levelup") return false;
  const ok = e.chooseUpgrade(index);
  if (!ok) return false;
  drainAndDispatch(e);
  if (e.mode === "levelup") {
    useGameStore.getState().openCards(e.choices.slice());
  } else {
    useGameStore.getState().closeCards();
    audio.setScene(e.activeBoss ? "boss" : "playing");
  }
  pushHud(true);
  return true;
}

function toneToToast(tone: number | undefined): ToastTone {
  switch (tone) {
    case 1:
      return "red";
    case 2:
      return "cyan";
    case 3:
      return "green";
    default:
      return "gold";
  }
}

function flashFor(ev: FxEvent): FlashKind | null {
  switch (ev.kind) {
    case "hurt":
      return "hurt";
    case "ult":
      return "ult";
    case "bossSpawn":
    case "bossPhase":
    case "bossDie":
      return "boss";
    case "levelup":
      return "level";
    case "victory":
      return "victory";
    case "dead":
      return "dead";
    default:
      return null;
  }
}

function drainAndDispatch(e: MowEngine): void {
  const store = useGameStore.getState();
  for (const name of e.drainSfx()) {
    audio.sfx(name as SfxName);
    if (name === "ult") audio.duck(1.7, 0.28);
    else if (name === "bossroar" || name === "bossdie") audio.duck(1.4, 0.3);
    else if (name === "victory" || name === "gameover") audio.duck(2.4, 0.25);
  }
  for (const ev of e.drainFx()) {
    if (fxQueue.length < 600) fxQueue.push(ev);
    if (ev.kind === "notice") {
      store.say(ev.text ?? "", toneToToast(ev.tone));
      continue;
    }
    const fl = flashFor(ev);
    if (fl) store.triggerFlash(fl);
  }
}

function audioSceneFor(e: MowEngine): AudioScene {
  if (e.mode === "victory" || e.mode === "dead") return "over";
  return e.activeBoss ? "boss" : "playing";
}

function pushHud(force = false): void {
  const e = engine;
  if (!e) return;
  const s = useGameStore.getState();
  const snap = e.snapshot;
  const ch = chapterAt(e.time);
  const timeShort = Math.floor(e.time * 10) / 10;
  const bossHp = Math.round(snap.bossHp);
  const bossMax = Math.round(snap.bossMaxHp);
  if (
    !force &&
    s.score === snap.score &&
    s.time === timeShort &&
    s.hp === Math.ceil(snap.hp) &&
    s.maxHp === snap.maxHp &&
    s.level === snap.level &&
    s.xp === snap.xp &&
    s.kills === snap.stats.kills &&
    s.combo === snap.combo &&
    s.comboMult === snap.comboMult &&
    s.ult === Math.floor(snap.ult) &&
    s.ultReady === snap.ultReady &&
    s.dashCd === Math.ceil(snap.dashCd * 10) / 10 &&
    s.dashActive === (snap.dashT > 0) &&
    s.enemies === snap.enemies &&
    s.chapter === ch.index &&
    (s.boss?.hp ?? 0) === bossHp &&
    (s.boss?.name ?? "") === snap.bossName &&
    s.pendingLevelUps === snap.pendingLevelUps
  ) {
    return;
  }
  s.patch({
    score: snap.score,
    time: timeShort,
    chapter: ch.index,
    chapterName: ch.name,
    chapterEn: ch.en,
    chapterColor: ch.color,
    hp: Math.ceil(snap.hp),
    maxHp: snap.maxHp,
    level: snap.level,
    xp: snap.xp,
    xpNeed: snap.xpNeed,
    kills: snap.stats.kills,
    combo: snap.combo,
    comboT: Math.max(0, snap.comboT),
    comboMult: snap.comboMult,
    ult: Math.floor(snap.ult),
    ultReady: snap.ultReady,
    dashCd: Math.ceil(snap.dashCd * 10) / 10,
    dashCdMax: snap.dashCdMax,
    dashActive: snap.dashT > 0,
    enemies: snap.enemies,
    boss: snap.bossMaxHp > 0 ? { name: snap.bossName, hp: bossHp, maxHp: bossMax, final: snap.bossFinal } : null,
    weapons: { ...snap.weapons },
    passives: { ...snap.passives },
    pendingLevelUps: snap.pendingLevelUps,
  });
}

function finishRun(e: MowEngine): void {
  if (overHandled) return;
  overHandled = true;
  pushHud(true);
  const s = useGameStore.getState();
  const victory = e.mode === "victory";
  const score = Math.max(0, Math.round(e.resultScore || e.score));
  const newBest = score > s.best;
  const best = Math.max(s.best, score);
  if (newBest) {
    save(BEST_KEY, best);
    bestBaseline = best;
  }
  const result: ResultInfo = {
    victory,
    reason: victory ? (e.victoryReason ?? "dawn") : "dead",
    score,
    best,
    newBest: newBest && score > 0,
    time: Math.min(RUN_DURATION, e.time),
    level: e.player.level,
    kills: e.stats.kills,
    maxCombo: e.stats.maxCombo,
    elitesKilled: e.stats.elitesKilled,
    bossesKilled: e.stats.bossesKilled,
    damageDealt: Math.round(e.stats.damageDealt),
    damageTaken: Math.round(e.stats.damageTaken),
    ultUses: e.stats.ultUses,
    cardsTaken: e.stats.cardsTaken,
    weapons: { ...e.weaponLv },
    passives: { ...e.passiveLv },
  };
  s.patch({ phase: "over", best, result, cards: [], levelUpOpen: false });
  audio.setScene("over");
  if (!victory) audio.sfx("gameover");
  void bestBaseline;
}

/** 每帧由渲染循环调用（真实帧间隔 dt 秒）。 */
export function tickSession(dt: number): void {
  const s = useGameStore.getState();
  const e = engine;
  if (!e || s.phase !== "playing") return;

  if (e.mode === "victory" || e.mode === "dead") {
    drainAndDispatch(e);
    finishRun(e);
    return;
  }
  if (e.mode === "levelup") {
    if (!s.levelUpOpen) s.openCards(e.choices.slice());
    return;
  }

  // real-time decay (runs even through hitstop)
  e.trauma = Math.max(0, e.trauma - dt * 1.55);
  e.ultFlash = Math.max(0, e.ultFlash - dt * 2.2);

  if (e.hitstop > 0) {
    e.hitstop = Math.max(0, e.hitstop - dt);
    drainAndDispatch(e);
    return;
  }

  let dtGame = dt;
  if (e.slowmo > 0) {
    e.slowmo = Math.max(0, e.slowmo - dt);
    dtGame = dt * 0.38;
  }
  acc = Math.min(acc + dtGame, 0.1);
  let steps = 0;
  while (acc >= TICK && steps < 6) {
    acc -= TICK;
    steps++;
    e.step(TICK, input);
    if (e.mode !== "playing") break;
  }
  drainAndDispatch(e);
  const modeNow = e.mode as import("./engine").EngineMode;
  if (modeNow === "levelup") {
    s.openCards(e.choices.slice());
  } else if (modeNow === "victory" || modeNow === "dead") {
    finishRun(e);
    return;
  }
  audio.setScene(audioSceneFor(e));

  // HUD at ~15 Hz
  hudAcc += dt;
  if (hudAcc >= 0.066) {
    hudAcc = 0;
    pushHud();
  }
}

/* ------------------------------------------------------------ debug / QA bot */

function botInput(e: MowEngine, out: InputState): void {
  const p = e.player;
  let ax = 0;
  let az = 0;
  // stay inside the middle ring
  const cr = Math.hypot(p.x, p.z) || 1;
  if (cr > 9.5) {
    ax += (-p.x / cr) * (cr - 9.5) * 0.35;
    az += (-p.z / cr) * (cr - 9.5) * 0.35;
  }
  // orbit the arena center counter-clockwise
  const tx = -p.z / cr;
  const tz = p.x / cr;
  ax += tx * 0.55;
  az += tz * 0.55;
  // avoid nearby enemies
  let close = 0;
  for (const en of e.enemies) {
    if (en.dead) continue;
    const dx = p.x - en.x;
    const dz = p.z - en.z;
    const d2 = dx * dx + dz * dz;
    const rr = en.kind === "boss" ? 5.2 : 3.4;
    if (d2 > rr * rr) continue;
    const d = Math.sqrt(d2) || 0.01;
    const w = (rr - d) / rr;
    ax += (dx / d) * w * 2.3;
    az += (dz / d) * w * 2.3;
    if (d < 2.1 + en.radius) close++;
  }
  // avoid incoming boss strikes / orbs
  for (const st of e.strikes) {
    if (st.kind !== "boss") continue;
    const dx = p.x - st.x;
    const dz = p.z - st.z;
    const d2 = dx * dx + dz * dz;
    const rr = st.radius + 1.6;
    if (d2 < rr * rr) {
      const d = Math.sqrt(d2) || 0.01;
      ax += (dx / d) * 2.4;
      az += (dz / d) * 2.4;
    }
  }
  const l = Math.hypot(ax, az) || 1;
  out.moveX = ax / l;
  out.moveZ = az / l;
  out.dash = (close > 0 || p.hp < p.maxHp * 0.45) && p.dashCd <= 0;
  out.ult = e.ultReady && (e.enemies.length >= 14 || e.activeBoss !== null || close >= 3);
}

/** 调试 / 截图：快进模拟 seconds 秒（自动选卡、风筝走位、自动大招与冲刺），忽略期间产生的特效与音效。 */
export function debugSkip(seconds: number, autoPick = true): number {
  const e = engine;
  if (!e) return 0;
  const tmp: InputState = { moveX: 0, moveZ: 0, dash: false, ult: false };
  const total = Math.max(0, Math.floor(seconds / TICK));
  let done = 0;
  for (let i = 0; i < total; i++) {
    if (e.mode === "levelup") {
      if (!autoPick) break;
      const pick = e.autoPickCard();
      if (pick >= 0) e.chooseUpgrade(pick);
    }
    if (e.mode !== "playing") break;
    e.hitstop = 0;
    e.slowmo = 0;
    botInput(e, tmp);
    e.step(TICK, tmp);
    e.clearQueues();
    e.trauma = 0;
    e.ultFlash = 0;
    done++;
  }
  e.choices = e.mode === "levelup" ? e.choices : [];
  const s = useGameStore.getState();
  if (e.mode === "levelup") s.openCards(e.choices.slice());
  else s.closeCards();
  s.patch({ flash: null, toast: null });
  pushHud(true);
  audio.setScene(audioSceneFor(e));
  if (e.mode === "victory" || e.mode === "dead") {
    e.resultScore = e.resultScore || e.score;
    finishRun(e);
  }
  return done * TICK;
}

export function debugCardPick(index: number): boolean {
  return chooseCard(index);
}
