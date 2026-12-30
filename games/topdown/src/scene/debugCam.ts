import type * as THREE from "three";

/** QA / 调试相机引用（由 CameraRig 每帧写入），用于把世界坐标投影成屏幕坐标。 */
export const debugCam: { camera: THREE.PerspectiveCamera | null } = { camera: null };
