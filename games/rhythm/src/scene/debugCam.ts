/** 调试 / QA：CameraRig 每帧把相机写到这里，?debug=1 的钩子用它做地洞投影与轨道屏幕范围测量。 */
import type * as THREE from "three";

export const debugCam: { camera: THREE.PerspectiveCamera | null } = { camera: null };
