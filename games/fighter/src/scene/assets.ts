/** 场景资源路径 */
import { useGLTF, useTexture } from "@react-three/drei";
import type { FighterId } from "../game/types";

const BASE = (import.meta.env.BASE_URL || "/").replace(/\/?$/, "/");

export const ART = {
  keyart: `${BASE}art/keyart.jpg`,
  arena: `${BASE}art/arena.jpg`,
  stageBackdrop: `${BASE}art/stage_backdrop.jpg`,
  portraitYan: `${BASE}art/portrait_yan.jpg`,
  portraitLei: `${BASE}art/portrait_lei.jpg`,
  faceYan: `${BASE}art/face_yan.jpg`,
  faceLei: `${BASE}art/face_lei.jpg`,
};

export const TEX = {
  floor: `${BASE}tex/floor.jpg`,
  wall: `${BASE}tex/wall.jpg`,
};

export const MODELS: Record<FighterId, string> = {
  yan: `${BASE}models/yan.glb`,
  lei: `${BASE}models/lei.glb`,
};

export function preloadFighterAssets(): void {
  (Object.values(MODELS) as string[]).forEach((url) => useGLTF.preload(url));
  useTexture.preload(TEX.floor);
  useTexture.preload(TEX.wall);
}
