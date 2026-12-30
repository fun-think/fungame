import type * as THREE from "three";

/** 调试 / QA 用：保存当前相机引用（仅在 ?debug=1 的投影辅助里读取）。 */
export const debugCam: { camera: THREE.PerspectiveCamera | null } = { camera: null };
