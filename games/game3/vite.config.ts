import { defineGameConfig } from "@fungame/game-sdk/vite";

export default defineGameConfig("game3", {
  testInclude: ["src/test/**/*.{test,spec}.{ts,tsx}"],
});
