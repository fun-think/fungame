/** 调试 / QA：CameraRig 每帧把相机写到这里，?debug=1 的钩子用它把地洞投影成屏幕坐标做真实鼠标点击测试。 */
import type * as THREE from "three";

export const debugCam: { camera: THREE.PerspectiveCamera | null } = { camera: null };
