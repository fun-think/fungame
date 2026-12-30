/** 渲染层常量：画质档位、后处理开关、相机与调试参数。 */
export const DEBUG = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("debug");

const coarse = typeof window !== "undefined" && (window.matchMedia?.("(pointer: coarse)").matches ?? false);
const params = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;

export const LOW_QUALITY = params?.get("quality") === "low" || params?.get("post") === "0" || coarse;
export const POST_ENABLED = !LOW_QUALITY && params?.get("post") !== "0";

export const CAMERA = {
  fov: 37,
  height: 15.0,
  back: 10.2,
  near: 0.5,
  far: 110,
  follow: 6.5,
  lookAhead: 1.1,
  arenaClamp: 11.5,
  menuHeight: 15.2,
  menuBack: 13.4,
};

export const COLORS = {
  bg: "#100826",
  fog: "#150b30",
  hemiSky: "#a5b4ff",
  hemiGround: "#2a1247",
  moon: "#ffe9c9",
  rim: "#8b5cf6",
  heroLight: "#b6f26e",
  lime: "#a3e635",
  cyan: "#22d3ee",
  gold: "#ffd24a",
  violet: "#a855f7",
  magenta: "#f472b6",
  danger: "#ff5d6c",
};
