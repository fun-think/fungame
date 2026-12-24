import { defineGameConfig } from "@fungame/game-sdk/vite";

export default defineGameConfig("horror", {
  testInclude: ["src/test/**/*.{test,spec}.{ts,tsx}"],
});
