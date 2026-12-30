import type * as THREE from "three";

/** 调试 / QA 用：场景里当前渲染相机（仅 ?debug=1 时写入） */
export const debugCam: { camera: THREE.PerspectiveCamera | null } = { camera: null };
