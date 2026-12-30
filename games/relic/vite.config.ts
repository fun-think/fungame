import { defineGameConfig } from "@fungame/game-sdk/vite";

export default defineGameConfig("relic", {
  testInclude: ["src/test/**/*.{test,spec}.{ts,tsx}"],
});
