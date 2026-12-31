/** 渲染层画质 / 设备判定 */
import { isTouchDevice } from "@fungame/game-sdk";

const params = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;

export const IS_TOUCH = isTouchDevice();

export const LOW_QUALITY =
  !!params && (params.get("low") === "1" || (IS_TOUCH && params.get("low") !== "0" && !params.has("high")));

export const POST_ENABLED = !params || params.get("post") !== "0";

export const DEBUG = !!params && params.has("debug");

/** 地形网格与范围 */
export const WORLD_HALF = 180;
export const GRID_N = LOW_QUALITY ? 104 : 144;
