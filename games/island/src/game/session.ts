/** 会话控制：引擎单例、固定步进、事件分发（音效 / 特效 / HUD）、HUD 同步、指针锁定与广告复活。 */
import type { AdResult } from "@fungame/game-sdk";
import { audio } from "./audio";
import { ENEMIES, OUTPOSTS, OUTPOST_ORDER, RANK_TABLE, TICK, WEAPONS, WEAPON_ORDER, XP, rankFor, xpTotalForLevel } from "./config";
import { Engine } from "./engine";
import { i18n } from "./i18n";
import { buildStep, clearEdges, clearInput, stripEdges } from "./input";
import { useGameStore, type WeaponHud } from "./store";
import { tallGrassAt } from "./terrain";
import type { Callout, CompassItem, Difficulty, EngineOut, FxEvent, Marker, OutpostId, PerkId, ResultSummary, StepInput } from "./types";
import { IS_TOUCH } from "../scene/layout";

const BEST_KEY = "fungame.island.best.v1";
const MUTED_KEY = "fungame.island.muted.v1";
const DEG = Math.PI / 180;

let engine: Engine | null = null;
let acc = 0;
let syncAcc = 0;
let canvasEl: HTMLCanvasElement | null = null;
let adRequester: ((placement: "revive") => Promise<AdResult>) | null = null;
let calloutSeq = 0;
let feedSeq = 0;
let hitSeq = 0;
let hurtSeq = 0;
let bestBaseline = 0;
let overHandled = false;
let perkWasOpen = false;
let fireLoopT = 0;
let activeRun = 0;
let timers: ReturnType<typeof setTimeout>[] = [];

/** 渲染层每帧消费的视觉特效队列 */
export const fxQueue: FxEvent[] = [];

function later(fn: () => void, ms: number): void {
  const t = setTimeout(fn, ms);
  timers.push(t);
}

function clearTimers(): void {
  for (const t of timers) clearTimeout(t);
  timers = [];
}

function loadNum(key: string, fallback = 0): number {
  try {
    const raw = localStorage.getItem(key);
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? n : fallback;
  } catch {
    return fallback;
  }
}

function saveStr(key: string, value: string | number): void {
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
    perkOptions: null,
    boss: null,
    revivePrompt: false,
    callout: null,
    feed: [],
    markers: [],
    compass: [],
  });
  audio.setScene("menu");
}

export function getEngine(): Engine | null {
  return engine;
}

export function setCanvas(el: HTMLCanvasElement | null): void {
  canvasEl = el;
}

export function setAdRequester(fn: (placement: "revive") => Promise<AdResult>): void {
  adRequester = fn;
}

/* ----------------------------- 指针锁定 ----------------------------- */

export function isPointerLocked(): boolean {
  return canvasEl !== null && document.pointerLockElement === canvasEl;
}

export function requestPointerLock(): void {
  if (IS_TOUCH) return;
  try {
    const maybe = canvasEl?.requestPointerLock?.() as unknown;
    if (maybe && typeof (maybe as Promise<void>).catch === "function") (maybe as Promise<void>).catch(() => {});
  } catch {
    // 浏览器拒绝（非用户手势）时忽略，点击画面可重试
  }
}

function releasePointerLock(): void {
  try {
    if (document.pointerLockElement) document.exitPointerLock();
  } catch {
    // ignore
  }
}

/** 指针锁定变化：游戏中意外解锁（Esc）时暂停；技能选择 / 阵亡 / 结算期间不暂停 */
export function handlePointerLockChange(locked: boolean): void {
  useGameStore.setState({ pointerLocked: locked });
  const phase = useGameStore.getState().phase;
  if (locked) return;
  if (phase !== "playing" || !engine) return;
  if (engine.perkPending || engine.playerDown || engine.over) return;
  pauseRun();
}

export function applyLook(dx: number, dy: number, sensMul = 1): void {
  const st = useGameStore.getState();
  if (st.phase !== "playing" || !engine) return;
  if (engine.playerDown || engine.over) return;
  engine.applyLook(dx, dy, sensMul);
}

/* ----------------------------- 流程控制 ----------------------------- */

function resetStoreForRun(diff: Difficulty): void {
  const s = useGameStore.getState();
  s.patch({
    phase: "playing",
    difficulty: diff,
    pointerLocked: isPointerLocked(),
    hp: 100,
    maxHp: 100,
    medkits: 0,
    maxMedkits: 4,
    firebombs: 0,
    maxFirebombs: 3,
    weaponSlots: [],
    slot: "rifle",
    ads: false,
    binoc: false,
    crouch: false,
    reloadPct: 0,
    xp: 0,
    level: 1,
    xpNext: 300,
    xpFloor: 0,
    outposts: [],
    stealth: { awareness: 0, hidden: true, combat: false },
    alarm: null,
    prompt: null,
    markers: [],
    compass: [],
    tagged: 0,
    hit: null,
    hurt: null,
    callout: null,
    feed: [],
    perkOptions: null,
    ownedPerks: [],
    boss: null,
    revivePrompt: false,
    canRevive: true,
    reviveBusy: false,
    result: null,
    time: 0,
    kills: 0,
    heading: 0,
  });
}

export function startRun(difficulty?: Difficulty): void {
  audio.unlock();
  audio.sfx("ui", 0.45);
  clearTimers();
  activeRun++;
  const diff = difficulty ?? useGameStore.getState().difficulty;
  engine = new Engine({ difficulty: diff, seed: 20261231 + activeRun * 97 });
  acc = 0;
  syncAcc = 0;
  overHandled = false;
  perkWasOpen = false;
  fireLoopT = 0;
  fxQueue.length = 0;
  clearInput();
  resetStoreForRun(diff);
  audio.setScene("explore");
  audio.duck(0.4, 0.6);
  syncStore();
  requestPointerLock();
}

export function retryRun(): void {
  startRun(useGameStore.getState().difficulty);
}

export function toMenu(): void {
  audio.sfx("ui_back", 0.45);
  clearTimers();
  activeRun++;
  engine = null;
  clearInput();
  fxQueue.length = 0;
  releasePointerLock();
  useGameStore.getState().patch({
    phase: "menu",
    result: null,
    callout: null,
    feed: [],
    markers: [],
    compass: [],
    perkOptions: null,
    boss: null,
    revivePrompt: false,
    reviveBusy: false,
    pointerLocked: false,
    prompt: null,
  });
  audio.setScene("menu");
}

export function pauseRun(): void {
  if (useGameStore.getState().phase !== "playing" || !engine) return;
  if (engine.perkPending || engine.playerDown || engine.over) return;
  useGameStore.setState({ phase: "paused" });
  clearEdges();
  clearInput();
  releasePointerLock();
  audio.setScene("paused");
}

export function resumeRun(): void {
  if (useGameStore.getState().phase !== "paused") return;
  audio.unlock();
  audio.sfx("ui", 0.35);
  useGameStore.setState({ phase: "playing" });
  requestPointerLock();
}

export function togglePause(): void {
  const phase = useGameStore.getState().phase;
  if (phase === "playing") pauseRun();
  else if (phase === "paused") resumeRun();
}

export function setMuted(m: boolean): void {
  useGameStore.getState().patch({ muted: m });
  audio.setMuted(m);
  saveStr(MUTED_KEY, m ? 1 : 0);
}

export function setDifficulty(d: Difficulty): void {
  if (useGameStore.getState().phase !== "menu") return;
  audio.unlock();
  audio.sfx("ui", 0.4);
  useGameStore.getState().patch({ difficulty: d });
}

/* ----------------------------- 技能选择 / 复活 / 结算 ----------------------------- */

export function choosePerk(perk: PerkId): void {
  if (!engine) return;
  audio.unlock();
  if (!engine.choosePerk(perk)) return;
  if (!engine.perkPending) {
    perkWasOpen = false;
    requestPointerLock();
  }
  syncStore();
}

export async function requestRevive(): Promise<void> {
  if (!engine || useGameStore.getState().reviveBusy) return;
  audio.unlock();
  useGameStore.setState({ reviveBusy: true });
  let result: AdResult = { completed: false };
  try {
    if (adRequester) result = await adRequester("revive");
  } catch {
    result = { completed: false };
  }
  const st = useGameStore.getState();
  if (!engine || st.phase !== "playing") return;
  if (result.completed && engine.revive()) {
    st.patch({ revivePrompt: false, reviveBusy: false });
    audio.setScene("explore");
    syncStore();
    requestPointerLock();
  } else {
    st.patch({ reviveBusy: false, revivePrompt: false });
    finishRun(false);
  }
}

export function declineRevive(): void {
  useGameStore.getState().patch({ revivePrompt: false });
  finishRun(false);
}

function finishRun(victory: boolean): void {
  if (!engine || overHandled) return;
  overHandled = true;
  engine.endRun(victory);
  if (!victory) audio.sfx("defeat", 0.72);
  clearInput();
  releasePointerLock();
  const e = engine;
  const score = Math.round(e.xp * e.diff.scoreMul);
  const best = Math.max(bestBaseline, score);
  const newBest = score > bestBaseline;
  if (newBest) {
    bestBaseline = score;
    saveStr(BEST_KEY, score);
  }
  const result: ResultSummary = {
    victory,
    difficulty: e.difficulty,
    score,
    xp: e.xp,
    best,
    newBest,
    rank: rankFor(score),
    time: e.time,
    kills: e.stats.kills,
    headshots: e.stats.headshots,
    stealthKills: e.stats.stealthKills,
    outposts: e.stats.outposts,
    silentOutposts: e.stats.silentOutposts,
    chests: e.stats.chests,
    level: e.level,
    shots: e.stats.shots,
    hits: e.stats.hits,
  };
  useGameStore.getState().patch({
    phase: "over",
    result,
    best,
    perkOptions: null,
    revivePrompt: false,
    reviveBusy: false,
    pointerLocked: false,
  });
  audio.setScene("over");
  syncStore();
}

function handlePlayerDown(): void {
  if (!engine || overHandled) return;
  const st = useGameStore.getState();
  if (engine.reviveUsed) {
    if (!st.revivePrompt) finishRun(false);
    return;
  }
  if (st.revivePrompt) return;
  clearInput();
  releasePointerLock();
  st.patch({ revivePrompt: true, reviveBusy: false, perkOptions: null, markers: [], prompt: null });
  audio.setScene("dead");
}

/* ----------------------------- 每帧推进 ----------------------------- */

export function tickSession(rawDelta: number): void {
  if (!engine) return;
  const st = useGameStore.getState();
  if (st.phase !== "playing") {
    // 暂停 / 结算时仍保持渲染同步（低频）
    return;
  }
  const e = engine;
  const delta = Math.min(0.05, rawDelta);

  if (e.playerDown) {
    handlePlayerDown();
    return;
  }
  if (e.perkPending) {
    syncAcc += delta;
    if (syncAcc > 0.12) {
      syncAcc = 0;
      syncStore();
    }
    return;
  }

  acc += delta;
  let steps = 0;
  // 只有真正要推进固定步时才消费边沿输入（跳跃 / 换弹 / 互动 / 切枪等），
  // 避免高帧率下 acc < TICK 的帧把刚按下的键吞掉
  if (acc >= TICK) {
    const step0 = buildStep();
    while (acc >= TICK && steps < 5) {
      const step: StepInput = steps === 0 ? step0 : stripEdges(step0);
      e.step(TICK, step);
      acc -= TICK;
      steps++;
      drainEvents(e);
      if (e.perkPending || e.playerDown || e.over) {
        acc = 0;
        break;
      }
    }
  }
  if (steps >= 5) acc = 0;

  if (e.perkPending && !perkWasOpen) {
    perkWasOpen = true;
    releasePointerLock();
    audio.sfx("levelup", 0.68);
    // 不覆盖刚触发的据点解放等播报（技能选择界面本身已足够醒目）
    if (!useGameStore.getState().callout) showCallout("callout.levelup", "callout.levelupSub", undefined, "gold");
  }
  // 火焰燃烧时的循环噼啪声
  if (e.fire.burningCount() > 0) {
    fireLoopT -= delta;
    if (fireLoopT <= 0) {
      fireLoopT = 3.1;
      audio.sfx("fire_loop", 0.3);
    }
  } else {
    fireLoopT = 0;
  }
  if (e.over && !overHandled) {
    finishRun(e.victory);
    return;
  }

  updateAudioScene();
  syncAcc += delta;
  if (syncAcc >= 0.066) {
    syncAcc = 0;
    syncStore();
  }
}

function updateAudioScene(): void {
  if (!engine) return;
  const boss = engine.enemies.find((en) => en.type === "boss" && !en.dead && en.active && (en.state === "combat" || en.state === "alarm" || en.awareness > 0.5));
  if (boss) {
    audio.setScene("boss");
    return;
  }
  audio.setScene(engine.combatHeat ? "combat" : "explore");
}

/* ----------------------------- 事件分发 ----------------------------- */

function pushFeed(key: string, vars: Record<string, string | number> | undefined, tone: "gold" | "red" | "teal" | "white"): void {
  const id = ++feedSeq;
  useGameStore.getState().pushFeed({ id, key, vars, tone });
  later(() => useGameStore.getState().removeFeed(id), 3400);
}

function showCallout(titleKey: string, subKey: string | undefined, vars: Record<string, string | number> | undefined, tone: Callout["tone"]): void {
  const id = ++calloutSeq;
  useGameStore.getState().showCallout({ id, titleKey, subKey, vars, tone });
  later(() => useGameStore.getState().clearCallout(id), 2900);
}

function outpostNameKey(id: OutpostId): string {
  return `op.${id}.name`;
}

function drainEvents(e: Engine): void {
  const events: EngineOut[] = e.drainEvents();
  for (const ev of events) {
    if (ev.type === "sfx") {
      audio.sfx(ev.name, ev.vol, ev.rate);
      continue;
    }
    if (ev.type === "hitmarker") {
      hitSeq++;
      useGameStore.setState({ hit: { id: hitSeq, crit: ev.crit, kill: ev.kill } });
      continue;
    }
    if (ev.type === "hurt") {
      hurtSeq++;
      const p = e.player;
      const dx = ev.fromX - p.x;
      const dz = ev.fromZ - p.z;
      const dist = Math.hypot(dx, dz);
      let dirDeg = 0;
      if (dist > 0.01) {
        const f = dx * -Math.sin(p.yaw) + dz * -Math.cos(p.yaw);
        const r = dx * Math.cos(p.yaw) + dz * -Math.sin(p.yaw);
        dirDeg = Math.atan2(r, f) / DEG;
      }
      useGameStore.setState({ hurt: { id: hurtSeq, dirDeg } });
      continue;
    }
    if (ev.type === "enemyDied") {
      const name = i18n.t(`enemy.${ev.kind}.name`);
      const key = ev.stealth ? "feed.stealth" : ev.headshot ? "feed.headshot" : "feed.kill";
      pushFeed(key, { name, xp: ev.xp }, ev.stealth ? "teal" : ev.headshot ? "gold" : "white");
      if (ev.kind === "boss") {
        showCallout("callout.bossDead", "callout.bossDeadSub", undefined, "gold");
        audio.duck(0.8, 0.5);
      }
    } else if (ev.type === "outpostCleared") {
      showCallout("callout.cleared", "callout.clearedSub", undefined, "teal");
    } else if (ev.type === "alarm") {
      showCallout("callout.alarm", "callout.alarmSub", undefined, "red");
      audio.duck(0.6, 0.55);
    } else if (ev.type === "alarmBreak") {
      showCallout("callout.alarmOff", "callout.alarmOffSub", undefined, "teal");
    } else if (ev.type === "waveIncoming") {
      // 警报横幅里显示倒计时
    } else if (ev.type === "waveSpawn") {
      showCallout("callout.wave", "callout.waveSub", undefined, "red");
    } else if (ev.type === "bossPhase") {
      showCallout("callout.bossPhase", "callout.bossPhaseSub", undefined, "red");
      audio.duck(0.7, 0.5);
    } else if (ev.type === "pickup") {
      if (ev.kind === "chest") pushFeed("feed.chest", { xp: XP.chest }, "gold");
    } else if (ev.type === "outpostLiberated") {
      const op = OUTPOSTS[ev.outpost];
      const gain = XP.outpost + (ev.silent ? XP.silentBonus : 0);
      const name = i18n.t(outpostNameKey(ev.outpost));
      pushFeed("feed.outpost", { name, xp: gain }, "gold");
      if (ev.silent) pushFeed("feed.silent", { xp: XP.silentBonus }, "teal");
      showCallout("callout.outpostTitle", ev.silent ? "callout.outpostSubSilent" : "callout.outpostSubLoud", { name, xp: gain }, "gold");
      if (op.reward && op.reward !== "firebombs" && ev.outpost !== "keep") {
        const wname = i18n.t(`weapon.${op.reward}`);
        later(() => showCallout("callout.reward.weapon", "callout.reward.weaponSub", { name: wname }, "teal"), 2300);
      } else if (op.reward === "firebombs") {
        later(() => showCallout("callout.reward.firebombs", "callout.reward.firebombsSub", { n: 5 }, "teal"), 2300);
      }
    }
    // 所有 FxEvent 进渲染队列
    if (fxQueue.length < 400) fxQueue.push(ev);
  }
}

/* ----------------------------- HUD 同步 ----------------------------- */

function projectPoint(
  eye: { x: number; y: number; z: number },
  yaw: number,
  pitch: number,
  tanHalf: number,
  aspect: number,
  wx: number,
  wy: number,
  wz: number,
): { sx: number; sy: number; onScreen: boolean } {
  const dx = wx - eye.x;
  const dy = wy - eye.y;
  const dz = wz - eye.z;
  const sy = Math.sin(yaw);
  const cy = Math.cos(yaw);
  const sp = Math.sin(pitch);
  const cp = Math.cos(pitch);
  const fx = -sy * cp;
  const fy = sp;
  const fz = -cy * cp;
  const rx = cy;
  const rz = -sy;
  const ux = sy * sp;
  const uy = cp;
  const uz = cy * sp;
  const zc = dx * fx + dy * fy + dz * fz;
  if (zc <= 0.2) {
    // 背后：用水平/垂直方向推到屏幕边缘附近
    const xc = dx * rx + dz * rz;
    const yc = dy;
    const ang = Math.atan2(xc, -yc);
    return { sx: 50 + Math.cos(ang) * 46, sy: 50 + Math.sin(ang) * 46, onScreen: false };
  }
  const xc = dx * rx + dz * rz;
  const yc = dx * ux + dy * uy + dz * uz;
  const ndcX = xc / (zc * tanHalf * aspect);
  const ndcY = yc / (zc * tanHalf);
  const sx = (ndcX * 0.5 + 0.5) * 100;
  const sy2 = (1 - (ndcY * 0.5 + 0.5)) * 100;
  const onScreen = Math.abs(ndcX) <= 0.78 && Math.abs(ndcY) <= 0.72;
  return { sx: Math.min(88, Math.max(12, sx)), sy: Math.min(86, Math.max(12, sy2)), onScreen };
}

export function syncStore(): void {
  const e = engine;
  if (!e) return;
  const p = e.player;

  const weaponSlots: WeaponHud[] = WEAPON_ORDER.map((id) => {
    const w = e.weapons[id];
    const def = WEAPONS[id];
    const reloadPct = w.reloading ? 1 - Math.max(0, w.reloadT) / (def.reload * (e.hasPerk("scavenger") ? 0.8 : 1)) : 0;
    return { id, owned: w.owned, ammo: w.ammo, reserve: w.reserve, reloading: w.reloading, reloadPct };
  });

  let maxAw = 0;
  let combat = false;
  let tagged = 0;
  let bossEnemy = null as (typeof e.enemies)[number] | null;
  for (const en of e.enemies) {
    if (en.dead) continue;
    if (en.tagT > 0) tagged++;
    if (en.type === "boss") bossEnemy = en;
    if (en.active) {
      maxAw = Math.max(maxAw, Math.min(1, en.awareness));
      if (en.state === "combat" || en.state === "alarm") combat = true;
    }
  }
  const hidden = p.crouchT > 0.55 && tallGrassAt(p.x, p.z) && !combat;

  // 警报横幅
  let alarm: { outpost: OutpostId; timeLeft: number; waveNow: boolean } | null = null;
  for (const id of OUTPOST_ORDER) {
    const op = e.outposts[id];
    if (op.liberated || op.flagReady) continue;
    if (op.pendingWave) {
      alarm = { outpost: id, timeLeft: Math.max(0, Math.ceil(op.pendingWave.at)), waveNow: false };
      break;
    }
    if (op.alarmTriggered) {
      alarm = { outpost: id, timeLeft: 0, waveNow: true };
      break;
    }
  }

  // Boss 血条
  const keepOp = e.outposts.keep;
  let boss = null as { hp: number; maxHp: number; phase2: boolean } | null;
  if (bossEnemy && !bossEnemy.dead) {
    const showBoss = keepOp.alerted || bossEnemy.state === "combat" || Math.hypot(p.x - bossEnemy.x, p.z - bossEnemy.z) < 58;
    if (showBoss && bossEnemy.active) boss = { hp: Math.max(0, bossEnemy.hp), maxHp: bossEnemy.maxHp, phase2: bossEnemy.phase2 };
  }

  // 投影
  const aspect = canvasEl && canvasEl.clientHeight > 0 ? canvasEl.clientWidth / canvasEl.clientHeight : 16 / 9;
  const fov = e.getViewFov() * DEG;
  const tanHalf = Math.tan(fov / 2);
  const eye = e.eyePos();
  const yaw = p.yaw;
  const pitch = p.pitch;
  const markers: Marker[] = [];
  const compass: CompassItem[] = [];
  const heading = -yaw;
  const relAngle = (wx: number, wz: number) => {
    const dx = wx - p.x;
    const dz = wz - p.z;
    const bearing = Math.atan2(dx, -dz);
    let rel = bearing - heading;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    return rel;
  };
  const distTo = (wx: number, wz: number) => Math.hypot(wx - p.x, wz - p.z);

  // 标记：已标记敌人
  for (const en of e.enemies) {
    if (en.dead || en.tagT <= 0) continue;
    const def = ENEMIES[en.type];
    const pr = projectPoint(eye, yaw, pitch, tanHalf, aspect, en.x, en.y + def.height + 0.42, en.z);
    markers.push({
      id: "tag" + en.id,
      kind: "tag",
      sx: pr.sx,
      sy: pr.sy,
      onScreen: pr.onScreen,
      dist: distTo(en.x, en.z),
      hp: Math.max(0, en.hp),
      maxHp: en.maxHp,
      type: en.type,
    });
  }
  // 据点旗帜 / 警报 / 宝箱
  for (const id of OUTPOST_ORDER) {
    const op = e.outposts[id];
    if (op.liberated) continue;
    const def = OUTPOSTS[id];
    const pd = distTo(op.flagX, op.flagZ);
    if (op.discovered || op.flagReady || pd < 105) {
      const pr = projectPoint(eye, yaw, pitch, tanHalf, aspect, op.flagX, op.flagY + 5.6, op.flagZ);
      markers.push({ id: "flag" + id, kind: "flag", sx: pr.sx, sy: pr.sy, onScreen: pr.onScreen, dist: pd, ready: op.flagReady, outpost: id });
      compass.push({ id: "flag" + id, kind: "flag", rel: relAngle(op.flagX, op.flagZ), dist: pd, ready: op.flagReady, outpost: id });
      void def;
    }
    if (op.discovered && !op.alarmDisabled) {
      let bestA: { x: number; z: number } | null = null;
      let bd = Infinity;
      for (const c of e.colliders) {
        if (c.kind !== "alarm" || c.dead || c.outpost !== id) continue;
        const d = distTo(c.x, c.z);
        if (d < bd) {
          bd = d;
          bestA = { x: c.x, z: c.z };
        }
      }
      if (bestA && bd < 70) {
        let ay = 0;
        for (const c of e.colliders) if (c.kind === "alarm" && c.outpost === id && !c.dead && c.x === bestA.x && c.z === bestA.z) ay = c.y1 + 0.35;
        const pr = projectPoint(eye, yaw, pitch, tanHalf, aspect, bestA.x, ay + 0.9, bestA.z);
        markers.push({ id: "alarm" + id, kind: "alarm", sx: pr.sx, sy: pr.sy, onScreen: pr.onScreen, dist: bd, outpost: id });
        compass.push({ id: "alarm" + id, kind: "alarm", rel: relAngle(bestA.x, bestA.z), dist: bd, outpost: id });
      }
    }
  }
  for (const pk of e.pickups) {
    if (pk.taken || pk.kind !== "chest") continue;
    const d = distTo(pk.x, pk.z);
    if (d > 26) continue;
    const pr = projectPoint(eye, yaw, pitch, tanHalf, aspect, pk.x, pk.y + 0.8, pk.z);
    markers.push({ id: "chest" + pk.id, kind: "chest", sx: pr.sx, sy: pr.sy, onScreen: pr.onScreen, dist: d, outpost: pk.outpost });
    compass.push({ id: "chest" + pk.id, kind: "chest", rel: relAngle(pk.x, pk.z), dist: d });
  }
  if (boss && bossEnemy) {
    const def = ENEMIES.boss;
    const pr = projectPoint(eye, yaw, pitch, tanHalf, aspect, bossEnemy.x, bossEnemy.y + def.height + 0.6, bossEnemy.z);
    markers.push({ id: "boss", kind: "boss", sx: pr.sx, sy: pr.sy, onScreen: pr.onScreen, dist: distTo(bossEnemy.x, bossEnemy.z), hp: boss.hp, maxHp: boss.maxHp });
    compass.push({ id: "boss", kind: "boss", rel: relAngle(bossEnemy.x, bossEnemy.z), dist: distTo(bossEnemy.x, bossEnemy.z) });
  }

  const briefs = e.outpostBriefs();
  const curW = e.weapon;

  useGameStore.getState().patch({
    hp: Math.max(0, Math.ceil(p.hp)),
    maxHp: p.maxHp,
    medkits: p.medkits,
    maxMedkits: p.maxMedkits,
    firebombs: p.firebombs,
    maxFirebombs: p.maxFirebombs,
    weaponSlots,
    slot: e.slot,
    ads: e.ads,
    binoc: p.binoc,
    crouch: p.crouchT > 0.55,
    reloadPct: curW.reloading ? 1 - Math.max(0, curW.reloadT) / (WEAPONS[e.slot].reload * (e.hasPerk("scavenger") ? 0.8 : 1)) : 0,
    xp: e.xp,
    level: e.level,
    xpNext: e.xpNext,
    xpFloor: xpTotalForLevel(e.level),
    outposts: briefs,
    stealth: { awareness: maxAw, hidden, combat },
    alarm,
    prompt: e.prompt,
    markers,
    compass,
    tagged,
    perkOptions: e.perkOptions,
    ownedPerks: Array.from(e.ownedPerks),
    boss,
    canRevive: !e.reviveUsed,
    time: e.time,
    kills: e.stats.kills,
    heading: -p.yaw,
  });
}

export const RANK_THRESHOLDS = RANK_TABLE;

/* ----------------------------- 调试（?debug=1） ----------------------------- */

export function debugSetLook(yaw: number, pitch: number): void {
  if (!engine) return;
  engine.player.yaw = yaw;
  engine.player.pitch = pitch;
}

export function debugTeleport(x: number, z: number): void {
  if (!engine) return;
  engine.player.x = x;
  engine.player.z = z;
  engine.player.vx = 0;
  engine.player.vz = 0;
  syncStore();
}
