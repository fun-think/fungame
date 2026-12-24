/** `?auto` runs the pursuit autopilot so the whole course can be smoke-tested in a browser. */
export const demoMode =
  typeof window !== "undefined" && new URLSearchParams(window.location.search).has("auto");
