import { WEAPON_ORDER, WEAPONS, type WeaponConfig } from "../config/weapons";
import type { WeaponId } from "../types";

export interface WeaponInput {
  triggerHeld: boolean;
  triggerPressed: boolean;
  reloadPressed: boolean;
  switchTo: WeaponId | null;
  canFire: boolean;
}

export interface WeaponSnapshot {
  weaponId: WeaponId;
  magazine: number;
  reserve: number | null;
  isReloading: boolean;
  isSwitching: boolean;
  reloadProgress: number;
  switchProgress: number;
}

interface AmmoState {
  magazine: number;
  reserve: number;
}

export type WeaponEvent =
  | {
      type: "fired";
      weaponId: WeaponId;
      magazine: number;
      reserve: number | null;
    }
  | {
      type: "dry-fire";
      weaponId: WeaponId;
    }
  | {
      type: "reload-start";
      weaponId: WeaponId;
      duration: number;
    }
  | {
      type: "reload-complete";
      weaponId: WeaponId;
      magazine: number;
      reserve: number | null;
    }
  | {
      type: "switch-start";
      from: WeaponId;
      to: WeaponId;
    }
  | {
      type: "switch-complete";
      weaponId: WeaponId;
      magazine: number;
      reserve: number | null;
    };

interface SwitchState {
  from: WeaponId;
  to: WeaponId;
  startedAt: number;
  endsAt: number;
}

interface ReloadState {
  weaponId: WeaponId;
  startedAt: number;
  endsAt: number;
}

function initialAmmo(config: WeaponConfig): AmmoState {
  return {
    magazine: config.magazineSize,
    reserve: config.reserveMax ?? 0,
  };
}

export class WeaponController {
  private configs: Record<WeaponId, WeaponConfig>;
  private ammo: Record<WeaponId, AmmoState>;
  private current: WeaponId;
  private cooldownUntil = 0;
  private switching: SwitchState | null = null;
  private reloading: ReloadState | null = null;

  constructor(configs: Record<WeaponId, WeaponConfig>, initial: WeaponId = "rifle") {
    this.configs = configs;
    this.current = initial;
    this.ammo = {
      pistol: initialAmmo(configs.pistol),
      rifle: initialAmmo(configs.rifle),
      shotgun: initialAmmo(configs.shotgun),
    };
  }

  get currentId(): WeaponId {
    return this.current;
  }

  get currentConfig(): WeaponConfig {
    return this.configs[this.current];
  }

  getSnapshot(now: number): WeaponSnapshot {
    const ammo = this.ammo[this.current];
    const config = this.configs[this.current];
    return {
      weaponId: this.current,
      magazine: ammo.magazine,
      reserve: config.reserveMax === null ? null : ammo.reserve,
      isReloading: this.reloading !== null,
      isSwitching: this.switching !== null,
      reloadProgress: this.reloading
        ? Math.min(1, Math.max(0, (now - this.reloading.startedAt) / (this.reloading.endsAt - this.reloading.startedAt)))
        : 0,
      switchProgress: this.switching
        ? Math.min(1, Math.max(0, (now - this.switching.startedAt) / (this.switching.endsAt - this.switching.startedAt)))
        : 0,
    };
  }

  update(now: number, input: WeaponInput): WeaponEvent[] {
    const events: WeaponEvent[] = [];

    if (this.reloading && now >= this.reloading.endsAt) {
      const id = this.reloading.weaponId;
      const config = this.configs[id];
      const ammo = this.ammo[id];
      const capacity = config.magazineSize - ammo.magazine;
      if (config.reserveMax === null) {
        ammo.magazine += capacity;
      } else {
        const loaded = Math.min(capacity, ammo.reserve);
        ammo.magazine += loaded;
        ammo.reserve -= loaded;
      }
      this.reloading = null;
      events.push({
        type: "reload-complete",
        weaponId: id,
        magazine: ammo.magazine,
        reserve: config.reserveMax === null ? null : ammo.reserve,
      });
    }

    if (this.switching && now >= this.switching.endsAt) {
      this.current = this.switching.to;
      this.switching = null;
      const ammo = this.ammo[this.current];
      const config = this.configs[this.current];
      events.push({
        type: "switch-complete",
        weaponId: this.current,
        magazine: ammo.magazine,
        reserve: config.reserveMax === null ? null : ammo.reserve,
      });
    }

    if (input.switchTo && input.switchTo !== this.current && !this.switching) {
      const to = input.switchTo;
      const from = this.current;
      if (this.reloading) this.reloading = null;
      const duration = this.configs[to].switchDuration;
      this.switching = { from, to, startedAt: now, endsAt: now + duration };
      events.push({ type: "switch-start", from, to });
      return events;
    }

    if (this.switching) return events;

    if (
      input.reloadPressed &&
      !this.reloading &&
      this.ammo[this.current].magazine < this.configs[this.current].magazineSize &&
      (this.configs[this.current].reserveMax === null || this.ammo[this.current].reserve > 0)
    ) {
      const config = this.configs[this.current];
      this.reloading = {
        weaponId: this.current,
        startedAt: now,
        endsAt: now + config.reloadDuration,
      };
      events.push({ type: "reload-start", weaponId: this.current, duration: config.reloadDuration });
      return events;
    }

    if (this.reloading) return events;

    const config = this.configs[this.current];
    const ammo = this.ammo[this.current];
    const wantsToFire = config.fireMode === "auto" ? input.triggerHeld : input.triggerPressed;
    if (!input.canFire) return events;

    if (wantsToFire && ammo.magazine <= 0) {
      if (input.triggerPressed) events.push({ type: "dry-fire", weaponId: this.current });
      return events;
    }

    if (wantsToFire && now >= this.cooldownUntil) {
      ammo.magazine -= 1;
      this.cooldownUntil = now + config.fireInterval;
      events.push({
        type: "fired",
        weaponId: this.current,
        magazine: ammo.magazine,
        reserve: config.reserveMax === null ? null : ammo.reserve,
      });
    }

    return events;
  }

  resupply(): void {
    for (const id of WEAPON_ORDER) {
      const config = this.configs[id];
      if (config.reserveMax !== null) {
        this.ammo[id].reserve = config.reserveMax;
      }
    }
  }
}

export function createWeaponController(initial: WeaponId = "rifle"): WeaponController {
  return new WeaponController(WEAPONS, initial);
}
