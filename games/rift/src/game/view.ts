/** 第一/第三人称相机视图（纯函数）：引擎用它确定射线起点，渲染层用它摆放相机与枪口。 */
import { PLAYER, WEAPONS } from "./config";
import { colliderBox, rayBox } from "./math";
import type { CameraMode, Collider, PlayerState, WeaponState } from "./types";

export const TPS_CAM = {
  dist: 3.4,
  side: 0.58,
  up: 0.28,
  adsDist: 1.85,
  adsSide: 0.52,
  adsUp: 0.16,
  targetY: 1.5,
  minDist: 0.55,
  pad: 0.14,
} as const;

export interface CameraView {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  fov: number;
  fx: number;
  fy: number;
  fz: number;
  rx: number;
  rz: number;
  muzzleX: number;
  muzzleY: number;
  muzzleZ: number;
  tpsDist: number;
}

export interface ViewSource {
  player: PlayerState;
  weapon: WeaponState;
  cameraMode: CameraMode;
  ads: boolean;
}

export function computeView(e: ViewSource, colliders: readonly Collider[]): CameraView {
  const p = e.player;
  const def = WEAPONS[e.weapon.id];
  const yaw = p.yaw;
  const pitch = p.pitch;
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const sy = Math.sin(yaw);
  const cy = Math.cos(yaw);
  const fx = -sy * cp;
  const fy = sp;
  const fz = -cy * cp;
  const rx = cy;
  const rz = -sy;
  const ux = sy * sp;
  const uy = cp;
  const uz = cy * sp;

  if (e.cameraMode === "fps") {
    const x = p.x;
    const y = p.y + PLAYER.eye;
    const z = p.z;
    const [mf, mr, mu] = e.ads ? def.view.muzzleAds : def.view.muzzleHip;
    return {
      x,
      y,
      z,
      yaw,
      pitch,
      fov: e.ads ? def.adsFov : def.hipFov,
      fx,
      fy,
      fz,
      rx,
      rz,
      muzzleX: x + fx * mf + rx * mr - ux * mu,
      muzzleY: y + fy * mf - uy * mu,
      muzzleZ: z + fz * mf + rz * mr - uz * mu,
      tpsDist: 0,
    };
  }

  const dist = e.ads ? TPS_CAM.adsDist : TPS_CAM.dist;
  const side = e.ads ? TPS_CAM.adsSide : TPS_CAM.side;
  const up = e.ads ? TPS_CAM.adsUp : TPS_CAM.up;
  const tx = p.x;
  const ty = p.y + TPS_CAM.targetY;
  const tz = p.z;
  let dx = -fx * dist + rx * side;
  let dy = up;
  let dz = -fz * dist + rz * side;
  const len = Math.hypot(dx, dy, dz) || 1;
  dx /= len;
  dy /= len;
  dz /= len;
  let best = len;
  for (const c of colliders) {
    const t = rayBox(tx, ty, tz, dx, dy, dz, colliderBox(c));
    if (t !== null && t < best) best = t;
  }
  const d = Math.max(TPS_CAM.minDist, best - TPS_CAM.pad);
  return {
    x: tx + dx * d,
    y: ty + dy * d,
    z: tz + dz * d,
    yaw,
    pitch,
    fov: e.ads ? def.tpsAdsFov : def.tpsFov,
    fx,
    fy,
    fz,
    rx,
    rz,
    muzzleX: p.x + fx * 0.42 + rx * 0.26,
    muzzleY: p.y + 1.08 + fy * 0.42,
    muzzleZ: p.z + fz * 0.42 + rz * 0.26,
    tpsDist: d,
  };
}
