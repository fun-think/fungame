import { PLAYER } from "../config/gameplay";

export interface LookState {
  yaw: number;
  pitch: number;
}

const PITCH_LIMIT = (PLAYER.pitchLimitDeg * Math.PI) / 180;

export function applyLook(
  current: LookState,
  deltaX: number,
  deltaY: number,
  sensitivity: number,
  invertY: boolean,
  adsScale: number,
): LookState {
  const scale = PLAYER.baseLookSensitivity * sensitivity * adsScale;
  const yaw = current.yaw - deltaX * scale;
  const pitchDirection = invertY ? 1 : -1;
  const pitch = Math.max(
    -PITCH_LIMIT,
    Math.min(PITCH_LIMIT, current.pitch + deltaY * scale * pitchDirection),
  );
  return { yaw, pitch };
}
