/** 调试 / QA 用：把当前渲染相机暴露给 window.__rift.screenOf。 */
import type * as THREE from "three";

export const debugCam: { camera: THREE.Camera | null } = { camera: null };
