import { defineGameConfig } from "@fungame/game-sdk/vite";

export default defineGameConfig("match3", {
  testInclude: ["src/test/**/*.{test,spec}.{ts,tsx}"],
});
