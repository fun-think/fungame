/** 会话控制：菜单/游玩/暂停/结算切换、指针锁定、芯片 / 事件 / 楼层过渡、广告复活、元进度结算与存档。 */
import type { AdResult } from "@fungame/game-sdk";
import { audio } from "./audio";
import { CHIPS, ENEMIES, EVENTS, META_UPGRADES, PLAYER, RULES, ROOM_META, ROOM_TOTAL, WEAPONS, floorDef, type MetaUpgradeId } from "./config";
import { engine } from "./engine";
import { buildStep, clearEdges, clearInput } from "./input";
import { loadMeta, mergeMeta, metaUpgradeCost, runCoreReward, saveMeta, type MetaState } from "./meta";
import { saveBest } from "./records";
import { useGameStore, type BossInfo, type ResultSummary, type WeaponSlotInfo } from "./store";
import type { BossType, CameraMode, ChipId, EngineEvent, RunResult, WeaponId, WeaponState } from "./types";
import { IS_TOUCH } from "../scene/layout";

let canvasEl: HTMLCanvasElement | null = null;
let calloutSeq = 0;
let hitSeq = 0;
let hurtSeq = 0;
let calloutTimer: ReturnType<typeof setTimeout> | null = null;
let lastSnap = "";
let adRequester: ((placement: "revive") => Promise<AdResult>) | null = null;

const BOSS_CALLOUT: Record<BossType, { title: string; sub: string; phase: string }> = {
  sentinel: { title: "哨兵 · SENTINEL", sub: "避免机炮扫射、重锤砸地与追踪导弹", phase: "哨兵 · 过热 — 第二阶段：召唤增援与六连导弹" },
  reaper: { title: "收割者 · REAPER", sub: "避开瞬影突刺的直线路径与旋风斩范围", phase: "收割者 · 相位分裂 — 第二阶段：召唤自爆虫并强化突刺" },
  core: { title: "裂隙主脑 · RIFT CORE", sub: "穿行于环形弹幕与追踪光球之间，优先清理浮游炮", phase: "主脑 · 过载 — 第二阶段：三重环幕与六枚追踪光球" },
};

export function initSession(): void {
  const st = useGameStore.getState();
  engine.cameraMode = st.cameraMode;
  engine.reset();
  const meta = loadMeta();
  useGameStore.setState({ meta });
  if (st.difficulty > meta.maxDifficulty) useGameStore.setState({ difficulty: meta.maxDifficulty });
  audio.setScene("menu");
}

export function setAdRequester(fn: (placement: "revive") => Promise<AdResult>): void {
  adRequester = fn;
}

export function setCanvas(el: HTMLCanvasElement | null): void {
  canvasEl = el;
}

export function isPointerLocked(): boolean {
  return canvasEl !== null && document.pointerLockElement === canvasEl;
}

export function requestPointerLock(): void {
  if (IS_TOUCH) return;
  try {
    const maybe = canvasEl?.requestPointerLock?.() as unknown;
    if (maybe && typeof (maybe as Promise<void>).catch === "function") {
      (maybe as Promise<void>).catch(() => {});
    }
  } catch {
    /* 浏览器拒绝（例如非用户手势）时忽略：可点击画面重试 */
  }
}

function releasePointerLock(): void {
  try {
    if (document.pointerLockElement) document.exitPointerLock();
  } catch {
    /* ignore */
  }
}

function beginRun(): void {
  const st = useGameStore.getState();
  const meta = st.meta;
  const difficulty = Math.min(st.difficulty, meta.maxDifficulty);
  engine.cameraMode = st.cameraMode;
  engine.startRun(st.starterWeapon, { difficulty, meta: { vitality: meta.upgrades.vitality, firepower: meta.upgrades.firepower, salvage: meta.upgrades.salvage } });
  useGameStore.getState().resetForRun();
  useGameStore.setState({ phase: "playing", hitmarker: { id: 0, crit: false }, hurtId: 0, chipOptions: null, event: null, floorClear: null, difficulty, floor: 1, floorTotal: engine.floorTotal });
  audio.setScene("playing");
  audio.setFloor(1);
  audio.setBoss(false);
  lastSnap = "";
  syncStore(true);
}

export function startFromMenu(): void {
  audio.unlock();
  audio.play("ui");
  beginRun();
  requestPointerLock();
}

export function pauseRun(): void {
  if (useGameStore.getState().phase !== "playing") return;
  if (engine.frozen()) return;
  useGameStore.setState({ phase: "paused" });
  clearEdges();
  clearInput();
  releasePointerLock();
  audio.setScene("paused");
}

export function resumeRun(): void {
  if (useGameStore.getState().phase !== "paused") return;
  audio.unlock();
  useGameStore.setState({ phase: "playing" });
  audio.setScene("playing");
  requestPointerLock();
}

export function togglePause(): void {
  const phase = useGameStore.getState().phase;
  if (phase === "playing") pauseRun();
  else if (phase === "paused") resumeRun();
}

export function retryRun(): void {
  audio.unlock();
  audio.play("ui");
  beginRun();
  requestPointerLock();
}

export function toMenu(): void {
  audio.play("ui");
  engine.reset();
  clearInput();
  if (calloutTimer) clearTimeout(calloutTimer);
  calloutTimer = null;
  useGameStore.setState({ phase: "menu", callout: null, result: null, chipOptions: null, event: null, floorClear: null, pointerLocked: false, boss: null, canRevive: false });
  releasePointerLock();
  audio.setScene("menu");
  lastSnap = "";
  syncStore(true);
}

export function setCameraMode(mode: CameraMode): void {
  engine.cameraMode = mode;
  useGameStore.getState().setCameraMode(mode);
}

export function toggleCameraMode(): void {
  setCameraMode(useGameStore.getState().cameraMode === "fps" ? "tps" : "fps");
}

export function setSensitivity(v: number): void {
  useGameStore.getState().setSensitivity(v);
}

export function setInvertY(v: boolean): void {
  useGameStore.getState().setInvertY(v);
}

export function setMuted(m: boolean): void {
  useGameStore.getState().setMuted(m);
  audio.setMuted(m);
}

export function setStarterWeapon(id: WeaponId): void {
  useGameStore.getState().setStarterWeapon(id);
}

// ------------------------------------------------------------- 元进度 ---

function commitMeta(meta: MetaState): void {
  saveMeta(meta);
  useGameStore.getState().setMeta(meta);
}

export function setDifficulty(level: number): void {
  const meta = useGameStore.getState().meta;
  useGameStore.getState().setDifficulty(Math.min(meta.maxDifficulty, Math.max(1, level)));
}

/** 用核心购买永久升级（menu 里点击）。 */
export function buyUpgrade(id: MetaUpgradeId): boolean {
  const meta = useGameStore.getState().meta;
  const level = meta.upgrades[id];
  const cost = metaUpgradeCost(id, level);
  if (cost === null || meta.cores < cost) return false;
  const def = META_UPGRADES.find((u) => u.id === id);
  const next: MetaState = { ...meta, cores: meta.cores - cost, upgrades: { ...meta.upgrades, [id]: level + 1 } };
  commitMeta(next);
  audio.unlock();
  audio.play("buy");
  showCallout(`已升级 · ${def?.name ?? id}`, `Lv.${level + 1} / ${def?.costs.length ?? 3}`);
  return true;
}

/** 宿主通过 init 指令下发的云存档（元进度 / 最高分）。 */
export function applyRemoteSave(raw: unknown): void {
  if (!raw || typeof raw !== "object") return;
  const remote = mergeMeta((raw as { meta?: unknown }).meta ?? raw);
  const local = useGameStore.getState().meta;
  const weight = (m: MetaState) => m.cores + m.wins * 100 + m.maxDifficulty * 50 + m.upgrades.vitality * 10 + m.upgrades.firepower * 10 + m.upgrades.salvage * 10;
  if (weight(remote) > weight(local)) commitMeta(remote);
}

/** 指针锁定状态变化（Esc 解锁 → 暂停；芯片 / 事件 / 楼层过渡期间不算）。 */
export function handlePointerLockChange(locked: boolean): void {
  useGameStore.setState({ pointerLocked: locked });
  const phase = useGameStore.getState().phase;
  if (!locked && phase === "playing" && !engine.frozen()) pauseRun();
}

/** 鼠标视角增量（未缩放像素）。 */
export function applyLook(dx: number, dy: number): void {
  const st = useGameStore.getState();
  if (st.phase !== "playing" || engine.frozen()) return;
  const s = 0.0022 * st.sensitivity;
  engine.look(dx * s, dy * s * (st.invertY ? -1 : 1));
}

/** 芯片三选一：应用芯片、关闭弹窗并重新锁定鼠标。 */
export function chooseChip(chip: ChipId): void {
  audio.unlock();
  const ok = engine.chooseChip(chip);
  if (!ok) return;
  audio.play("select");
  useGameStore.setState({ chipOptions: null });
  lastSnap = "";
  syncStore(true);
  requestPointerLock();
}

/** 事件房间：选择选项（0 / 1）。 */
export function chooseEventOption(option: number): void {
  audio.unlock();
  const ok = engine.chooseEventOption(option);
  if (!ok) return;
  useGameStore.setState({ event: null });
  lastSnap = "";
  syncStore(true);
  requestPointerLock();
}

/** 层末 Boss 击破后进入下一层。 */
export function nextFloor(): void {
  audio.unlock();
  const ok = engine.nextFloor();
  if (!ok) return;
  useGameStore.setState({ floorClear: null });
  audio.setFloor(engine.floor);
  audio.setBoss(false);
  lastSnap = "";
  syncStore(true);
  requestPointerLock();
}

/** 观看激励广告复活（每局一次）。 */
export async function reviveWithAd(): Promise<boolean> {
  const st = useGameStore.getState();
  if (st.phase !== "over" || !st.canRevive || !adRequester) return false;
  audio.unlock();
  let res: AdResult;
  try {
    res = await adRequester("revive");
  } catch {
    return false;
  }
  if (!res.completed) return false;
  const ok = engine.revive();
  if (!ok) return false;
  useGameStore.setState({ phase: "playing", result: null, canRevive: false, revived: true, chipOptions: null, event: null, floorClear: null });
  audio.setScene("playing");
  audio.setBoss(engine.enemies.some((e) => ENEMIES[e.type].boss && !e.dead));
  lastSnap = "";
  syncStore(true);
  requestPointerLock();
  return true;
}

function showCallout(title: string, sub: string): void {
  if (calloutTimer) clearTimeout(calloutTimer);
  const id = ++calloutSeq;
  useGameStore.setState({ callout: { id, title, sub } });
  calloutTimer = setTimeout(() => {
    if (useGameStore.getState().callout?.id === id) useGameStore.setState({ callout: null });
  }, 2200);
}

function finishRun(type: RunResult): void {
  const st = useGameStore.getState();
  const e = engine;
  const accuracy = e.shotsFired > 0 ? e.shotsHit / e.shotsFired : 0;
  const newBest = e.score > st.best;
  const bestScore = Math.max(st.best, e.score);
  const bestKills = Math.max(st.bestKills, e.kills);
  if (newBest || e.kills > st.bestKills) saveBest({ score: bestScore, kills: bestKills });

  const coresGained = runCoreReward(e.floor, e.roomsCleared, e.kills, type === "victory");
  const meta = st.meta;
  const nextMeta: MetaState = {
    ...meta,
    cores: meta.cores + coresGained,
    wins: meta.wins + (type === "victory" ? 1 : 0),
    maxDifficulty: type === "victory" && e.difficulty >= meta.maxDifficulty ? Math.min(3, meta.maxDifficulty + 1) : meta.maxDifficulty,
  };
  commitMeta(nextMeta);

  const result: ResultSummary = {
    type,
    score: e.score,
    kills: e.kills,
    headshots: e.headshots,
    accuracy,
    time: e.time,
    floor: e.floor,
    room: e.roomIndex + 1,
    rooms: e.roomsCleared,
    chips: [...e.chips],
    difficulty: e.difficulty,
    coresGained,
    revived: e.revived,
    newBest: newBest && e.score > 0,
    best: bestScore,
  };
  const canRevive = type === "defeat" && !e.revived && adRequester !== null;
  useGameStore.setState({ phase: "over", result, best: bestScore, bestKills, chipOptions: null, event: null, floorClear: null, canRevive, revived: e.revived });
  audio.setScene("over");
  audio.play(type === "victory" ? "victory" : "defeat");
  releasePointerLock();
}

function drainEvents(): void {
  const events = engine.events.splice(0, engine.events.length);
  for (const ev of events) handleEvent(ev);
}

function handleEvent(ev: EngineEvent): void {
  switch (ev.type) {
    case "shot":
      audio.play("shot");
      break;
    case "empty":
      audio.play("empty");
      break;
    case "reloadStart":
      audio.play("reloadStart");
      break;
    case "reloadEnd":
      audio.play("reloadEnd");
      break;
    case "hit":
      useGameStore.setState({ hitmarker: { id: ++hitSeq, crit: ev.crit } });
      audio.play(ev.crit ? "crit" : "hit");
      break;
    case "kill":
      audio.play("kill");
      break;
    case "hurt":
      useGameStore.setState({ hurtId: ++hurtSeq });
      audio.play("hurt");
      break;
    case "dash":
      audio.play("dash");
      break;
    case "spawn":
      audio.play("spawn");
      break;
    case "enemyShoot":
      audio.play("enemyShoot");
      break;
    case "roomEnter": {
      const meta = ROOM_META[ev.room];
      showCallout(`第 ${engine.floor} 层 · 房间 ${ev.index + 1}/${ev.total} · ${meta.name}`, meta.desc);
      useGameStore.setState({ transitionId: useGameStore.getState().transitionId + 1, chipOptions: null, event: null, floorClear: null, interactPrompt: null });
      audio.play("room");
      audio.setFloor(engine.floor);
      audio.setBoss(ev.room === "boss");
      break;
    }
    case "waveStart":
      audio.play("waveStart");
      if (ev.wave > 0) showCallout(`第 ${ev.wave + 1} 波`, `共 ${ev.waves} 波 · 剩余敌人即将进场`);
      break;
    case "waveClear":
      audio.play("waveClear");
      if (ev.wave + 1 < engine.waves.length) showCallout("波次肃清", `生命 +${RULES.healPerWave} · 合金 +${RULES.waveClearCredits} · 分数 +${RULES.waveClearBonus}`);
      break;
    case "roomClear":
      audio.play("roomClear");
      break;
    case "chipChoice":
      clearInput();
      useGameStore.setState({ chipOptions: ev.options });
      releasePointerLock();
      break;
    case "chipChosen": {
      const c = CHIPS[ev.chip];
      showCallout(`获得芯片 · ${c.name}`, c.desc);
      break;
    }
    case "weaponPickup": {
      const def = WEAPONS[ev.weapon];
      showCallout(`装备「${def.name}」`, def.blurb);
      audio.play("pickup");
      break;
    }
    case "weaponSwitch":
      audio.play("switch");
      break;
    case "buy":
      audio.play("buy");
      if (ev.kind === "weapon") showCallout("购买成功", "新武器已装备");
      else if (ev.kind === "heal") showCallout("修复完成", `生命 +${RULES.shopHealAmount}`);
      break;
    case "deny":
      audio.play("deny");
      showCallout("合金不足", "继续清场或在其他门之间做选择");
      break;
    case "eventOpen": {
      clearInput();
      useGameStore.setState({ event: ev.id });
      releasePointerLock();
      const def = EVENTS[ev.id];
      audio.play("room");
      void def;
      break;
    }
    case "eventResolved": {
      const def = EVENTS[ev.id];
      showCallout(def.title, def.options[ev.option]?.label ?? "");
      audio.play("select");
      break;
    }
    case "floorClear": {
      clearInput();
      const def = floorDef(ev.floor);
      useGameStore.setState({ floorClear: ev.floor });
      releasePointerLock();
      showCallout(`第 ${ev.floor} 层 · ${def.name} 已肃清`, ev.floor < engine.floorTotal ? "选择「进入下一层」继续深入" : "全部区域已肃清");
      audio.play("floorClear");
      audio.setBoss(false);
      break;
    }
    case "nextFloor": {
      const def = floorDef(ev.floor);
      showCallout(`第 ${ev.floor} 层 · ${def.name}`, def.desc);
      useGameStore.setState({ transitionId: useGameStore.getState().transitionId + 1, floorClear: null });
      audio.setFloor(ev.floor);
      audio.setBoss(false);
      break;
    }
    case "heal":
      break;
    case "explode":
      audio.play("explode");
      break;
    case "shieldHit":
      audio.play("shield");
      break;
    case "shieldBreak":
      audio.play("shieldBreak");
      showCallout("护盾击破", "重装兵进入 1.8 秒硬直");
      break;
    case "bossSpawn": {
      const c = BOSS_CALLOUT[ev.boss];
      showCallout(c.title, c.sub);
      audio.setBoss(true);
      audio.play("bossIntro");
      break;
    }
    case "bossPhase": {
      const boss = engine.enemies.find((en) => ENEMIES[en.type].boss);
      const c = BOSS_CALLOUT[(boss?.type as BossType) ?? "sentinel"] ?? BOSS_CALLOUT.sentinel;
      showCallout("首领 · 进入第二阶段", c.phase);
      audio.play("bossPhase");
      break;
    }
    case "revive":
      showCallout("重新部署", "生命恢复至 50% · 冲击波击退全场敌人");
      audio.play("revive");
      break;
    case "victory":
      finishRun("victory");
      break;
    case "defeat":
      finishRun("defeat");
      break;
  }
}

function slotInfo(w: WeaponState | null): WeaponSlotInfo | null {
  if (!w) return null;
  const def = WEAPONS[w.id];
  return { id: w.id, name: def.name, glyph: def.glyph, rarity: w.rarity, affixes: [...w.affixes], ammo: w.ammo, reserve: w.reserve };
}

/** 引擎 → zustand 的 HUD 快照（只在变化时写入）。 */
function syncStore(force = false): void {
  const e = engine;
  const w = e.weapon;
  const p = e.player;
  const st = e.stats(w);
  const bossEnemy = e.enemies.find((en) => ENEMIES[en.type].boss && !en.dead);
  let boss: BossInfo | null = null;
  if (bossEnemy) {
    const bd = ENEMIES[bossEnemy.type];
    boss = { boss: bossEnemy.type as BossType, name: bd.name, nameEn: bd.nameEn, glyph: bd.glyph, hp: Math.max(0, Math.ceil(bossEnemy.hp)), maxHp: Math.ceil(bossEnemy.maxHp), phase2: bossEnemy.phase2 };
  }
  const snap = {
    hp: Math.max(0, Math.ceil(p.hp)),
    maxHp: e.maxHp,
    ammo: w.ammo,
    magSize: st.magSize,
    reserve: w.reserve,
    reloading: w.reloading,
    reloadProgress: w.reloading ? Math.min(1, w.reloadT / st.reloadTime) : 0,
    floor: e.floor,
    floorTotal: e.floorTotal,
    room: e.roomIndex + 1,
    roomTotal: ROOM_TOTAL,
    roomType: e.roomType,
    roomPhase: e.roomPhase,
    wave: e.waveIndex + 1,
    waveTotal: Math.max(1, e.waves.length),
    enemiesLeft: e.aliveEnemies().length + e.spawnQueue.length,
    weapons: [slotInfo(e.weapons[0]), slotInfo(e.weapons[1])],
    activeSlot: e.activeSlot,
    weaponId: w.id,
    chips: [...e.chips],
    boss,
    interactPrompt: e.interactPrompt,
    credits: e.credits,
    score: e.score,
    kills: e.kills,
    headshots: e.headshots,
    shotsFired: e.shotsFired,
    shotsHit: e.shotsHit,
    time: Math.floor(e.time),
    ads: e.ads,
    dashCd: Math.round(Math.max(0, p.dashCd) * 50) / 50,
    dashCdMax: PLAYER.dashCd * e.mods.dashCd,
    pointerLocked: isPointerLocked(),
    revived: e.revived,
    canRevive: e.status === "over" && e.result === "defeat" && !e.revived && adRequester !== null,
    difficulty: e.difficulty,
  };
  const key = JSON.stringify(snap);
  if (!force && key === lastSnap) return;
  lastSnap = key;
  useGameStore.setState(snap);
}

/** 每帧由 R3F 的 SessionTicker 调用。 */
export function tickSession(rawDelta: number): void {
  const dt = Math.min(Math.max(rawDelta, 0), 0.05);
  const phase = useGameStore.getState().phase;
  if (phase === "playing") {
    engine.update(dt, buildStep());
    drainEvents();
    syncStore();
  } else {
    clearEdges();
    if (phase === "over") engine.update(dt);
  }
}
