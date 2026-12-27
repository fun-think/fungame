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
  /** 第一人称武器模型每发的后坐冲量（击锤回弹 / 枪身上跳幅度） */
  viewKick: number;
  /** 开火瞬间的镜头 FOV 冲击（度）：快速回弹，制造枪口后坐的推进感 */
  fovKickDeg: number;
  /** 持续连射时后坐力逐步放大的上限倍率（1 = 不放大） */
  recoilRamp: number;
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
    fireInterval: 0.17,
    reloadDuration: 1.25,
    switchDuration: 0.32,
    headshotMultiplier: 2,
    spreadHipDeg: 0.26,
    spreadAdsDeg: 0.07,
    spreadPerShotDeg: 0.42,
    spreadRecoveryDegPerSecond: 11,
    recoilPitchDeg: 1.4,
    recoilYawDeg: 0.34,
    viewKick: 1.15,
    fovKickDeg: 0.7,
    recoilRamp: 1.15,
    adsFov: 54,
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
    fireInterval: 0.09,
    reloadDuration: 1.85,
    switchDuration: 0.32,
    headshotMultiplier: 2,
    spreadHipDeg: 0.7,
    spreadAdsDeg: 0.14,
    spreadPerShotDeg: 0.14,
    spreadRecoveryDegPerSecond: 8.5,
    recoilPitchDeg: 0.68,
    recoilYawDeg: 0.26,
    viewKick: 0.85,
    fovKickDeg: 0.38,
    recoilRamp: 1.35,
    adsFov: 52,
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
    switchDuration: 0.36,
    headshotMultiplier: 2,
    spreadHipDeg: 5.0,
    spreadAdsDeg: 3.3,
    spreadPerShotDeg: 1.2,
    spreadRecoveryDegPerSecond: 12,
    recoilPitchDeg: 5.0,
    recoilYawDeg: 1.2,
    viewKick: 2.2,
    fovKickDeg: 1.6,
    recoilRamp: 1.0,
    adsFov: 65,
    adsSensitivityScale: 0.85,
    adsMoveSpeed: 3.5,
  },
};

export const WEAPON_ORDER: WeaponId[] = ["pistol", "rifle", "shotgun"];
export const DEFAULT_WEAPON: WeaponId = "rifle";
export const MAX_SPREAD_DEG = 12;
export const MOVEMENT_SPREAD_DEG = 1.6;
