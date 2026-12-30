/** 调试 / QA 钩子（仅 ?debug=1 时挂到 window.__rift）。 */
import { useEffect } from "react";
import * as THREE from "three";
import { TEX } from "../scene/assets";
import { debugCam } from "../scene/debugCam";
import { DEBUG } from "../scene/layout";
import { audio } from "./audio";
import { engine } from "./engine";
import { input, setKey } from "./input";
import type { MetaUpgradeId } from "./config";
import {
  applyLook,
  buyUpgrade,
  chooseChip,
  chooseEventOption,
  nextFloor,
  resumeRun,
  retryRun,
  reviveWithAd,
  setCameraMode,
  setMuted,
  setStarterWeapon,
  startFromMenu,
  toMenu,
  togglePause,
} from "./session";
import { useGameStore } from "./store";
import type { EnemyType, RoomType, WeaponId } from "./types";
import { computeView } from "./view";

export function useDebug(): void {
  useEffect(() => {
    if (!DEBUG) return;
    const w = window as unknown as { __rift?: unknown; __riftFrame?: Record<string, number> };
    const v = new THREE.Vector3();
    w.__rift = {
      store: useGameStore,
      engine,
      audio,
      input,
      textures: TEX,
      start: (starter?: WeaponId) => {
        if (starter) setStarterWeapon(starter);
        startFromMenu();
      },
      retry: retryRun,
      menu: toMenu,
      pause: togglePause,
      resume: resumeRun,
      setCameraMode,
      setMuted,
      look: (dx: number, dy: number) => applyLook(dx, dy),
      setYaw: (yaw: number, pitch = 0) => {
        engine.player.yaw = yaw;
        engine.player.pitch = pitch;
      },
      teleport: (x: number, z: number) => {
        engine.player.x = x;
        engine.player.z = z;
      },
      key: (code: string, down: boolean) => setKey(code, down),
      fire: (on: boolean) => {
        input.fire = on;
      },
      ads: (on: boolean) => {
        input.ads = on;
      },
      hurt: (n: number) => engine.damagePlayer(n, 0, -50),
      killAll: () => engine.debugKillAll(),
      spawn: (type: EnemyType, x = 0, z = 3.4, elite = false) => {
        const e = engine.debugSpawn(type, x, z, elite);
        return e.id;
      },
      chooseChip: (chip: Parameters<typeof chooseChip>[0]) => chooseChip(chip),
      chooseEvent: (option: number) => chooseEventOption(option),
      nextFloor: () => nextFloor(),
      swapWeapon: () => engine.switchWeapon(),
      interact: () => engine.tryInteract(),
      jumpDoor: () => {
        const d = engine.doors[0];
        if (!d) return false;
        engine.player.x = d.x;
        engine.player.z = d.z;
        return true;
      },
      /** QA：直接跳到指定房间 / 楼层 / 合金 / 元进度。 */
      gotoRoom: (type: RoomType, index = 0) => {
        (engine as unknown as { beginRoom: (t: RoomType, i: number) => void }).beginRoom(type, index);
      },
      setFloor: (floor: number) => {
        engine.floor = floor;
      },
      setCredits: (n: number) => {
        engine.credits = n;
      },
      buyUpgrade: (id: MetaUpgradeId) => buyUpgrade(id),
      addCores: (n: number) => {
        const meta = useGameStore.getState().meta;
        useGameStore.getState().setMeta({ ...meta, cores: meta.cores + n });
      },
      revive: () => reviveWithAd(),
      snapshot: () => {
        const view = computeView(engine, engine.colliders);
        return {
          status: engine.status,
          result: engine.result,
          time: +engine.time.toFixed(2),
          floor: engine.floor,
          floorTotal: engine.floorTotal,
          difficulty: engine.difficulty,
          room: engine.roomIndex + 1,
          roomType: engine.roomType,
          roomPhase: engine.roomPhase,
          wave: engine.waveIndex + 1,
          waves: engine.waves.length,
          waveTimer: +engine.waveTimer.toFixed(2),
          waveLeft: engine.spawnQueue.length,
          awaitingChoice: engine.awaitingChoice,
          awaitingEvent: engine.awaitingEvent,
          awaitingFloor: engine.awaitingFloor,
          chipOptions: [...engine.chipOptions],
          eventId: engine.eventId,
          chips: [...engine.chips],
          credits: engine.credits,
          revived: engine.revived,
          doors: engine.doors.map((d) => ({ type: d.type, x: d.x, z: d.z })),
          pedestals: engine.pedestals.map((p) => ({ kind: p.kind, weapon: p.weapon, rarity: p.rarity, affixes: p.affixes, chip: p.chip, price: p.price, x: p.x, z: p.z, taken: p.taken })),
          interactPrompt: engine.interactPrompt,
          weapons: engine.weapons.map((wp) => (wp ? { id: wp.id, rarity: wp.rarity, affixes: wp.affixes, ammo: wp.ammo, reserve: wp.reserve, reloading: wp.reloading } : null)),
          activeSlot: engine.activeSlot,
          enemies: engine.enemies.map((e) => ({
            id: e.id,
            type: e.type,
            x: +e.x.toFixed(2),
            y: +e.y.toFixed(2),
            z: +e.z.toFixed(2),
            hp: Math.round(e.hp),
            maxHp: Math.round(e.maxHp),
            state: e.state,
            stateT: +e.stateT.toFixed(2),
            stateAge: +e.stateAge.toFixed(2),
            shield: Math.round(e.shield),
            shieldBroken: e.shieldBroken,
            elite: e.elite,
            phase2: e.phase2,
            dead: e.dead,
            spawnT: +e.spawnT.toFixed(2),
          })),
          projectiles: engine.projectiles.length,
          particles: engine.particles.length,
          tracers: engine.tracers.length,
          score: engine.score,
          kills: engine.kills,
          headshots: engine.headshots,
          shots: engine.shotsFired,
          hits: engine.shotsHit,
          roomsCleared: engine.roomsCleared,
          player: {
            x: +engine.player.x.toFixed(2),
            y: +engine.player.y.toFixed(2),
            z: +engine.player.z.toFixed(2),
            yaw: +engine.player.yaw.toFixed(3),
            pitch: +engine.player.pitch.toFixed(3),
            hp: engine.player.hp,
            maxHp: engine.maxHp,
            onGround: engine.player.onGround,
            invuln: +engine.player.invuln.toFixed(2),
            dashCd: +engine.player.dashCd.toFixed(2),
            dashT: +engine.player.dashT.toFixed(2),
          },
          weapon: {
            id: engine.weapon.id,
            rarity: engine.weapon.rarity,
            affixes: engine.weapon.affixes,
            ammo: engine.weapon.ammo,
            reserve: engine.weapon.reserve,
            reloading: engine.weapon.reloading,
            reloadT: +engine.weapon.reloadT.toFixed(2),
            cooldown: +engine.weapon.cooldown.toFixed(3),
          },
          cameraMode: engine.cameraMode,
          ads: engine.ads,
          view: { x: +view.x.toFixed(2), y: +view.y.toFixed(2), z: +view.z.toFixed(2), fov: +view.fov.toFixed(1), tpsDist: +view.tpsDist.toFixed(2) },
        };
      },
      info: () => {
        const s = useGameStore.getState();
        return {
          phase: s.phase,
          cameraMode: s.cameraMode,
          pointerLocked: s.pointerLocked,
          padConnected: s.padConnected,
          hp: s.hp,
          maxHp: s.maxHp,
          ammo: s.ammo,
          reserve: s.reserve,
          reloading: s.reloading,
          floor: s.floor,
          floorTotal: s.floorTotal,
          room: s.room,
          roomType: s.roomType,
          roomPhase: s.roomPhase,
          wave: s.wave,
          enemiesLeft: s.enemiesLeft,
          weapons: s.weapons,
          activeSlot: s.activeSlot,
          weaponId: s.weaponId,
          chips: s.chips,
          boss: s.boss,
          interactPrompt: s.interactPrompt,
          credits: s.credits,
          score: s.score,
          best: s.best,
          kills: s.kills,
          headshots: s.headshots,
          time: s.time,
          bestKills: s.bestKills,
          result: s.result,
          callout: s.callout,
          hitmarker: s.hitmarker,
          chipOptions: s.chipOptions,
          event: s.event,
          floorClear: s.floorClear,
          canRevive: s.canRevive,
          revived: s.revived,
          difficulty: s.difficulty,
          meta: s.meta,
          frame: w.__riftFrame ?? null,
          snapshot: (w.__rift as { snapshot: () => unknown }).snapshot(),
          audio: audio.audioInfo(),
        };
      },
      screenOf: (x: number, y: number, z: number) => {
        const cam = debugCam.camera;
        if (!cam) return null;
        v.set(x, y, z).project(cam);
        return { x: Math.round((v.x * 0.5 + 0.5) * window.innerWidth), y: Math.round((-v.y * 0.5 + 0.5) * window.innerHeight) };
      },
    };
    return () => {
      delete w.__rift;
    };
  }, []);
}
