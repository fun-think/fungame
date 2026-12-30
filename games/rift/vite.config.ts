import { defineGameConfig } from "@fungame/game-sdk/vite";

export default defineGameConfig("rift", {
  testInclude: ["src/test/**/*.{test,spec}.{ts,tsx}"],
});
