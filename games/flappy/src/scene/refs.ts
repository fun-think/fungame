import type * as THREE from "three";

/** 一根水管需要被逐帧写入 transform 的 4 个部件。 */
export interface PipeSlot {
  group: THREE.Group | null;
  bottomCol: THREE.Mesh | null;
  bottomLip: THREE.Mesh | null;
  topCol: THREE.Mesh | null;
  topLip: THREE.Mesh | null;
}

/** 一张视差背景层：主循环只需要知道「滚哪张贴图、一格多宽、多快」。 */
export interface BackdropRef {
  tex: THREE.Texture;
  /** 一张贴图在世界里的宽度（米） */
  tileW: number;
  /** 视差系数（相对世界滚动速度） */
  factor: number;
}

/**
 * 渲染层的「接线板」：GameScene 在唯一的一帧循环里把这些引用上的
 * transform 写好。子组件只负责搭 JSX 并把 ref 挂上来，不做任何逻辑，
 * 因此不存在多个 useFrame 之间的执行顺序问题。
 */
export interface SceneRefs {
  bird: THREE.Group | null;
  birdBody: THREE.Group | null;
  wingL: THREE.Group | null;
  wingR: THREE.Group | null;
  pipes: PipeSlot[];
  groundTex: THREE.Texture | null;
  /** 由 Backdrop 在挂载时填充（远→近） */
  backdrop: BackdropRef[];
  bushes: THREE.Group | null;
}

export function createSceneRefs(count: number): SceneRefs {
  return {
    bird: null,
    birdBody: null,
    wingL: null,
    wingR: null,
    pipes: Array.from({ length: count }, () => ({
      group: null,
      bottomCol: null,
      bottomLip: null,
      topCol: null,
      topLip: null,
    })),
    groundTex: null,
    backdrop: [],
    bushes: null,
  };
}

/** 视差组通用推进：按 children 上的 userData.parallax / userData.span 滚动并回环。 */
export function advanceParallax(
  group: THREE.Group | null,
  baseSpeed: number,
  extra: number,
  dt: number,
): void {
  if (!group) return;
  for (const child of group.children) {
    const f = typeof child.userData.parallax === "number" ? child.userData.parallax : 1;
    const span = typeof child.userData.span === "number" ? child.userData.span : 120;
    child.position.x -= (baseSpeed * f + extra) * dt;
    if (child.position.x < -span / 2) child.position.x += span;
  }
}
