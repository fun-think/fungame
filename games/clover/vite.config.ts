import { defineGameConfig } from "@fungame/game-sdk/vite";

export default defineGameConfig("clover", {
  testInclude: ["src/test/**/*.{test,spec}.{ts,tsx}"],
});
