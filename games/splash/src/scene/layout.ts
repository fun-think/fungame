/** 场景尺寸、相机参数与画质分档。 */

export const CAM = {
  fov: 62,
  y: 4.35,
  z: 7.9,
  lookY: 1.45,
  lookZ: -10,
};

const params = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : new URLSearchParams();

export const IS_COARSE =
  typeof window !== "undefined" && (window.matchMedia?.("(pointer: coarse)").matches ?? false);

/** 低画质档：触屏设备或 ?low=1（关闭后处理、降低阴影分辨率） */
export const LOW_QUALITY = IS_COARSE || params.get("low") === "1" || params.get("post") === "0";

/** 后处理（Bloom + Vignette）：触屏 / ?post=0 / ?low=1 关闭 */
export const POST_ENABLED = !LOW_QUALITY && params.get("post") !== "0";

export const DEBUG = params.has("debug");
