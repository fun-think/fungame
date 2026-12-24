import type { WeaponId } from "../types";

export type FireMode = "semi" | "auto";

export interface WeaponConfig {
  id: WeaponId;
  name: string;
  code: string;
  fireMode: FireMode;
  magazineSize: number;
  reserveMax: number | null;
  damage: number;
  pellets: number;
  range: number;
  fireInterval: number;
  reloadDuration: number;
  switchDuration: number;
  headshotMultiplier: number;
  spreadHipDeg: number;
  spreadAdsDeg: number;
  spreadPerShotDeg: number;
  spreadRecoveryDegPerSecond: number;
  recoilPitchDeg: number;
  recoilYawDeg: number;
  adsFov: number;
  adsSensitivityScale: number;
  adsMoveSpeed: number;
}

export const WEAPONS: Record<WeaponId, WeaponConfig> = {
  pistol: {
    id: "pistol",
    name: "手枪",
    code: "P-9",
    fireMode: "semi",
    magazineSize: 12,
    reserveMax: null,
    damage: 34,
    pellets: 1,
    range: 150,
    fireInterval: 1 / 4.5,
    reloadDuration: 1.3,
    switchDuration: 0.35,
    headshotMultiplier: 2,
    spreadHipDeg: 0.35,
    spreadAdsDeg: 0.12,
    spreadPerShotDeg: 0.25,
    spreadRecoveryDegPerSecond: 8,
    recoilPitchDeg: 0.55,
    recoilYawDeg: 0.16,
    adsFov: 55,
    adsSensitivityScale: 0.8,
    adsMoveSpeed: 3.5,
  },
  rifle: {
    id: "rifle",
    name: "步枪",
    code: "AR-4",
    fireMode: "auto",
    magazineSize: 30,
    reserveMax: 180,
    damage: 20,
    pellets: 1,
    range: 150,
    fireInterval: 0.1,
    reloadDuration: 1.9,
    switchDuration: 0.35,
    headshotMultiplier: 2,
    spreadHipDeg: 0.9,
    spreadAdsDeg: 0.3,
    spreadPerShotDeg: 0.12,
    spreadRecoveryDegPerSecond: 6,
    recoilPitchDeg: 0.35,
    recoilYawDeg: 0.2,
    adsFov: 55,
    adsSensitivityScale: 0.8,
    adsMoveSpeed: 3.5,
  },
  shotgun: {
    id: "shotgun",
    name: "霰弹枪",
    code: "SG-8",
    fireMode: "semi",
    magazineSize: 8,
    reserveMax: 48,
    damage: 12,
    pellets: 8,
    range: 120,
    fireInterval: 1 / 1.1,
    reloadDuration: 2.2,
    switchDuration: 0.35,
    headshotMultiplier: 2,
    spreadHipDeg: 6,
    spreadAdsDeg: 4.2,
    spreadPerShotDeg: 1,
    spreadRecoveryDegPerSecond: 10,
    recoilPitchDeg: 3,
    recoilYawDeg: 0.8,
    adsFov: 65,
    adsSensitivityScale: 0.85,
    adsMoveSpeed: 3.5,
  },
};

export const WEAPON_ORDER: WeaponId[] = ["pistol", "rifle", "shotgun"];
export const DEFAULT_WEAPON: WeaponId = "rifle";
export const MAX_SPREAD_DEG = 12;
export const MOVEMENT_SPREAD_DEG = 1.5;
