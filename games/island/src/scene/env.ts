/** 环境：时间推进（午后 → 黄昏）、太阳方向与共享 shader uniform。 */
import * as THREE from "three";

const NOON = {
  sunDir: new THREE.Vector3(0.36, 0.84, 0.4).normalize(),
  sunColor: new THREE.Color("#fff4dc"),
  horizon: new THREE.Color("#cdeef7"),
  zenith: new THREE.Color("#2b7fd8"),
  fog: new THREE.Color("#c4e6f1"),
  deep: new THREE.Color("#0a5b9c"),
  shallow: new THREE.Color("#4fdccb"),
  hemiSky: new THREE.Color("#bfe6ff"),
  hemiGround: new THREE.Color("#5d7a4a"),
  sunI: 2.45,
  hemiI: 0.9,
};

const SUNSET = {
  sunDir: new THREE.Vector3(-0.66, 0.27, 0.42).normalize(),
  sunColor: new THREE.Color("#ffb066"),
  horizon: new THREE.Color("#ffc48a"),
  zenith: new THREE.Color("#3f4f9c"),
  fog: new THREE.Color("#e9b289"),
  deep: new THREE.Color("#163d7a"),
  shallow: new THREE.Color("#68b6b4"),
  hemiSky: new THREE.Color("#ffc9a0"),
  hemiGround: new THREE.Color("#4f5648"),
  sunI: 1.95,
  hemiI: 0.62,
};

export const ENV = {
  uTime: { value: 0 },
  uSunDir: { value: NOON.sunDir.clone() },
  uSunColor: { value: NOON.sunColor.clone() },
  uHorizon: { value: NOON.horizon.clone() },
  uZenith: { value: NOON.zenith.clone() },
  uFog: { value: NOON.fog.clone() },
  uDeep: { value: NOON.deep.clone() },
  uShallow: { value: NOON.shallow.clone() },
  sunI: 2.45,
  hemiI: 0.9,
  hemiSky: NOON.hemiSky.clone(),
  hemiGround: NOON.hemiGround.clone(),
};

export function applyEnv(tod: number): void {
  const s = THREE.MathUtils.clamp(tod, 0, 1);
  const k = s * s * (3 - 2 * s);
  ENV.uSunDir.value.copy(NOON.sunDir).lerp(SUNSET.sunDir, k).normalize();
  ENV.uSunColor.value.copy(NOON.sunColor).lerp(SUNSET.sunColor, k);
  ENV.uHorizon.value.copy(NOON.horizon).lerp(SUNSET.horizon, k);
  ENV.uZenith.value.copy(NOON.zenith).lerp(SUNSET.zenith, k);
  ENV.uFog.value.copy(NOON.fog).lerp(SUNSET.fog, k);
  ENV.uDeep.value.copy(NOON.deep).lerp(SUNSET.deep, k);
  ENV.uShallow.value.copy(NOON.shallow).lerp(SUNSET.shallow, k);
  ENV.hemiSky.copy(NOON.hemiSky).lerp(SUNSET.hemiSky, k);
  ENV.hemiGround.copy(NOON.hemiGround).lerp(SUNSET.hemiGround, k);
  ENV.sunI = THREE.MathUtils.lerp(NOON.sunI, SUNSET.sunI, k);
  ENV.hemiI = THREE.MathUtils.lerp(NOON.hemiI, SUNSET.hemiI, k);
}
