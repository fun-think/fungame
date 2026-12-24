import * as THREE from "three";

/** 每帧更新的实时数据，供 HUD 直接读取，避免 React 高频重渲染 */
export const live = {
  /** 当前车速（km/h） */
  speed: 0,
  /** 本局收集的金币数 */
  coins: 0,
  /** 氮气余量 0..1 */
  nitro: 0,
  nitroActive: false,
  playerPos: new THREE.Vector3(),
  aiPos: [new THREE.Vector3(), new THREE.Vector3()],
};
