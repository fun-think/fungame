/** 画质分档与调试开关（?debug=1 / ?post=0 / ?low=1 / ?touch=1）。 */
import { isTouchDevice } from "@fungame/game-sdk";

const params = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : new URLSearchParams();

export const IS_COARSE = typeof window !== "undefined" && (window.matchMedia?.("(pointer: coarse)").matches ?? false);

/** 触屏设备（与触控控件启用条件一致，支持 ?touch=1 / ?touch=0 强制开关） */
export const IS_TOUCH = isTouchDevice();

/** 低画质档：触屏设备 / ?low=1 / ?post=0（关闭后处理、降低阴影） */
export const LOW_QUALITY = IS_COARSE || IS_TOUCH || params.get("low") === "1" || params.get("post") === "0";

/** 后处理（Bloom + Vignette） */
export const POST_ENABLED = !LOW_QUALITY && params.get("post") !== "0";

export const DEBUG = params.has("debug");
